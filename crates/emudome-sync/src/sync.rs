//! The sync itself: a local folder mirrored under EmuDome's folder on Drive ([`Area`]), planned
//! file by file with [`crate::decide`] and carried out by [`Syncer`].
//!
//! Drive layout (docs/feasibility.md, «Google Drive sync»). The top folder is the one
//! [`crate::root`] finds by its tag, wherever the user put it and whatever its name («EmuDome»
//! unless the user chose another); `EmuDome/` below stands for it:
//!
//! ```text
//! EmuDome/
//!   <console name>/<title>/... a game's folder: saves/<console>/<hex>/, found by its key in
//!                              its appProperties, never by its name ([`crate::layout`])
//!   games/<console name>/...   the game files the user uploaded («Carica»)
//!   settings/...               <app data>/settings/ (global, console, game files; never the
//!                              per-device local-settings/)
//!   library/<device id>.json   each device's list of games (`library_snapshot`)
//! ```
//!
//! The index and the [`Outcome`]s name a game's files by their logical path
//! (`<console>/<hex>/<file>`: its GameKey, rule 2), whatever its folder is called or wherever it
//! is on Drive.
//!
//! What never syncs: `backups/` and `broken-*` (this device's own safety copies), `conflicts/`
//! (the copies a conflict kept), the atomic writer's temporary files, files moved aside as
//! unreadable, and what a core caches for this device's GPU and driver
//! ([`emudome_core::CoreProfile::device_caches`]: Azahar's compiled shaders): they stay where they
//! are on the device; the copies older builds put on Drive are put in Drive's trash once, as a
//! plan lists the game's folder ([`Syncer::clean_caches`]).
//!
//! Keeping the data (engineering rule 1):
//! - a pulled file is checked against Drive's MD5 before it is written, and written with
//!   `write_atomic`; the local file is checked again just before (a file that changed since the
//!   plan is left for the next sync);
//! - a pushed file replaces Drive's copy only if Drive's copy is still the one planned (checked
//!   again just before); a failed upload leaves Drive's copy as it was;
//! - the index records a file only after its transfer succeeded, and is written after each one;
//! - a conflict is never touched by [`Syncer::run`]; [`Syncer::resolve`] keeps the side not
//!   chosen as a copy under `conflicts/<when>-<device>/`: this device's on this device,
//!   Drive's on Drive and here, so this device's list of backups has it, whatever the file;
//! - nothing is ever deleted, on either side, but this device's conflict copies of a file past
//!   the newest [`CONFLICT_COPIES`] that Drive also holds, a settings file's past the newest
//!   [`SETTINGS_CONFLICT_COPIES`] (the old device caches go to Drive's
//!   trash, and nothing else does).
//!
//! Drive has no conditional write on a checksum: between the check and the upload (a second
//! for a save) another device can still write the same file; the next sync then sees both
//! sides changed and asks.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use emudome_core::core_profile::{CoreId, CoreProfile};
use emudome_core::saves::{conflict_stamp, ON_DRIVE_NOTE, UNKNOWN_DEVICE};
use emudome_core::settings::merge_files;
use emudome_core::{GameKey, IoCause};
use futures_util::stream::{self, StreamExt};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::decide::{decide, Decision};
use crate::drive::{self, md5_hex, rest, Content, DriveApi, Properties, RemoteFile};
use crate::index::{Entry, SyncIndex};
use crate::layout;
use crate::marker::{self, InUse, Marker, Phase, CLOSING_REFRESH};
use crate::root::{self, Want};
use crate::SyncError;
/// Where a conflict's kept copies go, in an area (local and on Drive): the game's saves list the
/// local ones with the backups (`emudome_core::saves`).
pub const CONFLICTS: &str = emudome_core::saves::CONFLICTS;
/// How many conflict copies of one file, among those Drive also holds, stay on this device.
const CONFLICT_COPIES: usize = 10;
/// The same for a settings file, whose copies are on this device only and on no screen: a way
/// back by hand from the last few merges. Fewer than a save's, since what they hold is set
/// again in the settings, not played again; enough that a run of merges between two devices does
/// not push out the values from before it.
const SETTINGS_CONFLICT_COPIES: usize = 5;
/// Files at most this big are read whole to be uploaded; bigger ones are streamed from the disk.
const READ_WHOLE: u64 = crate::drive::rest::MULTIPART_MAX;
/// The small files ([`READ_WHOLE`]) of one push that go up at the same time. The bigger ones
/// (resumable) go one at a time, each with the whole connection.
const PUSH_PARALLEL: usize = 4;

/// Where the game files themselves go when the user uploads one («Carica»):
/// `EmuDome/games/<console name>/<title>.<ext>`, never synced on their own.
pub const GAMES_FOLDER: &str = "games";
/// Where each device's library list goes: `EmuDome/library/<device id>.json`.
pub const LIBRARY_FOLDER: &str = "library";

/// This device, as the other devices see it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Device {
    /// Random, made once ([`SyncIndex::device_id`]).
    pub id: String,
    /// The computer's name (`emudome_platform::cloud::device_name`).
    pub name: String,
}

/// Where an area's mirror is under `EmuDome/`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Remote {
    /// A game's folder, found by its key ([`layout::find_game`]); made named by `title` (a
    /// clean one, [`layout::clean_title`]; none: the library's, else [`layout::UNTITLED`]).
    Game { key: GameKey, title: Option<String> },
    /// Folders by name under `EmuDome/` (`settings`).
    Path(Vec<String>),
}

/// A local folder and its mirror under `EmuDome/`.
#[derive(Clone, Debug)]
pub struct Area {
    pub local: PathBuf,
    pub remote: Remote,
    /// `appProperties` every file pushed from it carries (the game id, its play time, the core
    /// version), besides the device.
    pub props: Properties,
    /// Which quick saves of a game's folder sync (`cloud.squick`).
    pub quick: QuickSync,
    /// The core that plays the game, for the folders it keeps its device-specific caches in
    /// (`CoreProfile::device_caches`): never planned, pushed, pulled or deleted. None: no core
    /// (the settings).
    pub core: Option<&'static CoreProfile>,
}

/// Which quick saves sync (`cloud.squick`): a quick save is its `.state` with its thumbnail
/// (`.png`) and record (`.json`), `auto`, `auto-k` or `slotN`, at the top of the game's folder.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum QuickSync {
    /// Every one (`all`).
    #[default]
    All,
    /// Only the newest, on either side (`last`): the others stay where they are.
    Last,
    /// None (`none`): only the in-game save and what the core keeps in the folder.
    None,
}

impl QuickSync {
    /// The setting's value (`all` / `last` / `none`); anything else is the default.
    pub fn from_id(id: &str) -> Self {
        match id {
            "last" => QuickSync::Last,
            "none" => QuickSync::None,
            _ => QuickSync::All,
        }
    }
}

/// The quick save `rel` belongs to (`auto`, `auto-2`, `slot3`), if it is one of a quick save's
/// files.
fn quick_stem(rel: &str) -> Option<&str> {
    if rel.contains('/') {
        return None;
    }
    let (stem, ext) = rel.rsplit_once('.')?;
    let digits = |n: &str| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit());
    // `auto`, the rotation's `auto-k` (#197) and the user's `slotN`.
    let slot = stem == "auto"
        || stem.strip_prefix("auto-").is_some_and(digits)
        || stem.strip_prefix("slot").is_some_and(digits);
    (slot && matches!(ext, "state" | "png" | "json")).then_some(stem)
}

impl Area {
    /// A game's saves folder (`<saves root>/<console>/<hex>/`) ↔ its folder on Drive
    /// (`EmuDome/<console name>/<title>/`, found by its key).
    pub fn game(saves_root: &Path, game: &GameKey, props: Properties) -> Self {
        let mut props = props;
        props.insert("game".into(), game.as_str().to_owned());
        Self {
            local: saves_root.join(game.dir()),
            remote: Remote::Game {
                key: game.clone(),
                title: None,
            },
            props,
            quick: QuickSync::All,
            core: Some(CoreId::for_console(game.console()).profile()),
        }
    }

    /// The same game area, its folder named `title` if it has to be made (a game key or an
    /// empty title is no title).
    pub fn with_title(mut self, title: Option<&str>) -> Self {
        if let Remote::Game { title: t, .. } = &mut self.remote {
            *t = title.and_then(layout::clean_title);
        }
        self
    }

    /// The same area syncing only the quick saves `quick` allows.
    pub fn with_quick(mut self, quick: QuickSync) -> Self {
        self.quick = quick;
        self
    }

    /// The portable settings (`<app data>/settings/`) ↔ `EmuDome/settings/`. The per-device
    /// values (`<app local data>/local-settings/`) are another folder and never sync.
    pub fn settings(settings_dir: &Path) -> Self {
        Self {
            local: settings_dir.to_path_buf(),
            remote: Remote::Path(vec!["settings".into()]),
            props: Properties::new(),
            quick: QuickSync::All,
            core: None,
        }
    }

    /// Leaves out of both sides the quick saves [`Area::quick`] does not sync.
    fn filter_quick(
        &self,
        local: &mut BTreeMap<String, LocalFile>,
        remote: &mut BTreeMap<String, RemoteFile>,
    ) {
        let keep: Box<dyn Fn(&str) -> bool> = match self.quick {
            QuickSync::All => return,
            QuickSync::None => Box::new(|rel| quick_stem(rel).is_none()),
            QuickSync::Last => {
                let newest = local
                    .iter()
                    .map(|(rel, f)| (rel.as_str(), f.modified))
                    .chain(remote.iter().map(|(rel, f)| (rel.as_str(), f.modified)))
                    .filter(|(rel, _)| rel.ends_with(".state") && quick_stem(rel).is_some())
                    .max_by_key(|(_, modified)| *modified)
                    .and_then(|(rel, _)| quick_stem(rel))
                    .map(str::to_owned);
                Box::new(move |rel| quick_stem(rel).is_none_or(|s| Some(s) == newest.as_deref()))
            }
        };
        local.retain(|rel, _| keep(rel));
        remote.retain(|rel, _| keep(rel));
    }

    /// The prefix of this area's paths in the index (`gba/<hex>/`): logical, whatever the
    /// folder's name on Drive.
    pub fn prefix(&self) -> String {
        match &self.remote {
            Remote::Game { key, .. } => format!("{}/{}/", key.console().id(), key.hex()),
            Remote::Path(path) => format!("{}/", path.join("/")),
        }
    }

    fn local_path(&self, rel: &str) -> PathBuf {
        rel.split('/').fold(self.local.clone(), |p, s| p.join(s))
    }
}

/// Whether the file at `rel` (`/`-separated, in an area) is left out of the sync.
pub fn excluded(rel: &str) -> bool {
    let first = rel.split('/').next().unwrap_or("");
    let name = rel.rsplit('/').next().unwrap_or("");
    first == "backups"
        || first == CONFLICTS
        || name.starts_with("broken-")
        || name.ends_with(".emudome-tmp")
        || name.ends_with(".unreadable")
}

/// Whether the file at `rel` (`/`-separated, under `game`'s folder) is one of the game's saves:
/// synced, so neither excluded nor a device cache of the core that plays the game.
pub fn is_game_save(game: &GameKey, rel: &str) -> bool {
    !excluded(rel)
        && !CoreId::for_console(game.console())
            .profile()
            .is_device_cache(rel)
}

/// A local file as planned.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LocalFile {
    pub md5: String,
    pub size: u64,
    /// Unix ms.
    pub modified: u64,
}

/// One file's decision, with both sides as they were seen.
#[derive(Clone, Debug)]
pub struct Step {
    /// `/`-separated, in the area.
    pub rel: String,
    pub decision: Decision,
    pub local: Option<LocalFile>,
    pub remote: Option<RemoteFile>,
}

/// What a conflict shows the user. TypeScript: `CloudConflict`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudConflict")]
pub struct Conflict {
    /// The file's place under `EmuDome/` (`gba/<hex>/game.sav`).
    pub path: String,
    pub local_size: u64,
    /// Unix ms.
    pub local_modified: u64,
    pub remote_size: u64,
    /// Unix ms.
    pub remote_modified: u64,
    /// The device that last wrote Drive's copy, if it said.
    pub remote_device: Option<String>,
    /// That device's play time of the game then, seconds, if it said.
    pub remote_play_time: Option<u64>,
}

/// Which way a run moves files.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Direction {
    /// Before a game starts: Drive's newer copies come here; local changes wait.
    Pull,
    /// After a game ends: this device's changes go up; Drive's wait.
    Push,
    Both,
}

/// What a run did. TypeScript: `CloudOutcome`.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudOutcome")]
pub struct Outcome {
    pub pulled: Vec<String>,
    pub pushed: Vec<String>,
    /// Left for the user.
    pub conflicts: Vec<Conflict>,
    /// Waiting for a run the other way, or changed while this one ran (the next sync takes
    /// them).
    pub waiting: Vec<String>,
    /// A file this run was to send did not go (a side changed since the plan): the game stays
    /// pending.
    #[serde(skip)]
    #[ts(skip)]
    pub unsent: bool,
}

/// One file's transfer in one direction (#197): what the log says about it, one line.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Transfer {
    /// `Push` or `Pull`.
    pub direction: &'static str,
    /// The logical path the index keeps (`<console>/<key>/<file>`), never a local path.
    pub path: String,
    pub bytes: u64,
    /// The Drive call alone (a download, or the upload's request), not the local writes.
    pub ms: u128,
    /// `multipart` or `resumable` for an upload (`drive::rest`'s rule), `download` for a pull.
    pub mode: &'static str,
}

impl Transfer {
    fn new(
        direction: &'static str,
        path: String,
        bytes: u64,
        elapsed: Duration,
        mode: &'static str,
    ) -> Self {
        Self {
            direction,
            path,
            bytes,
            ms: elapsed.as_millis(),
            mode,
        }
    }

    /// The log line, e.g. `cloud: Push gba/1a2b/game.sav: 5 bytes in 12 ms (0 KiB/s, multipart)`.
    pub fn line(&self) -> String {
        let kib_per_s = u128::from(self.bytes) * 1000 / 1024 / self.ms.max(1);
        format!(
            "cloud: {} {}: {} bytes in {} ms ({kib_per_s} KiB/s, {})",
            self.direction, self.path, self.bytes, self.ms, self.mode
        )
    }
}

/// How an upload of `size` bytes goes up: one multipart request, or a resumable session. The
/// same rule as `drive::rest`'s upload.
fn upload_mode(size: u64) -> &'static str {
    if size <= rest::MULTIPART_MAX {
        "multipart"
    } else {
        "resumable"
    }
}

/// What the upload of one planned push needs, taken before it starts.
struct PushJob {
    step: Step,
    /// The logical path the index keeps.
    logical: String,
    path: PathBuf,
    props: Properties,
}

/// What a file that went up gave back.
struct Uploaded {
    made: RemoteFile,
    /// The bytes sent.
    size: u64,
    /// The Drive call alone.
    elapsed: Duration,
}

/// How the sending of one planned push ended.
enum Sent {
    Done(Uploaded),
    /// One side changed since the plan (left for the next sync).
    Changed,
    /// The local file is gone since the plan (a core rewrites and deletes its own files while it
    /// runs): nothing to send, and the index is not touched.
    Gone,
    /// The file is to be made and no folder was given for it: it was gone from Drive since the
    /// plan.
    NeedsParent,
}

/// A planned push whose local file is gone: said in the log, and skipped.
fn gone(job: &PushJob) -> Sent {
    log::info!("cloud: {} is gone since the plan, skipped", job.logical);
    Sent::Gone
}

/// The folders of `rel` under its area, as names.
fn parent_path(rel: &str) -> Vec<String> {
    split_rel(rel).0.into_iter().map(str::to_owned).collect()
}

/// Sends the local file of `job` to Drive: over the copy Drive has, or as a new file in
/// `parent`. Touches nothing but Drive (the index is the caller's), so several run at once.
/// `sent` follows a file above [`READ_WHOLE`] as its pieces go up.
async fn send_push<D: DriveApi>(
    drive: &D,
    job: &PushJob,
    parent: Option<&str>,
    sent: Option<drive::Sent>,
) -> Result<Sent, SyncError> {
    let step = &job.step;
    let local = step
        .local
        .as_ref()
        .ok_or_else(|| SyncError::Request("push without a local file".into()))?;
    let content = if local.size <= READ_WHOLE {
        let bytes = match read_file(&job.path).await {
            Ok(bytes) => bytes,
            Err(SyncError::Local(IoCause::NotFound, _)) => return Ok(gone(job)),
            Err(e) => return Err(e),
        };
        if md5_hex(&bytes) != local.md5 {
            return Ok(Sent::Changed);
        }
        Content::Bytes(bytes)
    } else {
        // A big file is read piece by piece while it goes up: its absence is looked for here
        // first, and again if a piece cannot be read.
        if matches!(
            tokio::fs::metadata(&job.path).await,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound
        ) {
            return Ok(gone(job));
        }
        Content::File {
            path: job.path.clone(),
            size: local.size,
            sent,
            resume: None,
        }
    };
    let checking = Instant::now();
    let existing = match &step.remote {
        Some(planned) => match drive.get(&planned.id).await {
            Ok(now) if now.md5 == planned.md5 => Some(now.id),
            Ok(_) => return Ok(Sent::Changed),
            // Gone from Drive since the plan: made again.
            Err(SyncError::NotFound(_)) => None,
            Err(e) => return Err(e),
        },
        None => None,
    };
    let size = content.len();
    if size > READ_WHOLE {
        // Info: the time before a big file's first byte, piece by piece (#237).
        log::info!(
            "cloud: Push {}: Drive's copy checked in {} ms, {size} bytes going up",
            job.logical,
            checking.elapsed().as_millis()
        );
    }
    let started = Instant::now();
    let made = match (existing, parent) {
        (Some(id), _) => drive.update(&id, &job.props, content).await,
        (None, Some(parent)) => {
            let (_, name) = split_rel(&step.rel);
            drive.create(parent, name, &job.props, content).await
        }
        (None, None) => return Ok(Sent::NeedsParent),
    };
    let made = match made {
        Ok(made) => made,
        // Drive's own failures are never a local file's `NotFound`: this one is the content's
        // file, taken away while it went up. Nothing was made on Drive.
        Err(SyncError::Local(IoCause::NotFound, _)) => return Ok(gone(job)),
        Err(e) => return Err(e),
    };
    Ok(Sent::Done(Uploaded {
        made,
        size,
        elapsed: started.elapsed(),
    }))
}

/// Which side the user keeps in a conflict. The other is kept as a copy.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Keep {
    Local,
    Remote,
    /// «Tieni entrambe»: as `Local`, which keeps Drive's copy of every file on both sides too.
    Both,
}

/// The syncing of this device against `drive`, recording into `index`.
pub struct Syncer<'a, D> {
    drive: &'a D,
    index: SyncIndex,
    device: Device,
    /// Set: the run stops before its next transfer (the rest waits for the next sync).
    cancel: Option<&'a AtomicBool>,
    /// Told `(bytes done, bytes in all)` of the run's transfers, after each one (and each piece
    /// of a big file pushed, [`Syncer::push_followed`]).
    progress: Option<&'a (dyn Fn(u64, u64) + Send + Sync)>,
    /// EmuDome's folder on Drive, once found ([`root::resolve`]): looked for once per syncer
    /// (again for a write when a lookup found it without the index remembering it).
    root: Option<FoundRoot>,
    /// The games' folders found or made by this syncer, by key.
    games: BTreeMap<GameKey, String>,
    /// The games whose folder, as this syncer found it, held a marker of this device
    /// ([`Syncer::release_found`]).
    marked: BTreeSet<GameKey>,
    /// The games' titles the caller knows (the library's): a folder made or adopted is named
    /// by them.
    titles: Option<&'a BTreeMap<GameKey, String>>,
    /// The last run's progress, `(bytes done, bytes in all)`: what the closing marker carries.
    moved: Arc<Mutex<(u64, u64)>>,
}

/// A closing marker this device wrote, refreshed while its push runs.
#[derive(Clone, Debug)]
struct ClosingMark {
    folder: String,
    marker: Marker,
}

/// EmuDome's folder as a syncer found it.
#[derive(Clone, Debug)]
struct FoundRoot {
    id: String,
    /// The index remembers it (chosen, made, or adopted by a write).
    remembered: bool,
}

impl<'a, D: DriveApi> Syncer<'a, D> {
    pub fn new(drive: &'a D, index: &SyncIndex, device: Device) -> Self {
        Self {
            drive,
            index: index.clone(),
            device,
            cancel: None,
            progress: None,
            root: None,
            games: BTreeMap::new(),
            marked: BTreeSet::new(),
            titles: None,
            moved: Arc::new(Mutex::new((0, 0))),
        }
    }

    /// A syncer that names the games' folders it makes or adopts from `titles`.
    pub fn with_titles(mut self, titles: &'a BTreeMap<GameKey, String>) -> Self {
        self.titles = Some(titles);
        self
    }

    /// A run that stops before its next transfer once `flag` is set (a file already moving
    /// finishes: nothing is left half written, the index stays true).
    pub fn with_cancel(mut self, flag: &'a AtomicBool) -> Self {
        self.cancel = Some(flag);
        self
    }

    /// A run that tells `progress(done, total)` (bytes of its transfers) after each file, and
    /// for a push of a file above [`READ_WHOLE`] at each piece as it goes up.
    pub fn with_progress(mut self, progress: &'a (dyn Fn(u64, u64) + Send + Sync)) -> Self {
        self.progress = Some(progress);
        self
    }

    fn cancelled(&self) -> bool {
        self.cancel.is_some_and(|c| c.load(Ordering::SeqCst))
    }

    /// The decision for every file of `area`. No file changes; the one thing it does besides
    /// reading is [`Syncer::clean_caches`]: a core's device caches that older builds put on
    /// Drive go to Drive's trash as the listing finds them.
    pub async fn plan(&mut self, area: &Area) -> Result<Vec<Step>, SyncError> {
        self.index.readable()?;
        let started = Instant::now();
        let mut local = scan_local(&area.local, area.core).await?;
        let scanned = started.elapsed();
        let (mut remote, caches) = match self.area_folder(area, false).await? {
            Some(folder) => {
                let listing = self.list_tree(&folder, area.core).await?;
                (listing.files, listing.caches)
            }
            None => (BTreeMap::new(), Vec::new()),
        };
        self.clean_caches(area, caches).await?;
        area.filter_quick(&mut local, &mut remote);
        let prefix = area.prefix();
        let mut rels: Vec<&String> = local.keys().chain(remote.keys()).collect();
        rels.sort();
        rels.dedup();
        let steps: Vec<Step> = rels
            .into_iter()
            .map(|rel| {
                let l = local.get(rel);
                let r = remote.get(rel);
                // Another file under the name, with other content (two devices that made it at
                // once: Drive keeps both, the older is listed): what was synced says nothing
                // about it, so a different copy here is a conflict.
                let base = self.index.get(&format!("{prefix}{rel}")).filter(|b| {
                    r.is_none_or(|r| r.id == b.id || r.md5.as_deref() == Some(b.md5.as_str()))
                });
                Step {
                    rel: rel.clone(),
                    decision: decide(
                        l.map(|l| l.md5.as_str()),
                        r.map(|r| r.md5.as_deref().unwrap_or("")),
                        base.as_ref().map(|b| b.md5.as_str()),
                    ),
                    local: l.cloned(),
                    remote: r.cloned(),
                }
            })
            .collect();
        let count = |d: Decision| steps.iter().filter(|s| s.decision == d).count();
        log::info!(
            "cloud: plan {prefix}: {} in sync, {} to pull, {} to push, {} in conflict \
             (local scan {} ms, Drive {} ms)",
            count(Decision::InSync),
            count(Decision::Pull),
            count(Decision::Push),
            count(Decision::Conflict),
            scanned.as_millis(),
            started.elapsed().saturating_sub(scanned).as_millis(),
        );
        Ok(steps)
    }

    /// Whether `area` holds a file here that is not what was last synced: a save not on Drive
    /// yet, as this device alone can tell (no Drive call).
    pub async fn unsent(&mut self, area: &Area) -> Result<bool, SyncError> {
        self.index.readable()?;
        let mut local = scan_local(&area.local, area.core).await?;
        area.filter_quick(&mut local, &mut BTreeMap::new());
        let prefix = area.prefix();
        Ok(local.iter().any(|(rel, file)| {
            self.index
                .get(&format!("{prefix}{rel}"))
                .is_none_or(|synced| synced.md5 != file.md5)
        }))
    }

    /// Plans `area` and carries out the steps of `direction`. Conflicts are listed, not touched.
    pub async fn run(&mut self, area: &Area, direction: Direction) -> Result<Outcome, SyncError> {
        let steps = self.plan(area).await?;
        self.carry_out(area, direction, steps).await
    }

    /// Carries out the planned `steps` of `area` that move in `direction`.
    async fn carry_out(
        &mut self,
        area: &Area,
        direction: Direction,
        steps: Vec<Step>,
    ) -> Result<Outcome, SyncError> {
        let prefix = area.prefix();
        let mut out = Outcome::default();
        let moves = |s: &Step| match s.decision {
            Decision::Pull => direction != Direction::Push,
            Decision::Push => direction != Direction::Pull,
            Decision::InSync | Decision::Conflict => false,
        };
        let size = |s: &Step| match s.decision {
            Decision::Pull => s.remote.as_ref().and_then(|r| r.size).unwrap_or(0),
            Decision::Push => s.local.as_ref().map_or(0, |l| l.size),
            Decision::InSync | Decision::Conflict => 0,
        };
        let total: u64 = steps.iter().filter(|s| moves(s)).map(size).sum();
        let started = Instant::now();
        let mut done = 0u64;
        *self.moved.lock() = (0, total);
        // The total as soon as it is known, before the first file moves: the interface says
        // «downloading» only from here (#197), and checks Drive until then.
        if total > 0 {
            if let Some(progress) = self.progress {
                progress(0, total);
            }
        }
        // The small files of a push go up several at a time (#197); everything else, and the
        // big resumable files, one after the other below.
        let small = |s: &Step| {
            direction != Direction::Pull
                && s.decision == Decision::Push
                && s.local.as_ref().is_some_and(|l| l.size <= READ_WHOLE)
        };
        let (batch, steps): (Vec<Step>, Vec<Step>) =
            if steps.iter().filter(|s| small(s)).count() >= 2 {
                steps.into_iter().partition(small)
            } else {
                (Vec::new(), steps)
            };
        let batched = !batch.is_empty();
        if batched {
            let (count, small_started) = (batch.len(), Instant::now());
            self.push_small(area, batch, &mut out, &mut done, total)
                .await?;
            log::info!(
                "cloud: Push {prefix}: {count} small files in {} ms",
                small_started.elapsed().as_millis()
            );
        }
        for step in steps {
            let path = format!("{prefix}{}", step.rel);
            if moves(&step) && self.cancelled() {
                out.waiting.push(path);
                continue;
            }
            let before = done;
            if moves(&step) {
                done += size(&step);
            }
            match step.decision {
                Decision::InSync => self.record_in_sync(&path, &step)?,
                Decision::Conflict => out.conflicts.push(conflict_of(&path, &step)),
                Decision::Pull if direction != Direction::Push => {
                    if let Some(transfer) = self.pull(area, &step).await? {
                        log::info!("{}", transfer.line());
                        out.pulled.push(path);
                    } else {
                        out.waiting.push(path);
                    }
                }
                Decision::Push if direction != Direction::Pull => {
                    if let Some(transfer) = self.push_followed(area, &step, before, total).await? {
                        log::info!("{}", transfer.line());
                        out.pushed.push(path);
                    } else {
                        out.unsent = true;
                        out.waiting.push(path);
                    }
                }
                Decision::Pull | Decision::Push => out.waiting.push(path),
            }
            if moves(&step) {
                *self.moved.lock() = (done, total);
                if let Some(progress) = self.progress {
                    progress(done, total);
                }
            }
        }
        if batched {
            // The plan's order (the files sorted by name), not the order the uploads ended in.
            out.pushed.sort();
            out.waiting.sort();
        }
        if total > 0 {
            let ms = started.elapsed().as_millis();
            log::info!(
                "cloud: {direction:?} {prefix}: {} pulled, {} pushed, {done} of {total} bytes \
                 in {ms} ms ({} KiB/s)",
                out.pulled.len(),
                out.pushed.len(),
                u128::from(done) * 1000 / 1024 / ms.max(1),
            );
        }
        Ok(out)
    }

    /// Before a game starts: Drive's newer files come down. A conflict is returned for the user
    /// (the game can start with this device's files; nothing was overwritten).
    pub async fn pull_before_launch(&mut self, area: &Area) -> Result<Outcome, SyncError> {
        self.run(area, Direction::Pull).await
    }

    /// After a game ended (its files written), at `now` (Unix ms): its «in use» marker says it
    /// closed and its saves are going up (with the push's progress, kept fresh while it runs),
    /// this device's changes go up, and the marker goes. A push that fails leaves the marker
    /// saying its saves did not go up ([`Phase::NotUploaded`]), for the other devices to tell.
    /// Only this device's marker, or none, is ever written ([`marker::may_mark`]).
    pub async fn push_after_exit(&mut self, area: &Area, now: u64) -> Result<Outcome, SyncError> {
        let result = self.push_marked(area, now).await;
        match result {
            Ok(out) => {
                if out.unsent {
                    // The other devices are told Drive's saves are older.
                    if let Err(m) = self.mark_closed(area, now, false).await {
                        log::info!("cloud: the «not uploaded» marker was not written: {m}");
                    }
                    return Ok(out);
                }
                self.release(area).await?;
                Ok(out)
            }
            Err(e) => {
                if let Err(m) = self.mark_closed(area, now, false).await {
                    log::info!("cloud: the «not uploaded» marker was not written: {m}");
                }
                Err(e)
            }
        }
    }

    /// The push of [`Syncer::push_after_exit`]: planned first (nothing to send: no marker to
    /// write), then the closing marker written and kept fresh while the files go up.
    async fn push_marked(&mut self, area: &Area, now: u64) -> Result<Outcome, SyncError> {
        let steps = self.plan(area).await?;
        if !steps.iter().any(|s| s.decision == Decision::Push) {
            return self.carry_out(area, Direction::Push, steps).await;
        }
        let marking = Instant::now();
        let marked = self.mark_closed(area, now, true).await;
        // Info: one of the steps before the first byte (#237).
        log::info!(
            "cloud: closing marker of {}: {} ms",
            area.prefix(),
            marking.elapsed().as_millis()
        );
        let marked = match marked {
            Ok(marked) => marked,
            Err(e) => {
                // The push goes on: it is what matters; it most likely fails the same way.
                log::info!("cloud: the closing marker was not written: {e}");
                None
            }
        };
        let Some(mark) = marked else {
            return self.carry_out(area, Direction::Push, steps).await;
        };
        let (drive, moved, stop) = (self.drive, self.moved.clone(), AtomicBool::new(false));
        let device = self.device.id.clone();
        let run = async {
            let result = self.carry_out(area, Direction::Push, steps).await;
            stop.store(true, Ordering::SeqCst);
            result
        };
        let refresh = refresh_closing(drive, &device, mark, &moved, &stop);
        futures_util::future::join(run, refresh).await.0
    }

    /// The game of `area` closed at `now` (Unix ms) and its push will not run (the settings,
    /// «Solo con Wi-Fi» on mobile data): its «in use» marker says its saves did not go up, so
    /// another device tells the user Drive's are older. Only this device's marker, or none.
    pub async fn mark_not_uploaded(&mut self, area: &Area, now: u64) -> Result<(), SyncError> {
        self.mark_closed(area, now, false).await.map(|_| ())
    }

    /// Writes this device's marker after the close at `now`: closing (`closing`) or not
    /// uploaded, keeping the time of the close an earlier such marker of this device gave. None
    /// when the game has no folder on Drive yet, or another device holds the marker.
    async fn mark_closed(
        &mut self,
        area: &Area,
        now: u64,
        closing: bool,
    ) -> Result<Option<ClosingMark>, SyncError> {
        let Some(folder) = self.area_folder(area, false).await? else {
            return Ok(None);
        };
        let current = Marker::read(&self.drive.get(&folder).await?.app_properties);
        if !marker::may_mark(current.as_ref(), &self.device.id) {
            log::info!("cloud: another device holds the marker: left alone");
            return Ok(None);
        }
        let closed = current
            .as_ref()
            .and_then(|m| m.phase.closed())
            .unwrap_or(now);
        let phase = if closing {
            Phase::Closing {
                closed,
                done: 0,
                total: 0,
            }
        } else {
            Phase::NotUploaded { closed }
        };
        let mark = Marker {
            device: self.device.id.clone(),
            name: self.device.name.clone(),
            since: current.map_or(closed, |m| m.since),
            beat: now,
            phase,
        };
        self.drive.set_properties(&folder, &mark.set()).await?;
        Ok(Some(ClosingMark {
            folder,
            marker: mark,
        }))
    }

    /// While a game runs (Android going to the background, its exit writes flushed): this
    /// device's changes go up and its «in use» marker stays (the game is still open here).
    pub async fn push_while_running(&mut self, area: &Area) -> Result<Outcome, SyncError> {
        self.run(area, Direction::Push).await
    }

    /// The settings' run (`area` is [`Area::settings`]): both ways, and a file changed on both
    /// sides merged key by key, since nobody is asked about settings (G04 is about a game's
    /// saves). `bases` keeps each file as it was last synced, under its index path: what the
    /// next merge compares both sides with.
    pub async fn sync_settings(
        &mut self,
        area: &Area,
        bases: &Path,
        now: u64,
    ) -> Result<Outcome, SyncError> {
        let result = self.run_and_merge(area, bases, now).await;
        // Also after a run that failed half way: what did go through is a base too.
        self.keep_bases(area, bases).await;
        result
    }

    async fn run_and_merge(
        &mut self,
        area: &Area,
        bases: &Path,
        now: u64,
    ) -> Result<Outcome, SyncError> {
        let mut out = self.run(area, Direction::Both).await?;
        if std::mem::take(&mut out.conflicts).is_empty() {
            return Ok(out);
        }
        for step in self.plan(area).await? {
            if self.cancelled() {
                break;
            }
            if step.decision == Decision::Conflict {
                self.merge_step(area, &step, bases, now, &mut out).await?;
            }
        }
        Ok(out)
    }

    /// Merges the two sides of a settings file in conflict ([`merge_files`]): the result comes
    /// here and goes to Drive, this device's file kept under `conflicts/` when one of its values
    /// is not in it. A side that is not a settings file, or that changed since the plan, is left
    /// as it is.
    async fn merge_step(
        &mut self,
        area: &Area,
        step: &Step,
        bases: &Path,
        now: u64,
        out: &mut Outcome,
    ) -> Result<(), SyncError> {
        let (Some(local), Some(remote)) = (&step.local, &step.remote) else {
            return Ok(());
        };
        let logical = format!("{}{}", area.prefix(), step.rel);
        let path = area.local_path(&step.rel);
        let here = read_file(&path).await?;
        let there = self.drive.download(&remote.id).await?;
        let there_md5 = md5_hex(&there);
        if remote.md5.as_deref() != Some(there_md5.as_str()) {
            return Err(SyncError::Request(format!(
                "{}: the download does not match Drive's checksum",
                step.rel
            )));
        }
        if md5_hex(&here) != local.md5 {
            return Ok(());
        }
        // Only the copy the index names, of this Drive file, is the two sides' common one.
        let base = match self.index.get(&logical) {
            Some(entry) if entry.id == remote.id => tokio::fs::read(bases.join(&logical))
                .await
                .ok()
                .filter(|b| md5_hex(b) == entry.md5),
            Some(_) | None => None,
        };
        let Some(merged) = merge_files(base.as_deref(), &here, &there) else {
            log::warn!("cloud: {logical} is not a settings file on both sides: not merged");
            return Ok(());
        };
        if merged.local_overridden {
            let stamp = conflict_stamp(now, &self.device.name);
            let copy = keep_copy(area, &stamp, &step.rel, here).await?;
            trim_settings_copies(area, &step.rel, copy).await;
        }
        if md5_hex(&merged.bytes) == there_md5 {
            if self.pull(area, step).await?.is_some() {
                out.pulled.push(logical);
            }
            return Ok(());
        }
        // Written by the app while Drive's copy came down: left for the next sync.
        if local_md5(&path).await?.as_deref() != Some(local.md5.as_str()) {
            return Ok(());
        }
        let merged_file = LocalFile {
            md5: md5_hex(&merged.bytes),
            size: merged.bytes.len() as u64,
            modified: now,
        };
        write_file(&path, merged.bytes).await?;
        out.pulled.push(logical.clone());
        let over = Step {
            local: Some(merged_file),
            ..step.clone()
        };
        if self.push(area, &over).await?.is_some() {
            out.pushed.push(logical);
        }
        Ok(())
    }

    /// Copies each file of `area` that is as it was last synced into `bases`, under its index
    /// path. A failure is logged: with no base the next merge lets Drive win, this device's file
    /// kept.
    async fn keep_bases(&mut self, area: &Area, bases: &Path) {
        let files = match scan_local(&area.local, area.core).await {
            Ok(files) => files,
            Err(e) => {
                log::warn!("cloud: no copy of the synced settings kept: {e}");
                return;
            }
        };
        for (rel, file) in files {
            let logical = format!("{}{rel}", area.prefix());
            if self.index.get(&logical).is_none_or(|e| e.md5 != file.md5) {
                continue;
            }
            let target = bases.join(&logical);
            if local_md5(&target).await.ok().flatten().as_ref() == Some(&file.md5) {
                continue;
            }
            let kept = match read_file(&area.local_path(&rel)).await {
                Ok(bytes) if md5_hex(&bytes) == file.md5 => write_file(&target, bytes).await,
                Ok(_) => Ok(()),
                Err(e) => Err(e),
            };
            if let Err(e) = kept {
                log::warn!("cloud: no copy of the synced {logical} kept: {e}");
            }
        }
    }

    /// Settles the conflict on `rel` keeping `keep`; the other side's content stays as a copy
    /// under `conflicts/<now>-<device>/<rel>`: this device's here, Drive's on Drive and here,
    /// whatever the file, so the game's backups list it. `Ok(false)`: the file is no longer in
    /// conflict (it changed since the question): nothing was done, plan again.
    pub async fn resolve(
        &mut self,
        area: &Area,
        rel: &str,
        keep: Keep,
        now: u64,
    ) -> Result<bool, SyncError> {
        let steps = self.plan(area).await?;
        let Some(step) = steps.iter().find(|s| s.rel == rel) else {
            return Ok(false);
        };
        self.resolve_step(area, step, keep, now).await
    }

    /// [`Syncer::resolve`] on a step already planned, so that the answer for several files plans
    /// once; a side that changed since is still left alone.
    pub async fn resolve_step(
        &mut self,
        area: &Area,
        step: &Step,
        keep: Keep,
        now: u64,
    ) -> Result<bool, SyncError> {
        let rel = step.rel.as_str();
        let (Decision::Conflict, Some(local), Some(remote)) =
            (step.decision, step.local.as_ref(), step.remote.as_ref())
        else {
            return Ok(false);
        };
        let (dir, name) = split_rel(rel);
        match keep {
            Keep::Local | Keep::Both => {
                let who = remote
                    .app_properties
                    .get("deviceName")
                    .map_or(UNKNOWN_DEVICE, String::as_str);
                // The other side's copy comes here too, under `conflicts/`, where the game's
                // backups list it.
                let bytes = self.drive.download(&remote.id).await?;
                if remote.md5.as_deref() != Some(md5_hex(&bytes).as_str()) {
                    return Err(SyncError::Request(format!(
                        "{rel}: the download does not match Drive's checksum"
                    )));
                }
                let brought = keep_copy(area, &conflict_stamp(now, who), rel, bytes).await?;
                if !self.copied_already(area, rel, remote).await? {
                    let mut folder = vec![CONFLICTS.to_owned(), conflict_stamp(now, who)];
                    folder.extend(dir.iter().map(|s| (*s).to_owned()));
                    let target = self.ensure_in_area(area, &folder).await?;
                    self.drive.copy(&remote.id, &target, name).await?;
                }
                note_and_trim(area, rel, brought).await;
                // Drive's copy is now the one decided over: push over it.
                let mut over = step.clone();
                over.remote = Some(remote.clone());
                let Some(transfer) = self.push(area, &over).await? else {
                    return Ok(false);
                };
                log::info!("{}", transfer.line());
            }
            Keep::Remote => {
                let bytes = read_file(&area.local_path(rel)).await?;
                if md5_hex(&bytes) != local.md5 {
                    return Ok(false);
                }
                let stamp = conflict_stamp(now, &self.device.name);
                keep_copy(area, &stamp, rel, bytes).await?;
                let Some(transfer) = self.pull(area, step).await? else {
                    return Ok(false);
                };
                log::info!("{}", transfer.line());
            }
        }
        Ok(true)
    }

    /// Whether a folder under `area`'s `conflicts/` on Drive already holds `rel` with what
    /// `file` holds: an answer whose push failed after its copy was made is given again.
    async fn copied_already(
        &mut self,
        area: &Area,
        rel: &str,
        file: &RemoteFile,
    ) -> Result<bool, SyncError> {
        let (Some(md5), Some(base)) = (&file.md5, self.area_folder(area, false).await?) else {
            return Ok(false);
        };
        let Some(conflicts) = self.drive.find(&base, CONFLICTS).await? else {
            return Ok(false);
        };
        let kept = self.list_tree(&conflicts.id, None).await?;
        Ok(kept.files.iter().any(|(path, f)| {
            path.split_once('/').is_some_and(|(_, at)| at == rel) && f.md5.as_ref() == Some(md5)
        }))
    }

    /// Whether the game of `area` is open on another device.
    pub async fn in_use(&mut self, area: &Area, now: u64) -> Result<InUse, SyncError> {
        let Some(folder) = self.area_folder(area, false).await? else {
            return Ok(InUse::Free);
        };
        let folder = self.drive.get(&folder).await?;
        Ok(marker::in_use(
            Marker::read(&folder.app_properties).as_ref(),
            &self.device.id,
            now,
        ))
    }

    /// Marks the game of `area` as open on this device, or refreshes this device's heartbeat.
    pub async fn claim(&mut self, area: &Area, now: u64) -> Result<(), SyncError> {
        let folder = self.ensure_in_area(area, &[]).await?;
        let current = self.drive.get(&folder).await?;
        // A marker of this device after an earlier close is a new session: since now.
        let since = Marker::read(&current.app_properties)
            .filter(|m| m.device == self.device.id && m.phase == Phase::Open)
            .map_or(now, |m| m.since);
        let mine = Marker {
            device: self.device.id.clone(),
            name: self.device.name.clone(),
            since,
            beat: now,
            phase: Phase::Open,
        };
        self.drive.set_properties(&folder, &mine.set()).await?;
        Ok(())
    }

    /// Takes this device's marker off the game of `area` (another device's is left alone).
    pub async fn release(&mut self, area: &Area) -> Result<(), SyncError> {
        let Some(folder) = self.area_folder(area, false).await? else {
            return Ok(());
        };
        let current = self.drive.get(&folder).await?;
        if Marker::read(&current.app_properties).is_some_and(|m| m.device == self.device.id) {
            self.drive.set_properties(&folder, &Marker::clear()).await?;
        }
        Ok(())
    }

    /// After a sync of `area` that went through: [`Syncer::release`], only when its folder, as
    /// this syncer found it, held a marker of this device (a close whose saves did not go up, or
    /// a session that never closed): its saves are on Drive now. No Drive call otherwise.
    pub async fn release_found(&mut self, area: &Area) -> Result<(), SyncError> {
        match &area.remote {
            Remote::Game { key, .. } if self.marked.contains(key) => self.release(area).await,
            Remote::Game { .. } | Remote::Path(_) => Ok(()),
        }
    }

    /// Writes this device's own file `name` in `EmuDome/<folder>/` (its library list): only
    /// this device writes it, so it is replaced without a decision.
    pub async fn publish(
        &mut self,
        folder: &[String],
        name: &str,
        bytes: Vec<u8>,
    ) -> Result<RemoteFile, SyncError> {
        let parent = self.ensure_folder(folder).await?;
        let props = self.device_props(&Properties::new());
        match self.drive.find(&parent, name).await? {
            Some(f) => {
                self.drive
                    .update(&f.id, &props, Content::Bytes(bytes))
                    .await
            }
            None => {
                self.drive
                    .create(&parent, name, &props, Content::Bytes(bytes))
                    .await
            }
        }
    }

    fn record_in_sync(&mut self, path: &str, step: &Step) -> Result<(), SyncError> {
        match (&step.local, &step.remote) {
            (Some(l), Some(r)) => {
                let entry = Entry {
                    id: r.id.clone(),
                    md5: l.md5.clone(),
                    modified: r.modified,
                    size: l.size,
                };
                if self.index.get(path).as_ref() != Some(&entry) {
                    self.index.set(path, entry)?;
                }
                Ok(())
            }
            // Gone from both sides: nothing to remember.
            _ => self.index.remove(path),
        }
    }

    /// Brings Drive's copy of `step` here. `Ok(false)`: the local file changed since the plan
    /// (left for the next sync).
    async fn pull(&mut self, area: &Area, step: &Step) -> Result<Option<Transfer>, SyncError> {
        let remote = step
            .remote
            .as_ref()
            .ok_or_else(|| SyncError::Request("pull without a Drive file".into()))?;
        let logical = format!("{}{}", area.prefix(), step.rel);
        let started = Instant::now();
        let bytes = self.drive.download(&remote.id).await?;
        let elapsed = started.elapsed();
        let md5 = md5_hex(&bytes);
        if remote.md5.as_deref() != Some(md5.as_str()) {
            return Err(SyncError::Request(format!(
                "{}: the download does not match Drive's checksum",
                step.rel
            )));
        }
        let path = area.local_path(&step.rel);
        let now_local = local_md5(&path).await?;
        if now_local.as_deref() != step.local.as_ref().map(|l| l.md5.as_str()) {
            return Ok(None);
        }
        let size = bytes.len() as u64;
        write_file(&path, bytes).await?;
        // Drive's time, not the download's: a save with no time in its record is ordered by its
        // file's (#197), and a pull must not make it look like the newest.
        keep_time(&path, remote.modified).await;
        self.index.set(
            &logical,
            Entry {
                id: remote.id.clone(),
                md5,
                modified: remote.modified,
                size,
            },
        )?;
        Ok(Some(Transfer::new(
            "Pull", logical, size, elapsed, "download",
        )))
    }

    /// Sends this device's copy of `step` to Drive. `Ok(None)`: one side changed since the
    /// plan (left for the next sync).
    async fn push(&mut self, area: &Area, step: &Step) -> Result<Option<Transfer>, SyncError> {
        self.push_with(area, step, None).await
    }

    /// [`Syncer::push`], its bytes told to `follow` as they go up (a file above
    /// [`READ_WHOLE`]).
    async fn push_with(
        &mut self,
        area: &Area,
        step: &Step,
        follow: Option<drive::Sent>,
    ) -> Result<Option<Transfer>, SyncError> {
        let job = self.push_job(area, step);
        let parent = self.parent_for(area, &job).await?;
        let mut sent = send_push(self.drive, &job, parent.as_deref(), follow.clone()).await?;
        if matches!(sent, Sent::NeedsParent) {
            // Gone from Drive since the plan: made again, in its folder.
            let parent = self.ensure_in_area(area, &parent_path(&step.rel)).await?;
            sent = send_push(self.drive, &job, Some(&parent), follow).await?;
        }
        match sent {
            Sent::Done(up) => self.record_push(&job, up).map(Some),
            Sent::Changed | Sent::Gone | Sent::NeedsParent => Ok(None),
        }
    }

    /// [`Syncer::push`] in a run that has moved `before` of its `total` bytes. A file above
    /// [`READ_WHOLE`] goes up a piece at a time, and the run's progress (and the closing marker's)
    /// follows each piece as it goes to the connection, not only the file's end (#237: a DS quick
    /// save of 19 MB held the bar at «0 of 19 MB» for its whole trip). A smaller file is one
    /// request: its bytes are counted when it ends, by the caller.
    async fn push_followed(
        &mut self,
        area: &Area,
        step: &Step,
        before: u64,
        total: u64,
    ) -> Result<Option<Transfer>, SyncError> {
        if step.local.as_ref().is_none_or(|l| l.size <= READ_WHOLE) {
            return self.push(area, step).await;
        }
        // The pieces are read on the connection's side (the request body), where the syncer's
        // borrowed progress cannot go: they are handed over through a watch channel, and told
        // from here while the push runs.
        let (tx, mut rx) = tokio::sync::watch::channel(0u64);
        let follow = drive::Sent::new(move |n| {
            tx.send_replace(n);
        });
        let (progress, moved) = (self.progress, self.moved.clone());
        let tell = async move {
            while rx.changed().await.is_ok() {
                let n = before.saturating_add(*rx.borrow_and_update()).min(total);
                *moved.lock() = (n, total);
                if let Some(progress) = progress {
                    progress(n, total);
                }
            }
            // Every follower dropped (the upload ended): nothing more comes; wait for the push.
            std::future::pending::<()>().await;
        };
        let push = std::pin::pin!(self.push_with(area, step, Some(follow)));
        let tell = std::pin::pin!(tell);
        match futures_util::future::select(push, tell).await {
            futures_util::future::Either::Left((result, _)) => result,
            futures_util::future::Either::Right(((), push)) => push.await,
        }
    }

    /// What the upload of `step` needs, taken before it starts.
    fn push_job(&self, area: &Area, step: &Step) -> PushJob {
        PushJob {
            logical: format!("{}{}", area.prefix(), step.rel),
            path: area.local_path(&step.rel),
            props: self.device_props(&area.props),
            step: step.clone(),
        }
    }

    /// The folder a file Drive does not have yet goes into (made where missing); none for a file
    /// that is already there.
    async fn parent_for(
        &mut self,
        area: &Area,
        job: &PushJob,
    ) -> Result<Option<String>, SyncError> {
        if job.step.remote.is_some() {
            return Ok(None);
        }
        self.ensure_in_area(area, &parent_path(&job.step.rel))
            .await
            .map(Some)
    }

    /// Remembers in the index a file that went up: only now, once Drive has it.
    fn record_push(&mut self, job: &PushJob, up: Uploaded) -> Result<Transfer, SyncError> {
        let md5 = up
            .made
            .md5
            .clone()
            .ok_or_else(|| SyncError::Request("Drive gave no checksum".into()))?;
        let local_size = job.step.local.as_ref().map_or(0, |l| l.size);
        self.index.set(
            &job.logical,
            Entry {
                id: up.made.id,
                md5,
                modified: up.made.modified,
                size: up.made.size.unwrap_or(local_size),
            },
        )?;
        Ok(Transfer::new(
            "Push",
            job.logical.clone(),
            up.size,
            up.elapsed,
            upload_mode(up.size),
        ))
    }

    /// The small files of a push (`steps`, each at most [`READ_WHOLE`]) going up
    /// [`PUSH_PARALLEL`] at a time: on a phone each is a request of its own and the time is the
    /// round trip, not the bytes (#197). Each file is told to `progress` and logged as it ends.
    /// The cancel flag is looked at before each file starts. A file that fails stops the
    /// others from starting; the ones already moving finish and are remembered (they are on
    /// Drive), and the push then fails with the first error: nothing is reported as sent that
    /// is not.
    async fn push_small(
        &mut self,
        area: &Area,
        steps: Vec<Step>,
        out: &mut Outcome,
        done: &mut u64,
        total: u64,
    ) -> Result<(), SyncError> {
        let mut jobs = Vec::with_capacity(steps.len());
        for step in &steps {
            let job = self.push_job(area, step);
            let parent = self.parent_for(area, &job).await?;
            jobs.push((job, parent));
        }
        let failed = AtomicBool::new(false);
        let (drive, cancel, failed_ref) = (self.drive, self.cancel, &failed);
        let mut sending = stream::iter(jobs)
            .map(move |(job, parent)| async move {
                let stop = failed_ref.load(Ordering::SeqCst)
                    || cancel.is_some_and(|c| c.load(Ordering::SeqCst));
                if stop {
                    return (job, Ok(None));
                }
                let sent = send_push(drive, &job, parent.as_deref(), None).await;
                if sent.is_err() {
                    failed_ref.store(true, Ordering::SeqCst);
                }
                (job, sent.map(Some))
            })
            .buffer_unordered(PUSH_PARALLEL);
        let mut first_error = None;
        let mut again = Vec::new();
        while let Some((job, sent)) = sending.next().await {
            match sent {
                // Not started: cancelled, or another file failed first.
                Ok(None) => out.waiting.push(job.logical),
                Ok(Some(sent @ (Sent::Changed | Sent::Gone))) => {
                    out.unsent |= matches!(sent, Sent::Changed);
                    out.waiting.push(job.logical.clone());
                    self.moved_one(done, total, &job);
                }
                Ok(Some(Sent::NeedsParent)) => again.push(job.step),
                Ok(Some(Sent::Done(up))) => match self.record_push(&job, up) {
                    Ok(transfer) => {
                        log::info!("{}", transfer.line());
                        out.pushed.push(job.logical.clone());
                        self.moved_one(done, total, &job);
                    }
                    Err(e) => {
                        failed.store(true, Ordering::SeqCst);
                        first_error.get_or_insert(e);
                    }
                },
                Err(e) => {
                    first_error.get_or_insert(e);
                }
            }
        }
        drop(sending);
        if let Some(e) = first_error {
            return Err(e);
        }
        // Files Drive no longer had: made again, one at a time (their folder is made first).
        for step in again {
            let path = format!("{}{}", area.prefix(), step.rel);
            let size = step.local.as_ref().map_or(0, |l| l.size);
            match self.push(area, &step).await? {
                Some(transfer) => {
                    log::info!("{}", transfer.line());
                    out.pushed.push(path);
                }
                None => {
                    out.unsent = true;
                    out.waiting.push(path);
                }
            }
            *done += size;
            self.tell(*done, total);
        }
        Ok(())
    }

    /// One more file of the run is over: its bytes counted, the run's progress told.
    fn moved_one(&self, done: &mut u64, total: u64, job: &PushJob) {
        *done += job.step.local.as_ref().map_or(0, |l| l.size);
        self.tell(*done, total);
    }

    fn tell(&self, done: u64, total: u64) {
        *self.moved.lock() = (done, total);
        if let Some(progress) = self.progress {
            progress(done, total);
        }
    }

    fn device_props(&self, area_props: &Properties) -> Properties {
        let mut props = area_props.clone();
        props.insert("device".into(), self.device.id.clone());
        props.insert("deviceName".into(), self.device.name.clone());
        props
    }

    /// The gate of the folders' structure on Drive, shared by every syncer of the run
    /// ([`SyncIndex::structure`]): held while a folder is looked for or made, never during a
    /// transfer. Waited for in steps of 50 ms, so a stop (`with_cancel`) ends the wait.
    async fn lock_structure(&self) -> Result<tokio::sync::OwnedMutexGuard<()>, SyncError> {
        let gate = self.index.structure();
        let started = Instant::now();
        let mut told = false;
        // Free: no stop is looked at (a run stopped before it began plans, and moves nothing).
        if let Ok(guard) = gate.clone().try_lock_owned() {
            return Ok(guard);
        }
        loop {
            if self.cancelled() {
                return Err(SyncError::Cancelled);
            }
            match tokio::time::timeout(Duration::from_millis(50), gate.clone().lock_owned()).await {
                Ok(guard) => {
                    if told {
                        log::info!(
                            "cloud: the folders on Drive were free after {} ms",
                            started.elapsed().as_millis()
                        );
                    }
                    return Ok(guard);
                }
                Err(_) => {
                    if !told {
                        log::info!(
                            "cloud: waits for another run to finish making folders on Drive"
                        );
                        told = true;
                    }
                }
            }
        }
    }

    /// The id of EmuDome's folder ([`root::resolve`]), made when missing only with `create`.
    /// The first time a device uses a folder it remembers, what older versions left in it is
    /// adopted ([`layout::migrate`]) before anything else is looked for in it.
    pub async fn root_id(&mut self, create: bool) -> Result<Option<String>, SyncError> {
        if let Some(found) = &self.root {
            if found.remembered || !create {
                return Ok(Some(found.id.clone()));
            }
        }
        let want = if create { Want::Write } else { Want::Look };
        let _structure = self.lock_structure().await?;
        let Some(folder) = root::resolve(self.drive, &self.index, want).await? else {
            self.root = None;
            return Ok(None);
        };
        let remembered = self.index.root().is_some_and(|r| r.id == folder.id);
        if remembered && !layout::is_current(&folder) {
            let none = BTreeMap::new();
            layout::migrate(self.drive, &folder, self.titles.unwrap_or(&none)).await?;
        }
        self.root = Some(FoundRoot {
            id: folder.id.clone(),
            remembered,
        });
        Ok(Some(folder.id))
    }

    /// The id of `EmuDome/<path...>`, if it exists.
    pub async fn find_folder(&mut self, path: &[String]) -> Result<Option<String>, SyncError> {
        let Some(mut id) = self.root_id(false).await? else {
            return Ok(None);
        };
        for name in path {
            match self.drive.find(&id, name).await?.filter(|f| f.folder) {
                Some(f) => id = f.id,
                None => return Ok(None),
            }
        }
        Ok(Some(id))
    }

    /// The id of `game`'s folder ([`layout::find_game`]: one query, wherever it is in EmuDome's
    /// folder), made with `create` (named by `title`, else by the caller's titles). A folder an
    /// older version named by the key's hex gets its title here once one is known.
    async fn game_folder(
        &mut self,
        game: &GameKey,
        title: Option<&str>,
        create: bool,
    ) -> Result<Option<String>, SyncError> {
        // Before writing into it, EmuDome's folder is remembered (a lookup may have found it
        // without remembering it).
        let root = self.root_id(create).await?;
        if let Some(id) = self.games.get(game) {
            return Ok(Some(id.clone()));
        }
        let Some(root) = root else {
            return Ok(None);
        };
        let _structure = self.lock_structure().await?;
        let title = title.map(str::to_owned).or_else(|| {
            self.titles
                .and_then(|t| t.get(game))
                .and_then(|t| layout::clean_title(t))
        });
        let ours = self.root.as_ref().is_some_and(|r| r.remembered);
        let id = match layout::find_game(self.drive, &root, game).await? {
            Some(folder) => {
                if Marker::read(&folder.app_properties).is_some_and(|m| m.device == self.device.id)
                {
                    self.marked.insert(game.clone());
                }
                // Only in a folder this device uses: a lookup in one never chosen writes nothing.
                if let (true, Some(title)) = (ours, &title) {
                    layout::name_game(self.drive, &folder, game, title).await?;
                }
                folder.id
            }
            None if create => {
                layout::create_game(self.drive, &root, game, title.as_deref())
                    .await?
                    .id
            }
            None => return Ok(None),
        };
        self.games.insert(game.clone(), id.clone());
        Ok(Some(id))
    }

    /// The id of `area`'s folder on Drive, made with `create`.
    async fn area_folder(
        &mut self,
        area: &Area,
        create: bool,
    ) -> Result<Option<String>, SyncError> {
        match &area.remote {
            Remote::Game { key, title } => self.game_folder(key, title.as_deref(), create).await,
            Remote::Path(path) if create => self.ensure_folder(path).await.map(Some),
            Remote::Path(path) => self.find_folder(path).await,
        }
    }

    /// The id of `<area's folder>/<path...>`, made where missing.
    async fn ensure_in_area(&mut self, area: &Area, path: &[String]) -> Result<String, SyncError> {
        let base = self
            .area_folder(area, true)
            .await?
            .ok_or_else(|| SyncError::NotFound("EmuDome's folder".into()))?;
        self.ensure_under(base, path).await
    }

    /// The id of the folder of `console`'s game files (`EmuDome/games/<console name>/`), made
    /// where missing.
    pub async fn games_folder(
        &mut self,
        console: emudome_core::settings::ConsoleId,
    ) -> Result<String, SyncError> {
        let root = self
            .root_id(true)
            .await?
            .ok_or_else(|| SyncError::NotFound("EmuDome's folder".into()))?;
        let _structure = self.lock_structure().await?;
        layout::ensure_games_console(self.drive, &root, console).await
    }

    /// The id of `EmuDome/<path...>`, made where missing.
    pub async fn ensure_folder(&mut self, path: &[String]) -> Result<String, SyncError> {
        let id = self
            .root_id(true)
            .await?
            .ok_or_else(|| SyncError::NotFound("EmuDome's folder".into()))?;
        let _structure = self.lock_structure().await?;
        self.ensure_under(id, path).await
    }

    /// The id of `<parent>/<path...>`, made where missing (found by name: the sub-folders of an
    /// area keep the names its files have on the disk).
    async fn ensure_under(&self, parent: String, path: &[String]) -> Result<String, SyncError> {
        let mut id = parent;
        for name in path {
            id = match self.drive.find(&id, name).await?.filter(|f| f.folder) {
                Some(f) => f.id,
                None => {
                    self.drive
                        .create_folder(&id, name, &Properties::new())
                        .await?
                        .id
                }
            };
        }
        Ok(id)
    }

    /// Every file under the folder `id`, by its `/`-separated path (the oldest of two with the
    /// same name), the excluded ones left out. `core`'s device caches are not files of the
    /// sync and are not descended into: what stands at such a path (the folder itself when
    /// Drive has one) is listed apart, in `Listing::caches`.
    ///
    /// The tree is walked one level at a time, each call asking for the children of up to
    /// [`drive::LIST_PARENTS_MAX`] folders of the level at once (`DriveApi::list_in`, each file
    /// placed by its `parents`): a tree of any number of folders costs about its depth in
    /// calls, not one call per folder (a 3DS game's saves have dozens). It is always read from
    /// Drive as it is now, never from a listing made earlier. Where a level takes several
    /// calls, the oldest of two same-named files wins only within one call's answer.
    async fn list_tree(&self, id: &str, core: Option<&CoreProfile>) -> Result<Listing, SyncError> {
        let mut out = Listing::default();
        // The folders of the level being listed, each with the path prefixes its children take
        // (a folder found under two names of the tree is listed once, placed under both).
        let mut level: BTreeMap<String, Vec<String>> = BTreeMap::new();
        level.insert(id.to_owned(), vec![String::new()]);
        while !level.is_empty() {
            let mut next: BTreeMap<String, Vec<String>> = BTreeMap::new();
            let ids: Vec<String> = level.keys().cloned().collect();
            for batch in ids.chunks(drive::LIST_PARENTS_MAX) {
                for f in self.drive.list_in(batch).await? {
                    for folder in f.parents.iter().filter(|p| batch.contains(p)) {
                        for prefix in level.get(folder).into_iter().flatten() {
                            let rel = format!("{prefix}{}", f.name);
                            if excluded(&rel) {
                                continue;
                            }
                            if core.is_some_and(|c| c.is_device_cache(&rel)) {
                                out.caches.push((rel, f.clone()));
                            } else if f.folder {
                                let below = next.entry(f.id.clone()).or_default();
                                let prefix = format!("{rel}/");
                                if !below.contains(&prefix) {
                                    below.push(prefix);
                                }
                            } else {
                                out.files.entry(rel).or_insert_with(|| f.clone());
                            }
                        }
                    }
                }
            }
            level = next;
        }
        Ok(out)
    }

    /// Drive's old copies of `area`'s core's device caches (`caches`, from
    /// [`Syncer::list_tree`]) put in Drive's trash (never deleted for good), and the index's
    /// entries for every such path dropped, found on Drive or not, in one write. Only a path
    /// the core calls a cache is touched: a game's own saves (`Azahar/nand`, `sdmc`,
    /// `sysdata`) never are. A copy that cannot be trashed is logged and the next sync tries
    /// again; one already gone counts as trashed. A second run finds nothing to do.
    async fn clean_caches(
        &self,
        area: &Area,
        caches: Vec<(String, RemoteFile)>,
    ) -> Result<(), SyncError> {
        let Some(core) = area.core else {
            return Ok(());
        };
        let prefix = area.prefix();
        for (rel, f) in caches {
            match self.drive.trash(&f.id).await {
                Ok(()) => log::info!("cloud: old cache {prefix}{rel} put in Drive's trash"),
                Err(SyncError::NotFound(_)) => {}
                Err(e) => log::warn!("cloud: old cache {prefix}{rel} not trashed: {e}"),
            }
        }
        let stale: Vec<String> = self
            .index
            .under(&prefix)
            .into_iter()
            .map(|(path, _)| path)
            .filter(|path| core.is_device_cache(&path[prefix.len()..]))
            .collect();
        if !stale.is_empty() {
            self.index.remove_many(&stale)?;
            log::info!(
                "cloud: {} index entries of {prefix}'s device caches dropped",
                stale.len()
            );
        }
        Ok(())
    }
}

/// What [`Syncer::list_tree`] found under a folder.
#[derive(Default)]
struct Listing {
    /// The files of the sync, by path.
    files: BTreeMap<String, RemoteFile>,
    /// What stands at a device cache's path (a folder or a file), by path: every one found.
    caches: Vec<(String, RemoteFile)>,
}

/// While a push after exit runs: its closing marker written again as the push moves (looked at
/// every [`CLOSING_REFRESH`]) and at least every [`marker::CLOSING_BEAT`], with the push's bytes
/// done / in all, until `stop`. A device that took the marker over (played anyway) keeps it: the
/// refresh stops. A failed write is tried again at the next look.
async fn refresh_closing<D: DriveApi>(
    drive: &D,
    device: &str,
    mark: ClosingMark,
    moved: &Mutex<(u64, u64)>,
    stop: &AtomicBool,
) {
    let started = Instant::now();
    let Phase::Closing { closed, .. } = mark.marker.phase else {
        return;
    };
    let (mut written, mut progress) = (mark.marker.beat, (0, 0));
    loop {
        // Looked at in small steps, so the push's end is never kept waiting.
        let look = Instant::now();
        while look.elapsed() < Duration::from_millis(CLOSING_REFRESH) {
            if stop.load(Ordering::SeqCst) {
                return;
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        let elapsed = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
        let now = mark.marker.beat.saturating_add(elapsed);
        let at = *moved.lock();
        if !marker::closing_refresh_due(written, progress, now, at) {
            continue;
        }
        match drive.get(&mark.folder).await {
            Ok(f) if marker::may_mark(Marker::read(&f.app_properties).as_ref(), device) => {}
            Ok(_) => {
                log::info!("cloud: another device took the marker over: no more refresh");
                return;
            }
            Err(e) => {
                log::info!("cloud: the closing marker was not read: {e}");
                continue;
            }
        }
        if stop.load(Ordering::SeqCst) {
            return;
        }
        let fresh = Marker {
            beat: now,
            phase: Phase::Closing {
                closed,
                done: at.0,
                total: at.1,
            },
            ..mark.marker.clone()
        };
        match drive.set_properties(&mark.folder, &fresh.set()).await {
            Ok(_) => (written, progress) = (now, at),
            Err(e) => log::info!("cloud: the closing marker was not refreshed: {e}"),
        }
    }
}

fn conflict_of(path: &str, step: &Step) -> Conflict {
    let (local_size, local_modified) = step.local.as_ref().map_or((0, 0), |l| (l.size, l.modified));
    let remote = step.remote.as_ref();
    Conflict {
        path: path.to_owned(),
        local_size,
        local_modified,
        remote_size: remote.and_then(|r| r.size).unwrap_or(0),
        remote_modified: remote.map_or(0, |r| r.modified),
        remote_device: remote.and_then(|r| r.app_properties.get("deviceName").cloned()),
        remote_play_time: remote
            .and_then(|r| r.app_properties.get("playTime"))
            .and_then(|t| t.parse().ok()),
    }
}

/// `a/b/c.sav` → (`["a", "b"]`, `c.sav`).
fn split_rel(rel: &str) -> (Vec<&str>, &str) {
    let mut parts: Vec<&str> = rel.split('/').collect();
    let name = parts.pop().unwrap_or(rel);
    (parts, name)
}

/// Keeps `bytes`, the side of a conflict on `rel` that an answer leaves, as
/// `conflicts/<stamp>/<rel>`, unless a copy of `rel` there already holds them: an answer that
/// fails further on (the upload, the download) is given again, and writes none twice. The path
/// of the copy holding them.
async fn keep_copy(
    area: &Area,
    stamp: &str,
    rel: &str,
    bytes: Vec<u8>,
) -> Result<PathBuf, SyncError> {
    let (conflicts, rel_owned, md5) = (area.local_path(CONFLICTS), rel.to_owned(), md5_hex(&bytes));
    let held = tokio::task::spawn_blocking(move || {
        copies_of(&conflicts, &rel_owned)
            .into_iter()
            .find(|copy| std::fs::read(copy).is_ok_and(|b| md5_hex(&b) == md5))
    })
    .await
    .map_err(SyncError::local_other)?;
    if let Some(copy) = held {
        return Ok(copy);
    }
    let copy = area.local_path(&format!("{CONFLICTS}/{stamp}/{rel}"));
    write_file(&copy, bytes).await?;
    Ok(copy)
}

/// The copies of `rel` kept under the folders of `conflicts`; none when it cannot be listed.
fn copies_of(conflicts: &Path, rel: &str) -> Vec<PathBuf> {
    std::fs::read_dir(conflicts)
        .into_iter()
        .flatten()
        .flatten()
        .map(|folder| rel.split('/').fold(folder.path(), |p, s| p.join(s)))
        .filter(|copy| copy.is_file())
        .collect()
}

/// Notes that Drive holds what `copy`, a local conflict copy of `rel`, holds, then removes the
/// oldest so noted copies of `rel` past [`CONFLICT_COPIES`]. A copy with no note may be its
/// version's only one and is never removed, nor is `copy`. A failure is logged: the answer
/// stands either way.
async fn note_and_trim(area: &Area, rel: &str, copy: PathBuf) {
    let (conflicts, rel) = (area.local_path(CONFLICTS), rel.to_owned());
    let trimmed = tokio::task::spawn_blocking(move || {
        if let Err(e) = std::fs::write(on_drive_note(&copy), b"") {
            log::warn!("cloud: {} not noted as on Drive: {e}", copy.display());
        }
        let mut noted: Vec<(u64, PathBuf)> = copies_of(&conflicts, &rel)
            .into_iter()
            .filter(|c| on_drive_note(c).is_file())
            .map(|c| (kept_at(&conflicts, &c), c))
            .collect();
        noted.sort();
        remove_oldest(&conflicts, &noted, CONFLICT_COPIES, &copy);
    })
    .await;
    if let Err(e) = trimmed {
        log::warn!("cloud: conflict copies not trimmed: {e}");
    }
}

/// Removes the oldest local conflict copies of the settings file `rel` past
/// [`SETTINGS_CONFLICT_COPIES`], never `copy`, the one just written or found. A failure is
/// logged: the merge stands either way.
async fn trim_settings_copies(area: &Area, rel: &str, copy: PathBuf) {
    let (conflicts, rel) = (area.local_path(CONFLICTS), rel.to_owned());
    let trimmed = tokio::task::spawn_blocking(move || {
        let mut copies: Vec<(u64, PathBuf)> = copies_of(&conflicts, &rel)
            .into_iter()
            .map(|c| (kept_at(&conflicts, &c), c))
            .collect();
        copies.sort();
        remove_oldest(&conflicts, &copies, SETTINGS_CONFLICT_COPIES, &copy);
    })
    .await;
    if let Err(e) = trimmed {
        log::warn!("cloud: conflict copies not trimmed: {e}");
    }
}

/// Removes the copies of `copies` (oldest first) past the newest `keep`, never `spared`, each
/// with its note and the folders it leaves empty. A failure is logged.
fn remove_oldest(conflicts: &Path, copies: &[(u64, PathBuf)], keep: usize, spared: &Path) {
    for (_, old) in copies.iter().rev().skip(keep) {
        if old == spared {
            continue;
        }
        if let Err(e) = std::fs::remove_file(old) {
            log::warn!(
                "cloud: old conflict copy {} not removed: {e}",
                old.display()
            );
            continue;
        }
        let _ = std::fs::remove_file(on_drive_note(old));
        // The folders it leaves empty: one still holding a file is not removed.
        for dir in old.ancestors().skip(1).take_while(|d| *d != conflicts) {
            if std::fs::remove_dir(dir).is_err() {
                break;
            }
        }
    }
}

fn on_drive_note(copy: &Path) -> PathBuf {
    let mut name = copy.as_os_str().to_owned();
    name.push(ON_DRIVE_NOTE);
    PathBuf::from(name)
}

/// When the conflict copy at `copy` was kept, as its folder under `conflicts` says.
fn kept_at(conflicts: &Path, copy: &Path) -> u64 {
    copy.strip_prefix(conflicts)
        .ok()
        .and_then(|p| p.iter().next()?.to_str()?.split('-').next()?.parse().ok())
        .unwrap_or(0)
}

async fn read_file(path: &Path) -> Result<Vec<u8>, SyncError> {
    tokio::fs::read(path)
        .await
        .map_err(|e| SyncError::local(path, &e))
}

async fn write_file(path: &Path, bytes: Vec<u8>) -> Result<(), SyncError> {
    let target = path.to_path_buf();
    let needed = bytes.len() as u64;
    tokio::task::spawn_blocking(move || emudome_core::write_atomic(&target, &bytes))
        .await
        .map_err(SyncError::local_other)?
        .map_err(|e| SyncError::local_write(path, needed, &e))
}

/// Sets `path`'s mtime to `modified_ms` (Unix ms); a failure is logged: the file is whole either
/// way, it only orders as the download's time.
async fn keep_time(path: &Path, modified_ms: u64) {
    let target = path.to_path_buf();
    let at = std::time::UNIX_EPOCH + std::time::Duration::from_millis(modified_ms);
    let set = tokio::task::spawn_blocking(move || {
        std::fs::File::options()
            .write(true)
            .open(&target)?
            .set_modified(at)
    })
    .await;
    match set {
        Ok(Ok(())) => {}
        Ok(Err(e)) => log::warn!("{}: Drive's time not kept: {e}", path.display()),
        Err(e) => log::warn!("{}: Drive's time not kept: {e}", path.display()),
    }
}

async fn local_md5(path: &Path) -> Result<Option<String>, SyncError> {
    match tokio::fs::read(path).await {
        Ok(bytes) => Ok(Some(md5_hex(&bytes))),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(SyncError::local(path, &e)),
    }
}

/// Every file of `dir` (not the excluded ones, nor `core`'s device caches, which are not even
/// read) with its MD5, by `/`-separated path. A missing folder has no files.
async fn scan_local(
    dir: &Path,
    core: Option<&'static CoreProfile>,
) -> Result<BTreeMap<String, LocalFile>, SyncError> {
    let dir = dir.to_path_buf();
    tokio::task::spawn_blocking(move || {
        let mut out = BTreeMap::new();
        scan_into(&dir, "", core, &mut out)?;
        Ok(out)
    })
    .await
    .map_err(SyncError::local_other)?
}

fn scan_into(
    dir: &Path,
    prefix: &str,
    core: Option<&CoreProfile>,
    out: &mut BTreeMap<String, LocalFile>,
) -> Result<(), SyncError> {
    let local = |e: std::io::Error| SyncError::local(dir, &e);
    let entries = match std::fs::read_dir(dir) {
        Ok(entries) => entries,
        // The area's own folder missing has no files; a folder that went while it was walked
        // (a core removes its own) has none left either.
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(local(e)),
    };
    for entry in entries {
        let entry = entry.map_err(local)?;
        let Some(name) = entry.file_name().to_str().map(str::to_owned) else {
            log::warn!(
                "cloud: {} has a name that is not UTF-8: not synced",
                entry.path().display()
            );
            continue;
        };
        let rel = format!("{prefix}{name}");
        if excluded(&rel) || core.is_some_and(|c| c.is_device_cache(&rel)) {
            continue;
        }
        let meta = match entry.metadata() {
            Ok(meta) => meta,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue,
            Err(e) => return Err(local(e)),
        };
        if meta.is_dir() {
            scan_into(&entry.path(), &format!("{rel}/"), core, out)?;
        } else if meta.is_file() {
            let bytes = match std::fs::read(entry.path()) {
                Ok(bytes) => bytes,
                // Gone between the listing and the read: a core's file, not a failure.
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue,
                Err(e) => return Err(local(e)),
            };
            let modified = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX));
            out.insert(
                rel,
                LocalFile {
                    md5: md5_hex(&bytes),
                    size: bytes.len() as u64,
                    modified,
                },
            );
        }
    }
    Ok(())
}

/// One game of this device's library list (`EmuDome/library/<device id>.json`), so another
/// device can show «on the PC, not on this device».
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryGame {
    pub id: GameKey,
    pub title: String,
    pub play_time_secs: u64,
    /// Unix ms.
    pub last_played: Option<u64>,
}

/// The library list of `device`: what it has, never where (no path, no file name).
pub fn library_snapshot<'g>(
    device: &Device,
    games: impl IntoIterator<Item = &'g emudome_core::library::GameRecord>,
    now: u64,
) -> Vec<u8> {
    let games: Vec<LibraryGame> = games
        .into_iter()
        .map(|g| LibraryGame {
            id: g.id.clone(),
            title: g.shown_title().to_owned(),
            play_time_secs: g.play_time_secs,
            last_played: g.last_played,
        })
        .collect();
    let mut bytes = serde_json::to_vec_pretty(&serde_json::json!({
        "$schema": 1,
        "deviceId": device.id,
        "deviceName": device.name,
        "updated": now,
        "games": games,
    }))
    .unwrap_or_default();
    bytes.push(b'\n');
    bytes
}

#[cfg(test)]
mod tests;
