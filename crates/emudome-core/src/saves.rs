//! The saves of a game on disk (Saves section, boards V01–V05, E03, E04): what exists, the
//! backups of the in-game save and their rotation, restoring one, importing a save from another
//! emulator, setting a broken save aside. Pure file work, no core: the shell calls it while the
//! game is closed (the open session owns the `.sav` and rewrites it).
//!
//! Files, each game in its own folder named by its key ([`GameKey`], never the file name),
//! `<game>` = `<save_dir>/<console>/<hex>` ([`GameFiles`]):
//! - `<game>/game.sav`: the in-game save («Salvataggio del gioco»);
//! - `<game>/slotN.state` / `auto.state` (+ `.png` thumbnail, + `.json` [`SlotMeta`]): quick saves;
//! - `<game>/backups/<unix ms>.<reason>.sav`: backups of the in-game save;
//! - `<game>/conflicts/<unix ms>-<device>/`: what a Drive conflict kept aside (the sync writes it,
//!   [`conflict_stamp`]); each is listed with the backups, whatever it holds (in-game save, quick
//!   saves), restored as one and never rotated away;
//! - `<game>/broken-<unix ms>.sav`: an unreadable in-game save, set aside (E04);
//! - `<save_dir>/cores.json`: the last version seen of each core ([`CoreVersions`]), to tell
//!   which quick saves an older core made («Potrebbe non caricarsi»).
//!
//! Saves written before 2026-11-20 were named by the ROM's file stem, flat in `<save_dir>`:
//! [`crate::migration`] moves them once.

use std::collections::{BTreeMap, BTreeSet};
use std::io;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::core::GameFiles;
use crate::session::{AUTO_KEEP_MAX, AUTO_SLOT, AUTO_SLOTS};
use crate::settings::keys::{Reader, SAVES_AUTOSAVE};
use crate::{write_atomic, GameKey, IoCause};

/// The in-game save's file name, in a game's folder and in a conflict's copy of it.
pub const IN_GAME_SAVE: &str = "game.sav";
/// Where a Drive conflict's kept copies go, in a game's folder (and in every synced area).
pub const CONFLICTS: &str = "conflicts";
/// The device of a conflict copy whose writer did not say its name.
pub const UNKNOWN_DEVICE: &str = "drive";
/// Ends the name of the note the sync writes beside a conflict copy that Drive also holds.
pub const ON_DRIVE_NOTE: &str = ".on-drive";

/// The folder of one conflict's copy under [`CONFLICTS`]: when it was kept (Unix ms) and the
/// device whose version it is, spelled so that it is a safe file name.
pub fn conflict_stamp(now_ms: u64, device: &str) -> String {
    let clean: String = device
        .chars()
        .map(|c| if stamp_char(c) { c } else { '_' })
        .take(40)
        .collect();
    format!("{now_ms}-{clean}")
}

fn stamp_char(c: char) -> bool {
    c.is_alphanumeric() || c == '-' || c == '_'
}

/// When a conflict copy was kept and the device its folder names (`None`: it did not say), from
/// a [`conflict_stamp`]. Anything else, a path included, is not one.
fn parse_conflict_stamp(stamp: &str) -> Option<(u64, Option<String>)> {
    let (ms, device) = stamp.split_once('-')?;
    if ms.is_empty() || !ms.bytes().all(|b| b.is_ascii_digit()) || !device.chars().all(stamp_char) {
        return None;
    }
    // `_` stands for a space (and for any other character a file name cannot keep).
    let name = device.replace('_', " ").trim().to_owned();
    let said = !name.is_empty() && device != UNKNOWN_DEVICE;
    Some((ms.parse().ok()?, said.then_some(name)))
}

/// Why a backup was made (the board's «Avvio del gioco», «Prima dell’importazione», …).
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum BackupReason {
    /// The game started: the save as it was before this session rewrote it.
    Launch,
    /// Before a save from another emulator replaced it.
    Import,
    /// Before an older backup replaced it.
    Restore,
    /// The other version of a Drive conflict, kept aside ([`CONFLICTS`]).
    Conflict,
}

impl BackupReason {
    /// The reasons a file in `backups/` can be named by (a conflict's copy is not one).
    const ALL: [BackupReason; 3] = [Self::Launch, Self::Import, Self::Restore];

    fn tag(self) -> &'static str {
        match self {
            Self::Launch => "launch",
            Self::Import => "import",
            Self::Restore => "restore",
            Self::Conflict => "conflict",
        }
    }
}

/// Size and last change of a file.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FileStamp {
    pub size: u64,
    pub modified: Option<SystemTime>,
}

/// What a quick save slot is to its game (#197), for the interface to name a save («Rapido»)
/// without reading the game's files itself.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "SaveSlotKind")]
pub enum SlotKind {
    /// One of EmuDome's automatic saves.
    Auto,
    /// The game's quick slot (#110): the quick save shortcuts'.
    Quick,
    /// Another of the user's numbered slots.
    Numbered,
}

impl SlotKind {
    /// The kind of `slot` in a game whose quick slot is `quick_slot`.
    pub fn of(slot: u8, quick_slot: u8) -> Self {
        if crate::is_auto(slot) {
            Self::Auto
        } else if slot == quick_slot {
            Self::Quick
        } else {
            Self::Numbered
        }
    }
}

/// One quick save that exists.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QuickSave {
    /// [`AUTO_SLOT`] for the auto quick save.
    pub slot: u8,
    pub kind: SlotKind,
    pub file: FileStamp,
    /// When it was saved, Unix ms ([`saved_at`]: its record's time, else the file's).
    pub saved_at_ms: Option<u64>,
    pub thumb: Option<PathBuf>,
    /// Made by another version of its core than the last one seen: it might not load
    /// ([`is_outdated`]).
    pub outdated: bool,
}

// ---- What wrote a quick save («Potrebbe non caricarsi») ----

/// What wrote a quick save, kept beside it (`slotN.json`). A core's states often do not
/// load in another version of the same core.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SlotMeta {
    /// The core's `library_name` («mGBA»).
    pub core: String,
    /// The core's `library_version`.
    pub core_version: String,
    /// EmuDome's version.
    pub app_version: String,
    /// When it was saved, Unix ms: the order of the saves, which a file's mtime cannot give once
    /// it came from Drive. None in a record from before it was kept ([`saved_at`]).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub saved_at_ms: Option<u64>,
    /// The console's lid when it was saved (NDS only: melonDS keeps it out of its states). A
    /// loaded state brings the lid back to it ([`crate::lid::flip_needed`]). None: a record from
    /// before it was kept, or a console with no lid; read as «leave the lid alone». No `$schema`
    /// bump: an older EmuDome ignores the field, and this one reads its absence.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lid_closed: Option<bool>,
    /// The game the state was taken from: the library's content id ([`GameKey`], Trello #402).
    /// A state recorded for another game is refused at load, before the core sees it (a core may
    /// take another ROM's state and run it broken). None: a record from before it was kept, or one
    /// written by an older EmuDome; such a state loads as before (its origin cannot be known).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub content_id: Option<String>,
}

/// The last version seen of each core, by `library_name`, written at every game start.
pub type CoreVersions = BTreeMap<String, String>;

pub(crate) const CORE_VERSIONS: &str = "cores.json";

/// Whether a quick save might not load: its core has been seen since in another version.
/// No record (a save from before EmuDome kept them) or a core never seen: not outdated, so an
/// old save never raises a false alarm.
pub fn is_outdated(meta: Option<&SlotMeta>, seen: &CoreVersions) -> bool {
    meta.and_then(|m| seen.get(&m.core).map(|v| *v != m.core_version))
        .unwrap_or(false)
}

/// `seen` with `core` at `version`; `None` when it already was (nothing to write).
pub fn with_core_version(seen: &CoreVersions, core: &str, version: &str) -> Option<CoreVersions> {
    if seen.get(core).is_some_and(|v| v == version) {
        return None;
    }
    let mut next = seen.clone();
    next.insert(core.to_owned(), version.to_owned());
    Some(next)
}

/// The core versions seen so far (empty when none, or unreadable).
pub fn core_versions(save_dir: &Path) -> CoreVersions {
    std::fs::read(save_dir.join(CORE_VERSIONS))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

/// Records that `core` runs at `version` now (at a game start).
pub fn note_core_version(save_dir: &Path, core: &str, version: &str) -> io::Result<()> {
    let Some(next) = with_core_version(&core_versions(save_dir), core, version) else {
        return Ok(());
    };
    let bytes = serde_json::to_vec_pretty(&next).map_err(io::Error::other)?;
    std::fs::create_dir_all(save_dir)?;
    write_atomic(&save_dir.join(CORE_VERSIONS), &bytes)
}

/// What wrote slot `slot`, if recorded.
pub fn slot_meta(files: &GameFiles, slot: u8) -> Option<SlotMeta> {
    std::fs::read(files.meta(slot))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
}

/// Records what wrote slot `slot`, saved `at`.
pub fn write_slot_meta(
    files: &GameFiles,
    slot: u8,
    meta: &SlotMeta,
    at: SystemTime,
) -> io::Result<()> {
    let meta = SlotMeta {
        saved_at_ms: unix_ms(at),
        ..meta.clone()
    };
    let bytes = serde_json::to_vec(&meta).map_err(io::Error::other)?;
    write_atomic(&files.meta(slot), &bytes)
}

fn unix_ms(at: SystemTime) -> Option<u64> {
    let since = at.duration_since(std::time::UNIX_EPOCH).ok()?;
    u64::try_from(since.as_millis()).ok()
}

/// When slot `slot` was saved, Unix ms: its record's time, else its state's mtime (a record from
/// before times were kept); None when it holds no state.
pub fn saved_at(files: &GameFiles, slot: u8) -> Option<u64> {
    let modified = stamp(&files.slot(slot))?.modified;
    slot_meta(files, slot)
        .and_then(|m| m.saved_at_ms)
        .or_else(|| modified.and_then(unix_ms))
}

/// The automatic save to write next, among the first `keep` of [`AUTO_SLOTS`] (clamped to
/// 1..=[`AUTO_KEEP_MAX`]): the first with no state, else the oldest. The members past `keep`
/// are left as they are.
pub fn next_auto_slot(files: &GameFiles, keep: u8) -> u8 {
    let members = &AUTO_SLOTS[..usize::from(keep.clamp(1, AUTO_KEEP_MAX))];
    members
        .iter()
        .copied()
        .find(|slot| !files.slot(*slot).is_file())
        .or_else(|| {
            members
                .iter()
                .copied()
                .min_by_key(|slot| saved_at(files, *slot))
        })
        .unwrap_or(AUTO_SLOT)
}

/// The automatic save a close or a flush writes (`saves.autoexit` on): over the newest member
/// when it is younger than `every` (`saves.autoq`), so the backups stay spaced however often the
/// game closes or Android goes to the background; else the next one, as a periodic save.
pub fn exit_auto_slot(
    files: &GameFiles,
    keep: u8,
    every: Option<std::time::Duration>,
    now: SystemTime,
) -> u8 {
    let members = &AUTO_SLOTS[..usize::from(keep.clamp(1, AUTO_KEEP_MAX))];
    let newest = members
        .iter()
        .filter_map(|slot| Some((saved_at(files, *slot)?, *slot)))
        .max();
    let recent = |at: u64| {
        let age = unix_ms(now).map(|n| n.saturating_sub(at));
        every
            .zip(age)
            .is_some_and(|(every, age)| u128::from(age) < every.as_millis())
    };
    match newest {
        Some((at, slot)) if recent(at) => slot,
        _ => next_auto_slot(files, keep),
    }
}

/// The newest save of all, automatic or the user's (every slot that can exist, whatever
/// `saves.slots` lists now): where a game resumes.
pub fn newest_slot(files: &GameFiles) -> Option<u8> {
    slots_newest_first(files).first().copied()
}

/// Every save that exists, automatic or the user's, newest first: the order a game's start tries
/// them in when the newest does not load (another game's, a broken one).
pub fn slots_newest_first(files: &GameFiles) -> Vec<u8> {
    let mut saves: Vec<(u64, u8)> = AUTO_SLOTS
        .into_iter()
        .chain(1..=crate::quick_slot::LAST)
        .filter_map(|slot| Some((saved_at(files, slot)?, slot)))
        .collect();
    saves.sort_by_key(|&(at, _)| std::cmp::Reverse(at));
    saves.into_iter().map(|(_, slot)| slot).collect()
}

/// One backup of the in-game save.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Backup {
    /// What [`restore`] takes: the file name inside the backups folder, or
    /// `conflicts/<stamp>` for a conflict's copy.
    pub name: String,
    /// Unix ms of when it was made (a conflict's copy: when the conflict was answered).
    pub at_ms: u64,
    pub reason: BackupReason,
    pub size: u64,
    /// Whose version a conflict's copy is, if it said; `None` for the other reasons.
    pub device: Option<String>,
    /// What restoring it puts back: the in-game save (all a file of `backups/` holds),
    pub in_game: bool,
    /// these quick save slots (a conflict's copy), in order,
    pub slots: Vec<u8>,
    /// and other files of the game (a core's own).
    pub other_files: bool,
}

/// The quick save slot whose state, thumbnail or record the file `rel` (a path under a game's
/// folder) is, with its extension ([`GameFiles::slot`]'s names).
fn slot_file(rel: &Path) -> Option<(u8, &str)> {
    if rel.parent() != Some(Path::new("")) {
        return None;
    }
    let ext = rel.extension()?.to_str()?;
    let stem = rel.file_stem()?.to_str()?;
    let slot = if stem == "auto" {
        AUTO_SLOT
    } else if let Some(k) = stem.strip_prefix("auto-") {
        k.parse::<u8>().ok()?.checked_add(100)?
    } else {
        stem.strip_prefix("slot")?.parse().ok()?
    };
    matches!(ext, "state" | "json" | "png").then_some((slot, ext))
}

/// Everything saved for one game.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GameSaves {
    pub in_game: Option<FileStamp>,
    /// The quick saves that exist, auto quick save first, then by slot.
    pub quick: Vec<QuickSave>,
    /// The backups and the conflicts' copies ([`listed_backups`]), newest first.
    pub backups: Vec<Backup>,
    /// File names of in-game saves set aside as unreadable (E04), newest first.
    pub broken: Vec<String>,
}

impl GameSaves {
    pub fn is_empty(&self) -> bool {
        self.in_game.is_none() && self.quick.is_empty()
    }

    /// In-game save plus quick saves and their thumbnails, in bytes (backups not counted).
    pub fn bytes(&self) -> u64 {
        let thumbs: u64 = self
            .quick
            .iter()
            .filter_map(|q| q.thumb.as_ref())
            .filter_map(|t| std::fs::metadata(t).ok())
            .map(|m| m.len())
            .sum();
        self.in_game.as_ref().map_or(0, |f| f.size)
            + self.quick.iter().map(|q| q.file.size).sum::<u64>()
            + thumbs
    }

    /// The newest change among the in-game save and the quick saves.
    pub fn last_change(&self) -> Option<SystemTime> {
        self.in_game
            .iter()
            .chain(self.quick.iter().map(|q| &q.file))
            .filter_map(|f| f.modified)
            .max()
    }
}

fn stamp(path: &Path) -> Option<FileStamp> {
    let meta = std::fs::metadata(path).ok().filter(|m| m.is_file())?;
    Some(FileStamp {
        size: meta.len(),
        modified: meta.modified().ok(),
    })
}

fn backups_dir(files: &GameFiles) -> PathBuf {
    files.dir().join("backups")
}

/// The backup a file name stands for (`<unix ms>.<reason>.sav`).
fn parse_backup(name: &str) -> Option<(u64, BackupReason)> {
    let rest = name.strip_suffix(".sav")?;
    let (ms, tag) = rest.split_once('.')?;
    if ms.is_empty() || !ms.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let reason = BackupReason::ALL.into_iter().find(|r| r.tag() == tag)?;
    Some((ms.parse().ok()?, reason))
}

/// The time of an in-game save set aside (`broken-<unix ms>.sav`).
fn parse_broken(name: &str) -> Option<u64> {
    let ms = name.strip_prefix("broken-")?.strip_suffix(".sav")?;
    if ms.is_empty() || !ms.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    ms.parse().ok()
}

fn file_names(dir: &Path) -> Vec<String> {
    std::fs::read_dir(dir)
        .map(|entries| {
            entries
                .filter_map(Result::ok)
                .filter_map(|e| e.file_name().into_string().ok())
                .collect()
        })
        .unwrap_or_default()
}

/// The backups EmuDome made of a game's in-game save (`backups/`), newest first: what is
/// rotated, and «the latest backup» (E04).
pub fn backups(save_dir: &Path, game: &GameKey) -> Vec<Backup> {
    let files = GameFiles::new(save_dir, game);
    let dir = backups_dir(&files);
    let mut list: Vec<Backup> = file_names(&dir)
        .into_iter()
        .filter_map(|name| {
            let (at_ms, reason) = parse_backup(&name)?;
            let size = std::fs::metadata(dir.join(&name)).ok()?.len();
            Some(Backup {
                name,
                at_ms,
                reason,
                size,
                device: None,
                in_game: true,
                slots: Vec::new(),
                other_files: false,
            })
        })
        .collect();
    newest_first(&mut list);
    list
}

fn newest_first(list: &mut [Backup]) {
    list.sort_by(|a, b| b.at_ms.cmp(&a.at_ms).then_with(|| b.name.cmp(&a.name)));
}

/// The folder of the conflict copy `name` (`conflicts/<stamp>`), if `name` is one.
fn conflict_folder(files: &GameFiles, name: &str) -> Option<PathBuf> {
    let stamp = name.strip_prefix(CONFLICTS)?.strip_prefix('/')?;
    parse_conflict_stamp(stamp)?;
    Some(files.dir().join(CONFLICTS).join(stamp))
}

/// The saves a conflict copy's folder holds, as paths under the game's folder with their sizes:
/// not the sync's notes, nor a write cut off. A folder or entry that cannot be read is an error:
/// a copy is never taken for less than it holds.
fn copied_files(folder: &Path) -> io::Result<Vec<(PathBuf, u64)>> {
    let mut out = Vec::new();
    let mut folders = vec![PathBuf::new()];
    while let Some(dir) = folders.pop() {
        for entry in std::fs::read_dir(folder.join(&dir))? {
            let entry = entry?;
            let name = entry.file_name();
            let rel = dir.join(&name);
            let meta = entry.metadata()?;
            if meta.is_dir() {
                folders.push(rel);
            } else if name
                .to_str()
                .is_some_and(|n| !n.ends_with(ON_DRIVE_NOTE) && !n.ends_with(".emudome-tmp"))
            {
                out.push((rel, meta.len()));
            }
        }
    }
    out.sort();
    Ok(out)
}

/// What of a conflict copy is put back: [`copied_files`], less a slot's thumbnail or record
/// whose state the copy does not hold (alone it is nothing to restore).
fn restorable(folder: &Path) -> io::Result<Vec<(PathBuf, u64)>> {
    let all = copied_files(folder)?;
    let states: BTreeSet<u8> = all
        .iter()
        .filter_map(|(rel, _)| slot_file(rel))
        .filter_map(|(slot, ext)| (ext == "state").then_some(slot))
        .collect();
    Ok(all
        .into_iter()
        .filter(|(rel, _)| {
            slot_file(rel).is_none_or(|(slot, ext)| ext == "state" || states.contains(&slot))
        })
        .collect())
}

/// The saves Drive conflicts kept aside, unordered: one entry per copy, whatever it holds (the
/// in-game save, quick saves, a core's own files).
fn conflict_copies(files: &GameFiles) -> Vec<Backup> {
    file_names(&files.dir().join(CONFLICTS))
        .into_iter()
        .filter_map(|stamp| {
            let (at_ms, device) = parse_conflict_stamp(&stamp)?;
            // A copy that cannot be read is not offered.
            let held = restorable(&files.dir().join(CONFLICTS).join(&stamp)).unwrap_or_default();
            let in_game = Path::new(IN_GAME_SAVE);
            let slots: BTreeSet<u8> = held
                .iter()
                .filter_map(|(rel, _)| slot_file(rel).map(|(slot, _)| slot))
                .collect();
            (!held.is_empty()).then(|| Backup {
                name: format!("{CONFLICTS}/{stamp}"),
                at_ms,
                reason: BackupReason::Conflict,
                size: held.iter().map(|(_, size)| size).sum(),
                device,
                in_game: held.iter().any(|(rel, _)| rel == in_game),
                slots: slots.into_iter().collect(),
                other_files: held
                    .iter()
                    .any(|(rel, _)| rel != in_game && slot_file(rel).is_none()),
            })
        })
        .collect()
}

/// Every version of the saves the user can restore: the backups of the in-game save and the
/// conflicts' copies, newest first.
pub fn listed_backups(save_dir: &Path, game: &GameKey) -> Vec<Backup> {
    let mut list = backups(save_dir, game);
    list.extend(conflict_copies(&GameFiles::new(save_dir, game)));
    newest_first(&mut list);
    list
}

/// What is saved for a game: in-game save, quick saves among the automatic ones and `1..=slots`,
/// backups, saves set aside.
pub fn game_saves(save_dir: &Path, game: &GameKey, slots: u8) -> GameSaves {
    let files = GameFiles::new(save_dir, game);
    let seen = core_versions(save_dir);
    let quick_slot = crate::quick_slot::restore(&files);
    let quick = AUTO_SLOTS
        .into_iter()
        .chain(1..=slots)
        .filter_map(|slot| {
            let file = stamp(&files.slot(slot))?;
            let thumb = Some(files.thumb(slot)).filter(|t| t.is_file());
            let outdated = is_outdated(slot_meta(&files, slot).as_ref(), &seen);
            Some(QuickSave {
                slot,
                kind: SlotKind::of(slot, quick_slot),
                saved_at_ms: saved_at(&files, slot),
                file,
                thumb,
                outdated,
            })
        })
        .collect();
    let mut broken: Vec<(u64, String)> = file_names(files.dir())
        .into_iter()
        .filter_map(|name| Some((parse_broken(&name)?, name)))
        .collect();
    broken.sort_by_key(|b| std::cmp::Reverse(b.0));
    GameSaves {
        in_game: stamp(&files.sram),
        quick,
        backups: listed_backups(save_dir, game),
        broken: broken.into_iter().map(|(_, n)| n).collect(),
    }
}

/// What a quick save slot held before a save replaced it, so «Salvato nello slot N · Annulla»
/// can put it back: its state, thumbnail and record, `None` where the file did not exist.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SlotContent {
    pub state: Option<Vec<u8>>,
    pub thumb: Option<Vec<u8>>,
    pub meta: Option<Vec<u8>>,
}

/// A file's bytes, `None` when it does not exist.
fn read_if_any(path: &Path) -> io::Result<Option<Vec<u8>>> {
    match std::fs::read(path) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

/// Writes `bytes` to `path`, or removes the file when there are none.
fn put_back(path: &Path, bytes: Option<&[u8]>) -> io::Result<()> {
    match bytes {
        Some(b) => write_atomic(path, b),
        None => match std::fs::remove_file(path) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e),
        },
    }
}

impl SlotContent {
    /// What slot `slot` holds now.
    pub fn read(files: &GameFiles, slot: u8) -> io::Result<Self> {
        Ok(Self {
            state: read_if_any(&files.slot(slot))?,
            thumb: read_if_any(&files.thumb(slot))?,
            meta: read_if_any(&files.meta(slot))?,
        })
    }

    /// Puts this content back into slot `slot`: a file that did not exist is removed.
    pub fn restore(&self, files: &GameFiles, slot: u8) -> io::Result<()> {
        put_back(&files.slot(slot), self.state.as_deref())?;
        put_back(&files.thumb(slot), self.thumb.as_deref())?;
        put_back(&files.meta(slot), self.meta.as_deref())
    }
}

/// Copies the in-game save into the backups (when there is one and it differs from the newest
/// backup), then keeps only the `keep` newest. `None` when nothing was copied; `keep` = 0
/// (`saves.backups` «0 = none») copies nothing and removes the old ones.
pub fn backup(
    save_dir: &Path,
    game: &GameKey,
    reason: BackupReason,
    now_ms: u64,
    keep: usize,
) -> io::Result<Option<Backup>> {
    if keep == 0 {
        rotate(save_dir, game, 0);
        return Ok(None);
    }
    let files = GameFiles::new(save_dir, game);
    let data = match std::fs::read(&files.sram) {
        Ok(d) => d,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e),
    };
    let dir = backups_dir(&files);
    let existing = backups(save_dir, game);
    // The same bytes as the newest backup: opening a game ten times without playing does not
    // push the older, different backups out.
    let same = existing
        .first()
        .and_then(|b| std::fs::read(dir.join(&b.name)).ok())
        .is_some_and(|newest| newest == data);
    let made = if same {
        None
    } else {
        std::fs::create_dir_all(&dir)?;
        // Never overwrite: two backups in the same millisecond get the next one.
        let mut at_ms = now_ms;
        while existing.iter().any(|b| b.at_ms == at_ms) {
            at_ms += 1;
        }
        let name = format!("{at_ms}.{}.sav", reason.tag());
        write_atomic(&dir.join(&name), &data)?;
        Some(Backup {
            name,
            at_ms,
            reason,
            size: data.len() as u64,
            device: None,
            in_game: true,
            slots: Vec::new(),
            other_files: false,
        })
    };
    rotate(save_dir, game, keep);
    Ok(made)
}

/// Removes the backups past the `keep` newest (`saves.backups`; 0 removes them all).
pub fn rotate(save_dir: &Path, game: &GameKey, keep: usize) {
    let files = GameFiles::new(save_dir, game);
    let dir = backups_dir(&files);
    for old in backups(save_dir, game).iter().skip(keep) {
        if let Err(e) = std::fs::remove_file(dir.join(&old.name)) {
            log::warn!("old backup {} not removed: {e}", old.name);
        }
    }
}

/// Keeps the game's files `rels` as they are now as one more conflict copy, of no named device,
/// which no rotation removes; nothing when none exists or a copy already holds them all.
fn keep_as_copy(files: &GameFiles, now_ms: u64, rels: &[PathBuf]) -> io::Result<()> {
    let mut current = Vec::new();
    for rel in rels {
        match std::fs::read(files.dir().join(rel)) {
            Ok(data) => current.push((rel, data)),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(e),
        }
    }
    let held = current.is_empty()
        || conflict_copies(files).iter().any(|b| {
            conflict_folder(files, &b.name).is_some_and(|folder| {
                current.iter().all(|(rel, data)| {
                    std::fs::read(folder.join(rel)).is_ok_and(|kept| &kept == data)
                })
            })
        });
    if held {
        return Ok(());
    }
    // Never overwrite: two copies in the same millisecond get the next one.
    let folder = |at_ms| files.dir().join(CONFLICTS).join(conflict_stamp(at_ms, ""));
    let mut at_ms = now_ms;
    while folder(at_ms).exists() {
        at_ms += 1;
    }
    for (rel, data) in current {
        write_in(&folder(at_ms), rel, &data)?;
    }
    Ok(())
}

/// Writes `data` as `rel` under `dir`, making its folders.
fn write_in(dir: &Path, rel: &Path, data: &[u8]) -> io::Result<()> {
    let path = dir.join(rel);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    write_atomic(&path, data)
}

/// Puts a backup, or a conflict's copy, back. A backup, and a copy of the in-game save alone,
/// replace the in-game save, which becomes a backup first. A copy that holds quick saves or a
/// core's own files puts each of its files back, a quick save with the copy's thumbnail and
/// record or none, the ones they replace kept together as another copy. A conflict's copy stays where it is; with `saves.backups` = 0 what it replaces is kept
/// as a copy too, since the next launch removes every backup.
pub fn restore(
    save_dir: &Path,
    game: &GameKey,
    name: &str,
    now_ms: u64,
    keep: usize,
) -> io::Result<()> {
    let files = GameFiles::new(save_dir, game);
    let not_one = || {
        io::Error::new(
            std::io::ErrorKind::NotFound,
            format!("{name} is not a backup of this game"),
        )
    };
    // Read whole before anything is written: what cannot be read changes nothing, and the
    // rotation may remove the backup the data came from.
    let (copy, from_conflict) = if parse_backup(name).is_some() {
        let data = std::fs::read(backups_dir(&files).join(name))?;
        (vec![(PathBuf::from(IN_GAME_SAVE), data)], false)
    } else {
        let folder = conflict_folder(&files, name).ok_or_else(not_one)?;
        let copy = restorable(&folder)?
            .into_iter()
            .map(|(rel, _)| std::fs::read(folder.join(&rel)).map(|data| (rel, data)))
            .collect::<io::Result<Vec<_>>>()?;
        (copy, true)
    };
    if copy.is_empty() {
        return Err(not_one());
    }
    let mut rels: Vec<PathBuf> = copy.iter().map(|(rel, _)| rel.clone()).collect();
    let in_game_alone = rels.iter().all(|rel| rel == Path::new(IN_GAME_SAVE));
    // A restored quick save brings its own thumbnail and record: the ones of the state it
    // replaces, when the copy has none, go with that state.
    let stale: Vec<PathBuf> = rels
        .iter()
        .filter(|rel| slot_file(rel).is_some_and(|(_, ext)| ext == "state"))
        .flat_map(|rel| [rel.with_extension("json"), rel.with_extension("png")])
        .filter(|side| !rels.contains(side))
        .collect();
    rels.extend(stale.iter().cloned());
    if from_conflict && (keep == 0 || !in_game_alone) {
        keep_as_copy(&files, now_ms, &rels)?;
    } else {
        backup(save_dir, game, BackupReason::Restore, now_ms, keep + 1)?;
    }
    for (rel, data) in &copy {
        write_in(files.dir(), rel, data)?;
    }
    for side in &stale {
        match std::fs::remove_file(files.dir().join(side)) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(e),
            Ok(()) | Err(_) => {}
        }
    }
    rotate(save_dir, game, keep);
    Ok(())
}

/// Replaces the in-game save with imported data; the current one becomes a backup first.
pub fn import(
    save_dir: &Path,
    game: &GameKey,
    data: &[u8],
    now_ms: u64,
    keep: usize,
) -> io::Result<()> {
    let files = GameFiles::new(save_dir, game);
    std::fs::create_dir_all(files.dir())?;
    backup(save_dir, game, BackupReason::Import, now_ms, keep)?;
    write_atomic(&files.sram, data)
}

/// Deletes a quick save, its thumbnail and its record.
pub fn delete_quick(save_dir: &Path, game: &GameKey, slot: u8) -> io::Result<()> {
    let files = GameFiles::new(save_dir, game);
    std::fs::remove_file(files.slot(slot))?;
    for (what, path) in [
        ("thumbnail", files.thumb(slot)),
        ("record", files.meta(slot)),
    ] {
        match std::fs::remove_file(path) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
                log::warn!("{what} of slot {slot} not removed: {e}")
            }
            Ok(()) | Err(_) => {}
        }
    }
    Ok(())
}

// ---- E04: an in-game save that cannot be used ----

/// Largest in-game save accepted (the biggest NDS flash is 8 MiB; 3DS saves are folders).
const MAX_SAVE_BYTES: u64 = 16 * 1024 * 1024;

/// The state of the in-game save before a game opens.
#[derive(Debug, PartialEq, Eq)]
pub enum SaveHealth {
    Missing,
    Fine,
    /// Not a file, empty, or far too large to be a save: the core would start from garbage.
    Broken(String),
    /// There, but it cannot be looked at (permission, held by another program, a disk error):
    /// nothing says its content is wrong, so it stays as it is.
    Unreadable {
        cause: IoCause,
        detail: String,
    },
}

/// Checks the in-game save. The core reads it without telling whether it fits, so this only
/// sees what is certainly wrong: something that is not a file, an empty one (an interrupted
/// write), one larger than any cartridge save. A wrong but plausible size is not caught.
pub fn check_in_game(save_dir: &Path, game: &GameKey) -> SaveHealth {
    let files = GameFiles::new(save_dir, game);
    let unreadable = |e: io::Error| SaveHealth::Unreadable {
        cause: IoCause::of(&e),
        detail: e.to_string(),
    };
    let meta = match std::fs::metadata(&files.sram) {
        Ok(m) => m,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return SaveHealth::Missing,
        Err(e) => return unreadable(e),
    };
    if !meta.is_file() {
        return SaveHealth::Broken("not a file".into());
    }
    if meta.len() == 0 {
        return SaveHealth::Broken("empty file".into());
    }
    if meta.len() > MAX_SAVE_BYTES {
        return SaveHealth::Broken(format!("{} bytes", meta.len()));
    }
    // Readable at all (a file locked or with bad sectors fails here).
    match std::fs::File::open(&files.sram) {
        Ok(_) => SaveHealth::Fine,
        Err(e) => unreadable(e),
    }
}

/// Moves the in-game save aside as `broken-<ms>.sav`, in the game's folder; returns that file
/// name.
pub fn set_aside(save_dir: &Path, game: &GameKey, now_ms: u64) -> io::Result<String> {
    let files = GameFiles::new(save_dir, game);
    let name = format!("broken-{now_ms}.sav");
    std::fs::rename(&files.sram, files.dir().join(&name))?;
    Ok(name)
}

// ---- Import (V05) ----

/// Where an imported file comes from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum ImportFormat {
    /// A plain `.sav` (mGBA, VBA, no$gba raw, melonDS, a flash cart).
    Raw,
    /// DeSmuME `.dsv`: the save followed by a 122-byte footer.
    Desmume,
    /// Action Replay DS `.duc`, version 1 (`ARDS000000000001`, 500-byte header).
    ActionReplay,
}

/// Why a file cannot be imported. Technical, for `detail` parameters.
#[derive(Debug, PartialEq, Eq)]
pub enum ImportError {
    Empty,
    TooLarge(u64),
    /// The extension says DeSmuME but the footer is not there.
    NotDesmume,
    /// The extension says Action Replay but the header is not the known one.
    UnknownActionReplay,
    /// The extension is not a save format EmuDome reads.
    UnknownExtension(String),
}

impl std::fmt::Display for ImportError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Empty => write!(f, "empty file"),
            Self::TooLarge(n) => write!(f, "{n} bytes, larger than any save"),
            Self::NotDesmume => write!(f, "no DeSmuME footer"),
            Self::UnknownActionReplay => {
                write!(
                    f,
                    "not an Action Replay DS file of version 1 (ARDS000000000001)"
                )
            }
            Self::UnknownExtension(ext) => write!(f, "unknown extension .{ext}"),
        }
    }
}

/// DeSmuME's footer (desmume/src/mc.cpp, `BackupDevice::ensure` and `readFooter`): this text
/// (82 bytes), six little-endian u32 (data size, padded size, type, address size, memory size,
/// version 0), then the 16-byte cookie.
const DSV_TEXT: &[u8] =
    b"|<--Snip above here to create a raw sav by excluding this DeSmuME savedata footer:";
const DSV_COOKIE: &[u8] = b"|-DESMUME SAVE-|";
const DSV_FOOTER: usize = 82 + 24 + 16;

/// Action Replay DS `.duc` version 1 (DeSmuME's `import_duc`): this id, the save at byte 500.
/// Version 2 files (an id at 0xA1) are not taken: their size field is not documented clearly.
const DUC_ID: &[u8] = b"ARDS000000000001";
const DUC_HEADER: usize = 500;

/// Largest file an import reads whole: a save plus the longest wrapper (`.duc`'s header).
pub const MAX_IMPORT_BYTES: u64 = MAX_SAVE_BYTES + DUC_HEADER as u64;

/// The raw save inside an imported file, chosen by its extension.
pub fn parse_import(bytes: &[u8], file_name: &str) -> Result<(ImportFormat, Vec<u8>), ImportError> {
    let ext = Path::new(file_name)
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    if bytes.is_empty() {
        return Err(ImportError::Empty);
    }
    if bytes.len() as u64 > MAX_IMPORT_BYTES {
        return Err(ImportError::TooLarge(bytes.len() as u64));
    }
    let (format, data) = match ext.as_str() {
        "sav" | "srm" => {
            // A `.sav` renamed from a `.dsv` still carries the footer: strip it too.
            match strip_dsv(bytes) {
                Some(d) => (ImportFormat::Desmume, d),
                None => (ImportFormat::Raw, bytes),
            }
        }
        "dsv" => (
            ImportFormat::Desmume,
            strip_dsv(bytes).ok_or(ImportError::NotDesmume)?,
        ),
        "duc" => {
            if bytes.len() <= DUC_HEADER || !bytes.starts_with(DUC_ID) {
                return Err(ImportError::UnknownActionReplay);
            }
            (ImportFormat::ActionReplay, &bytes[DUC_HEADER..])
        }
        other => return Err(ImportError::UnknownExtension(other.to_owned())),
    };
    if data.is_empty() {
        return Err(ImportError::Empty);
    }
    Ok((format, data.to_vec()))
}

fn strip_dsv(bytes: &[u8]) -> Option<&[u8]> {
    let data_len = bytes.len().checked_sub(DSV_FOOTER)?;
    let footer = &bytes[data_len..];
    (footer.starts_with(DSV_TEXT) && footer.ends_with(DSV_COOKIE)).then_some(&bytes[..data_len])
}

// ---- Import from a folder (first run S06: DeSmuME, another folder or emulator) ----

/// Which files a folder import reads.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum FolderImport {
    /// DeSmuME's `.dsv` files only.
    Desmume,
    /// Any save EmuDome imports: `.sav`, `.srm`, `.dsv`, `.duc`.
    Any,
}

impl FolderImport {
    fn takes(self, ext: &str) -> bool {
        match self {
            Self::Desmume => ext == "dsv",
            Self::Any => matches!(ext, "sav" | "srm" | "dsv" | "duc"),
        }
    }
}

/// A file of a folder as the import sees it: where it is (a path on the desktop, a document URI
/// on Android), its name (the file name, or a document's display name) and its last change.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Listed {
    pub at: String,
    pub name: String,
    pub modified: Option<SystemTime>,
}

/// A save file found in a folder that [`parse_import`] accepts.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FoundSave {
    pub at: String,
    pub name: String,
    pub modified: Option<SystemTime>,
}

/// A found save and the game it belongs to (by the game's key, given by the caller).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SaveMatch<G> {
    pub file: FoundSave,
    pub game: G,
}

/// The lowercase stem and extension of a file name (`Gioco.NDS` → `gioco`, `nds`).
fn split_name(name: &str) -> (String, String) {
    let path = Path::new(name);
    let lower = |part: Option<&std::ffi::OsStr>| {
        part.map(|p| p.to_string_lossy().to_lowercase())
            .unwrap_or_default()
    };
    (lower(path.file_stem()), lower(path.extension()))
}

/// The files directly inside the folder `dir` (not in its subfolders), as [`Listed`] with their
/// paths as `at`. `Err` when the folder cannot be read.
pub fn list_dir(dir: &Path) -> io::Result<Vec<Listed>> {
    let entries = std::fs::read_dir(dir)?;
    Ok(entries
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let meta = entry.metadata().ok()?;
            if !meta.is_file() {
                return None;
            }
            Some(Listed {
                at: entry.path().to_string_lossy().into_owned(),
                name: entry.file_name().to_string_lossy().into_owned(),
                modified: meta.modified().ok(),
            })
        })
        .collect())
}

/// The saves among `files` that `what` reads and that [`parse_import`] accepts, sorted by name.
/// `read` gives a file's bytes (`None` when it cannot be read: left out, and logged by the
/// caller's reader). Only the extension decides what is read at all.
pub fn find_saves(
    files: Vec<Listed>,
    what: FolderImport,
    read: impl Fn(&str) -> Option<Vec<u8>>,
) -> Vec<FoundSave> {
    let mut found: Vec<FoundSave> = files
        .into_iter()
        .filter(|f| what.takes(&split_name(&f.name).1))
        .filter(|f| read(&f.at).is_some_and(|bytes| parse_import(&bytes, &f.name).is_ok()))
        .map(|f| FoundSave {
            at: f.at,
            name: f.name,
            modified: f.modified,
        })
        .collect();
    found.sort_by(|a, b| a.name.cmp(&b.name));
    found
}

/// Pairs found saves with games by file name, as emulators name them (`Gioco.nds` ↔
/// `Gioco.dsv`), ignoring case. `games` are the games' file names with their keys. `.dsv` and
/// `.duc` are Nintendo DS formats: only `.nds` games take them. A game gets one save: the newest
/// one when several match. Matches in the order of `games`.
pub fn match_saves<G: Clone>(found: &[FoundSave], games: &[(String, G)]) -> Vec<SaveMatch<G>> {
    games
        .iter()
        .filter_map(|(game_name, game)| {
            let (stem, ext) = split_name(game_name);
            let nds = ext == "nds";
            found
                .iter()
                .filter(|f| split_name(&f.name).0 == stem)
                .filter(|f| nds || !matches!(split_name(&f.name).1.as_str(), "dsv" | "duc"))
                .fold(None::<&FoundSave>, |best, f| match best {
                    Some(b) if b.modified >= f.modified => Some(b),
                    Some(_) | None => Some(f),
                })
                .map(|f| SaveMatch {
                    file: f.clone(),
                    game: game.clone(),
                })
        })
        .collect()
}

/// Why a save file could not be imported: not a save EmuDome can import, or the save folder
/// could not be written.
#[derive(Debug)]
pub enum ImportFailure {
    /// The bytes are not a save (empty, too large, not the format of their extension).
    Invalid(ImportError),
    /// The save folder could not be written.
    Write(io::Error),
}

/// Reads the document `uri` whole, at most what an import takes ([`MAX_IMPORT_BYTES`] and one
/// more byte, so [`parse_import`] refuses a larger one).
pub fn read_import_document(
    docs: &dyn crate::library::Documents,
    uri: &str,
) -> Result<Vec<u8>, crate::library::DocumentError> {
    use std::io::Read;
    let doc = docs.open(uri)?;
    let mut bytes = Vec::new();
    let mut file = doc.file;
    (&mut file)
        .take(MAX_IMPORT_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| crate::library::DocumentError {
            kind: e.kind(),
            detail: format!("{uri}: {e}"),
        })?;
    Ok(bytes)
}

/// Imports the save file `name` with `bytes` as the in-game save of `game`: parsed by its
/// extension, the current save becomes a backup first ([`import`]).
pub fn import_file(
    save_dir: &Path,
    game: &GameKey,
    name: &str,
    bytes: &[u8],
    now_ms: u64,
    keep: usize,
) -> Result<(), ImportFailure> {
    let (_, data) = parse_import(bytes, name).map_err(ImportFailure::Invalid)?;
    import(save_dir, game, &data, now_ms, keep).map_err(ImportFailure::Write)
}

// ---- Auto quick save (`saves.autoq`) ----

/// How often the auto quick save is written, from a `saves.autoq` option: `None` = never.
/// Every option of the catalogue is listed (`every_autosave_option_has_an_interval`); an unknown
/// one (a newer version's synced file) counts as the catalogue's default.
pub fn autosave_every(option: &str) -> Option<std::time::Duration> {
    use std::time::Duration;
    match option {
        "1min" => Some(Duration::from_secs(60)),
        "5min" => Some(Duration::from_secs(5 * 60)),
        "never" => None,
        other => {
            let default = Reader::new(|_| None).text(SAVES_AUTOSAVE);
            log::warn!("saves.autoq: unknown option {other:?}, taken as {default:?}");
            if other == default {
                None
            } else {
                autosave_every(&default)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{
        backup, backups, check_in_game, conflict_stamp, core_versions, delete_quick,
        exit_auto_slot, find_saves, game_saves, import, import_file, is_outdated, list_dir,
        listed_backups, match_saves, newest_slot, next_auto_slot, note_core_version, parse_backup,
        parse_conflict_stamp, parse_import, read_import_document, restore, saved_at, set_aside,
        slot_meta, with_core_version, write_slot_meta, BackupReason, CoreVersions, FolderImport,
        FoundSave, ImportError, ImportFailure, ImportFormat, SaveHealth, SlotContent, SlotKind,
        SlotMeta, DSV_COOKIE, DSV_FOOTER, DSV_TEXT, DUC_HEADER, DUC_ID,
    };
    use crate::core::GameFiles;
    use crate::settings::test_dir::TestDir;
    use crate::GameKey;

    /// The game the tests save for, and another one.
    fn lanterna() -> GameKey {
        GameKey::parse("gba:1a").unwrap()
    }

    fn write(dir: &TestDir, rel: &str, bytes: &[u8]) {
        let path = dir.path(rel);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, bytes).unwrap();
    }

    /// A quick save of `slot` with the time its record says (`None`: a record from before times).
    fn quick(files: &GameFiles, slot: u8, at_ms: Option<u64>) {
        std::fs::create_dir_all(files.dir()).unwrap();
        std::fs::write(files.slot(slot), [0; 8]).unwrap();
        let meta = SlotMeta {
            saved_at_ms: at_ms,
            ..meta("mGBA", "0.10")
        };
        std::fs::write(files.meta(slot), serde_json::to_vec(&meta).unwrap()).unwrap();
    }

    #[test]
    fn rotation_fills_missing_members_first() {
        let dir = TestDir::new("saves-rot-fill");
        let files = GameFiles::new(&dir.path("saves"), &lanterna());
        assert_eq!(next_auto_slot(&files, 3), 0);
        quick(&files, 0, Some(10));
        assert_eq!(next_auto_slot(&files, 3), 102);
        quick(&files, 102, Some(20));
        assert_eq!(next_auto_slot(&files, 3), 103);
        assert_eq!(files.slot(103), files.dir().join("auto-3.state"));
    }

    #[test]
    fn rotation_overwrites_the_oldest() {
        let dir = TestDir::new("saves-rot-oldest");
        let files = GameFiles::new(&dir.path("saves"), &lanterna());
        quick(&files, 0, Some(10));
        quick(&files, 102, Some(30));
        quick(&files, 103, Some(20));
        assert_eq!(next_auto_slot(&files, 3), 0);
        quick(&files, 0, Some(40));
        assert_eq!(next_auto_slot(&files, 3), 103);
    }

    #[test]
    fn a_close_soon_after_an_automatic_save_writes_over_it() {
        // With `saves.autoexit` on, Android going to the background three times in a minute
        // must not take every member of the rotation: the backup minutes back stays.
        let dir = TestDir::new("saves-exit-auto");
        let files = GameFiles::new(&dir.path("saves"), &lanterna());
        let now = std::time::UNIX_EPOCH + std::time::Duration::from_secs(10_000);
        let every = Some(std::time::Duration::from_secs(300));
        // Empty rotation: the first member.
        assert_eq!(exit_auto_slot(&files, 3, every, now), 0);
        quick(&files, 0, Some(9_000_000));
        quick(&files, 102, Some(9_940_000));
        // The newest is a minute old: written over.
        assert_eq!(exit_auto_slot(&files, 3, every, now), 102);
        // Ten minutes old: the next member, as a periodic save would.
        let later = now + std::time::Duration::from_secs(540);
        assert_eq!(exit_auto_slot(&files, 3, every, later), 103);
        // No periodic saves (`saves.autoq` never): each close takes the next member.
        assert_eq!(exit_auto_slot(&files, 3, None, now), 103);
    }

    #[test]
    fn lowering_keep_leaves_the_extra_files() {
        let dir = TestDir::new("saves-rot-lower");
        let files = GameFiles::new(&dir.path("saves"), &lanterna());
        quick(&files, 0, Some(30));
        quick(&files, 102, Some(40));
        quick(&files, 103, Some(10));
        // Member 3 is the oldest, but only members 1 and 2 rotate now.
        assert_eq!(next_auto_slot(&files, 2), 0);
        let listed: Vec<u8> = game_saves(&dir.path("saves"), &lanterna(), 3)
            .quick
            .iter()
            .map(|q| q.slot)
            .collect();
        assert_eq!(listed, vec![0, 102, 103]);
    }

    #[test]
    fn newest_uses_the_recorded_time_not_the_mtime() {
        let dir = TestDir::new("saves-newest");
        let files = GameFiles::new(&dir.path("saves"), &lanterna());
        assert_eq!(newest_slot(&files), None);
        quick(&files, 0, Some(200));
        // Written after the auto save (a pull from Drive), saved before it.
        quick(&files, 1, Some(100));
        assert_eq!(newest_slot(&files), Some(0));
        assert_eq!(saved_at(&files, 1), Some(100));
        quick(&files, 104, Some(300));
        assert_eq!(newest_slot(&files), Some(104));
    }

    #[test]
    fn a_record_without_a_time_falls_back_to_the_mtime() {
        let dir = TestDir::new("saves-newest-old");
        let files = GameFiles::new(&dir.path("saves"), &lanterna());
        quick(&files, 2, None);
        let mtime = std::fs::metadata(files.slot(2))
            .unwrap()
            .modified()
            .unwrap();
        let ms = u64::try_from(
            mtime
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_millis(),
        )
        .unwrap();
        assert_eq!(saved_at(&files, 2), Some(ms));
        assert_eq!(newest_slot(&files), Some(2));
        // No state: no time, whatever the record says.
        std::fs::remove_file(files.slot(2)).unwrap();
        assert_eq!(saved_at(&files, 2), None);
    }

    #[test]
    fn the_footer_is_122_bytes() {
        assert_eq!(DSV_TEXT.len(), 82);
        assert_eq!(DSV_FOOTER, 122);
    }

    #[test]
    fn backup_names_are_read_back() {
        assert_eq!(
            parse_backup("1700000000000.launch.sav"),
            Some((1_700_000_000_000, BackupReason::Launch))
        );
        assert_eq!(parse_backup("2.x.123.launch.sav"), None);
        assert_eq!(parse_backup("123.other.sav"), None);
        assert_eq!(parse_backup("Lanterna.123.import.sav"), None);
    }

    #[test]
    fn lists_what_a_game_has() {
        let dir = TestDir::new("saves-list");
        let save_dir = dir.path("saves");
        write(&dir, "saves/gba/1a/game.sav", &[1; 32]);
        write(&dir, "saves/gba/1a/auto.state", &[0; 100]);
        write(&dir, "saves/gba/1a/slot2.state", &[0; 100]);
        write(&dir, "saves/gba/1a/slot2.png", &[0; 10]);
        write(&dir, "saves/gba/1a/slot9.state", &[0; 100]);
        write(&dir, "saves/gba/2b/game.sav", &[1; 32]);
        let saves = game_saves(&save_dir, &lanterna(), 5);
        assert_eq!(saves.in_game.as_ref().map(|f| f.size), Some(32));
        // Slot 9 is past `saves.slots`.
        let slots: Vec<u8> = saves.quick.iter().map(|q| q.slot).collect();
        assert_eq!(slots, vec![0, 2]);
        assert!(saves.quick[1].thumb.is_some() && saves.quick[0].thumb.is_none());
        assert_eq!(saves.bytes(), 32 + 200 + 10);
        assert!(saves.last_change().is_some());
        assert!(game_saves(&save_dir, &GameKey::parse("gba:ee").unwrap(), 5).is_empty());
    }

    #[test]
    fn each_save_says_whether_it_is_automatic_the_quick_slot_or_another() {
        let dir = TestDir::new("saves-kinds");
        let save_dir = dir.path("saves");
        let files = GameFiles::new(&save_dir, &lanterna());
        quick(&files, 0, Some(10));
        quick(&files, 1, Some(20));
        quick(&files, 2, Some(30));
        quick(&files, 103, Some(40));
        let kinds = || -> Vec<(u8, SlotKind)> {
            game_saves(&save_dir, &lanterna(), 5)
                .quick
                .iter()
                .map(|q| (q.slot, q.kind))
                .collect()
        };
        use SlotKind::{Auto, Numbered, Quick};
        // No `quick-slot.json`: the first slot is the quick one, as when the game opens.
        assert_eq!(
            kinds(),
            vec![(0, Auto), (103, Auto), (1, Quick), (2, Numbered)]
        );
        crate::quick_slot::write(&files, 2).unwrap();
        assert_eq!(
            kinds(),
            vec![(0, Auto), (103, Auto), (1, Numbered), (2, Quick)]
        );
        assert_eq!(newest_slot(&files).map(|s| SlotKind::of(s, 2)), Some(Auto));
    }

    #[test]
    fn two_games_never_share_a_file() {
        // `Tetris.gb` and `Tetris.gba`: same file name, two contents, two keys.
        let dir = TestDir::new("saves-two-games");
        let save_dir = dir.path("saves");
        let gb = GameKey::parse("gb:7e").unwrap();
        let gba = GameKey::parse("gba:7e").unwrap();
        assert_ne!(
            GameFiles::new(&save_dir, &gb).sram,
            GameFiles::new(&save_dir, &gba).sram
        );
        import(&save_dir, &gb, b"gb save", 1, 5).unwrap();
        assert!(game_saves(&save_dir, &gba, 5).is_empty());
        assert_eq!(
            game_saves(&save_dir, &gb, 5).in_game.map(|f| f.size),
            Some(7)
        );
    }

    #[test]
    fn backups_skip_duplicates_and_rotate() {
        let dir = TestDir::new("saves-backup");
        let save_dir = dir.path("saves");
        let game = &lanterna();
        assert_eq!(
            backup(&save_dir, game, BackupReason::Launch, 1, 3).unwrap(),
            None
        );
        write(&dir, "saves/gba/1a/game.sav", b"v1");
        assert!(backup(&save_dir, game, BackupReason::Launch, 10, 3)
            .unwrap()
            .is_some());
        // Same bytes: no new backup.
        assert!(backup(&save_dir, game, BackupReason::Launch, 20, 3)
            .unwrap()
            .is_none());
        for (i, v) in [b"v2", b"v3", b"v4"].iter().enumerate() {
            write(&dir, "saves/gba/1a/game.sav", *v);
            backup(&save_dir, game, BackupReason::Launch, 30 + i as u64, 3).unwrap();
        }
        let list = backups(&save_dir, game);
        let times: Vec<u64> = list.iter().map(|b| b.at_ms).collect();
        assert_eq!(times, vec![32, 31, 30]);
        // `saves.backups` = 0: no new backup, and the old ones go.
        write(&dir, "saves/gba/1a/game.sav", b"v5");
        assert!(backup(&save_dir, game, BackupReason::Launch, 40, 0)
            .unwrap()
            .is_none());
        assert!(backups(&save_dir, game).is_empty());
    }

    #[test]
    fn restoring_keeps_the_replaced_save() {
        let dir = TestDir::new("saves-restore");
        let save_dir = dir.path("saves");
        let game = &lanterna();
        write(&dir, "saves/gba/1a/game.sav", b"old");
        let old = backup(&save_dir, game, BackupReason::Launch, 10, 5)
            .unwrap()
            .unwrap();
        write(&dir, "saves/gba/1a/game.sav", b"new");
        restore(&save_dir, game, &old.name, 20, 5).unwrap();
        assert_eq!(
            std::fs::read(dir.path("saves/gba/1a/game.sav")).unwrap(),
            b"old"
        );
        let list = backups(&save_dir, game);
        assert_eq!(list[0].reason, BackupReason::Restore);
        assert_eq!(
            std::fs::read(dir.path(&format!("saves/gba/1a/backups/{}", list[0].name))).unwrap(),
            b"new"
        );
        assert!(restore(&save_dir, game, "nope.sav", 30, 5).is_err());
        // keep = 1: the restored backup is the one that remains, not the one just restored from.
        restore(&save_dir, game, &old.name, 40, 1).unwrap();
        assert_eq!(backups(&save_dir, game).len(), 1);
    }

    #[test]
    fn a_conflict_stamp_says_when_and_whose() {
        let stamp = conflict_stamp(7, "Telefono di Zoë");
        assert_eq!(stamp, "7-Telefono_di_Zoë");
        assert_eq!(
            parse_conflict_stamp(&stamp),
            Some((7, Some("Telefono di Zoë".to_owned())))
        );
        assert_eq!(parse_conflict_stamp("7-drive"), Some((7, None)));
        assert_eq!(parse_conflict_stamp("7-"), Some((7, None)));
        for not_one in ["pc", "x-pc", "7-../..", "7-pc/x", "7-pc\\x", "-pc"] {
            assert_eq!(parse_conflict_stamp(not_one), None, "{not_one}");
        }
    }

    #[test]
    fn a_conflict_copy_is_listed_with_the_backups_and_restored_as_one() {
        let dir = TestDir::new("saves-conflict");
        let save_dir = dir.path("saves");
        let game = &lanterna();
        write(&dir, "saves/gba/1a/game.sav", b"first");
        backup(&save_dir, game, BackupReason::Launch, 10, 5).unwrap();
        write(&dir, "saves/gba/1a/game.sav", b"mine");
        write(&dir, "saves/gba/1a/conflicts/20-Deck/game.sav", b"theirs");
        // A conflict over a quick save only is listed too; a folder with only a note is not.
        write(&dir, "saves/gba/1a/slot1.state", b"my state");
        write(&dir, "saves/gba/1a/conflicts/30-Deck/slot1.state", b"state");
        write(
            &dir,
            "saves/gba/1a/conflicts/30-Deck/slot1.state.on-drive",
            b"",
        );
        write(
            &dir,
            "saves/gba/1a/conflicts/25-Deck/game.sav.on-drive",
            b"",
        );

        let list = game_saves(&save_dir, game, 5).backups;
        assert_eq!(list, listed_backups(&save_dir, game));
        let seen: Vec<(&str, u64, BackupReason, Option<&str>)> = list
            .iter()
            .map(|b| (b.name.as_str(), b.at_ms, b.reason, b.device.as_deref()))
            .collect();
        assert_eq!(
            seen,
            vec![
                (
                    "conflicts/30-Deck",
                    30,
                    BackupReason::Conflict,
                    Some("Deck")
                ),
                (
                    "conflicts/20-Deck",
                    20,
                    BackupReason::Conflict,
                    Some("Deck")
                ),
                ("10.launch.sav", 10, BackupReason::Launch, None),
            ]
        );
        // The backups EmuDome rotates and calls «the latest» do not include it.
        assert_eq!(backups(&save_dir, game).len(), 1);
        assert_eq!(list[0].size, 5, "the note is not counted");
        // Each row knows what it would put back.
        let holds: Vec<_> = list
            .iter()
            .map(|b| (b.in_game, b.slots.clone(), b.other_files))
            .collect();
        assert_eq!(
            holds,
            vec![
                (false, vec![1], false),
                (true, vec![], false),
                (true, vec![], false)
            ]
        );

        // The quick save comes back into its slot; the one it replaces is kept as a copy.
        restore(&save_dir, game, "conflicts/30-Deck", 35, 5).unwrap();
        let read = |rel: &str| std::fs::read(dir.path(rel)).unwrap();
        assert_eq!(read("saves/gba/1a/slot1.state"), b"state");
        assert_eq!(read("saves/gba/1a/conflicts/35-/slot1.state"), b"my state");
        assert_eq!(read("saves/gba/1a/game.sav"), b"mine", "left as it was");
        assert!(!dir.path("saves/gba/1a/slot1.state.on-drive").exists());

        restore(&save_dir, game, "conflicts/20-Deck", 40, 5).unwrap();
        assert_eq!(read("saves/gba/1a/game.sav"), b"theirs");
        assert_eq!(read("saves/gba/1a/backups/40.restore.sav"), b"mine");
        assert_eq!(read("saves/gba/1a/conflicts/20-Deck/game.sav"), b"theirs");
        assert!(restore(&save_dir, game, "conflicts/99-Deck", 50, 5).is_err());
        assert!(restore(&save_dir, game, "conflicts/../x", 50, 5).is_err());
    }

    #[test]
    fn a_restored_quick_save_brings_its_own_record_and_thumbnail() {
        let dir = TestDir::new("saves-conflict-slot");
        let save_dir = dir.path("saves");
        let game = &lanterna();
        write(&dir, "saves/gba/1a/slot1.state", b"my state");
        write(&dir, "saves/gba/1a/slot1.json", b"my record");
        write(&dir, "saves/gba/1a/slot1.png", b"my shot");
        write(&dir, "saves/gba/1a/conflicts/30-Deck/slot1.state", b"state");
        write(&dir, "saves/gba/1a/conflicts/30-Deck/slot1.json", b"record");
        // A thumbnail alone is nothing to restore.
        write(&dir, "saves/gba/1a/conflicts/25-Deck/slot2.png", b"shot");
        let list = listed_backups(&save_dir, game);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].slots, vec![1]);

        restore(&save_dir, game, "conflicts/30-Deck", 40, 5).unwrap();
        let read = |rel: &str| std::fs::read(dir.path(rel)).unwrap();
        assert_eq!(read("saves/gba/1a/slot1.state"), b"state");
        assert_eq!(read("saves/gba/1a/slot1.json"), b"record");
        assert!(!dir.path("saves/gba/1a/slot1.png").exists(), "not its own");
        // What was replaced is kept whole.
        assert_eq!(read("saves/gba/1a/conflicts/40-/slot1.state"), b"my state");
        assert_eq!(read("saves/gba/1a/conflicts/40-/slot1.json"), b"my record");
        assert_eq!(read("saves/gba/1a/conflicts/40-/slot1.png"), b"my shot");
    }

    #[test]
    fn with_no_backups_kept_a_conflict_copy_still_deletes_nothing() {
        let dir = TestDir::new("saves-conflict-keep0");
        let save_dir = dir.path("saves");
        let game = &lanterna();
        write(&dir, "saves/gba/1a/game.sav", b"mine");
        write(&dir, "saves/gba/1a/conflicts/20-Deck/game.sav", b"theirs");
        // `saves.backups` = 0: rotating never takes the conflict's copy.
        backup(&save_dir, game, BackupReason::Launch, 30, 0).unwrap();
        assert_eq!(listed_backups(&save_dir, game).len(), 1);

        restore(&save_dir, game, "conflicts/20-Deck", 40, 0).unwrap();
        // The next launch, still with none kept: the replaced save is a copy too, and stays.
        backup(&save_dir, game, BackupReason::Launch, 50, 0).unwrap();
        let read = |rel: &str| std::fs::read(dir.path(rel)).unwrap();
        assert_eq!(read("saves/gba/1a/game.sav"), b"theirs");
        assert_eq!(
            read("saves/gba/1a/conflicts/40-/game.sav"),
            b"mine",
            "the replaced save is kept"
        );
        assert_eq!(read("saves/gba/1a/conflicts/20-Deck/game.sav"), b"theirs");
        let list = listed_backups(&save_dir, game);
        let names: Vec<&str> = list.iter().map(|b| b.name.as_str()).collect();
        assert_eq!(names, ["conflicts/40-", "conflicts/20-Deck"]);

        // Back and forth: each version is kept once.
        restore(&save_dir, game, "conflicts/40-", 60, 0).unwrap();
        assert_eq!(read("saves/gba/1a/game.sav"), b"mine");
        assert_eq!(listed_backups(&save_dir, game).len(), 2);
    }

    #[test]
    fn import_backs_up_first() {
        let dir = TestDir::new("saves-import");
        let save_dir = dir.path("saves");
        let game = &lanterna();
        import(&save_dir, game, b"fresh", 5, 5).unwrap();
        assert!(backups(&save_dir, game).is_empty());
        import(&save_dir, game, b"second", 6, 5).unwrap();
        let list = backups(&save_dir, game);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].reason, BackupReason::Import);
        assert_eq!(
            std::fs::read(dir.path("saves/gba/1a/game.sav")).unwrap(),
            b"second"
        );
    }

    #[test]
    fn a_slot_put_back_after_a_save_is_as_it_was() {
        let dir = TestDir::new("saves-slot-undo");
        let files = GameFiles::new(&dir.path("saves"), &lanterna());
        write(&dir, "saves/gba/1a/slot2.state", b"old state");
        write(&dir, "saves/gba/1a/slot2.png", b"old thumb");
        let before = SlotContent::read(&files, 2).unwrap();
        // A save replaces both files...
        write(&dir, "saves/gba/1a/slot2.state", b"new state");
        write(&dir, "saves/gba/1a/slot2.png", b"new thumb");
        before.restore(&files, 2).unwrap();
        assert_eq!(std::fs::read(files.slot(2)).unwrap(), b"old state");
        assert_eq!(std::fs::read(files.thumb(2)).unwrap(), b"old thumb");
    }

    #[test]
    fn a_slot_that_was_empty_is_emptied_again() {
        let dir = TestDir::new("saves-slot-undo-empty");
        let files = GameFiles::new(&dir.path("saves"), &lanterna());
        let before = SlotContent::read(&files, 3).unwrap();
        assert_eq!(
            before,
            SlotContent {
                state: None,
                thumb: None,
                meta: None
            }
        );
        write(&dir, "saves/gba/1a/slot3.state", b"new state");
        write(&dir, "saves/gba/1a/slot3.png", b"new thumb");
        before.restore(&files, 3).unwrap();
        assert!(!files.slot(3).exists());
        assert!(!files.thumb(3).exists());
        // Putting back an empty slot twice is fine.
        before.restore(&files, 3).unwrap();
    }

    #[test]
    fn quick_saves_are_deleted_with_their_thumbnail() {
        let dir = TestDir::new("saves-delete");
        let save_dir = dir.path("saves");
        write(&dir, "saves/gba/1a/slot1.state", b"s");
        write(&dir, "saves/gba/1a/slot1.png", b"p");
        write(&dir, "saves/gba/1a/slot1.json", b"{}");
        delete_quick(&save_dir, &lanterna(), 1).unwrap();
        assert!(!dir.path("saves/gba/1a/slot1.state").exists());
        assert!(!dir.path("saves/gba/1a/slot1.png").exists());
        assert!(!dir.path("saves/gba/1a/slot1.json").exists());
        assert!(delete_quick(&save_dir, &lanterna(), 1).is_err());
    }

    fn meta(core: &str, version: &str) -> SlotMeta {
        SlotMeta {
            core: core.into(),
            core_version: version.into(),
            app_version: "0.1.0".into(),
            saved_at_ms: None,
            lid_closed: None,
            content_id: None,
        }
    }

    #[test]
    fn a_save_is_outdated_only_when_its_core_was_seen_in_another_version() {
        let seen: CoreVersions = [("mGBA".to_owned(), "0.11.0".to_owned())].into();
        assert!(!is_outdated(Some(&meta("mGBA", "0.11.0")), &seen));
        assert!(is_outdated(Some(&meta("mGBA", "0.10.2")), &seen));
        // No record (made before EmuDome kept them), or a core never seen: no false alarm.
        assert!(!is_outdated(None, &seen));
        assert!(!is_outdated(Some(&meta("melonDS DS", "1.0")), &seen));
        assert!(!is_outdated(
            Some(&meta("mGBA", "0.10.2")),
            &CoreVersions::new()
        ));
    }

    #[test]
    fn a_core_version_is_written_only_when_it_changes() {
        let seen: CoreVersions = [("mGBA".to_owned(), "0.10.2".to_owned())].into();
        assert_eq!(with_core_version(&seen, "mGBA", "0.10.2"), None);
        let next = with_core_version(&seen, "mGBA", "0.11.0");
        assert_eq!(
            next.as_ref()
                .and_then(|n| n.get("mGBA"))
                .map(String::as_str),
            Some("0.11.0")
        );
        let more = with_core_version(&seen, "Azahar", "2125");
        assert_eq!(more.map(|m| m.len()), Some(2));
    }

    #[test]
    fn the_saves_list_marks_the_slots_an_older_core_made() {
        let dir = TestDir::new("saves-outdated");
        let save_dir = dir.path("saves");
        let files = GameFiles::new(&save_dir, &lanterna());
        write(&dir, "saves/gba/1a/slot1.state", b"old");
        write(&dir, "saves/gba/1a/slot2.state", b"new");
        write(&dir, "saves/gba/1a/slot3.state", b"no record");
        write_slot_meta(
            &files,
            1,
            &meta("mGBA", "0.10.2"),
            std::time::UNIX_EPOCH + std::time::Duration::from_millis(5),
        )
        .unwrap();
        write_slot_meta(
            &files,
            2,
            &meta("mGBA", "0.11.0"),
            std::time::UNIX_EPOCH + std::time::Duration::from_millis(5),
        )
        .unwrap();
        // Before any core version is known: nothing is outdated.
        let outdated = |dir: &std::path::Path| -> Vec<(u8, bool)> {
            game_saves(dir, &lanterna(), 5)
                .quick
                .iter()
                .map(|q| (q.slot, q.outdated))
                .collect()
        };
        assert_eq!(outdated(&save_dir), [(1, false), (2, false), (3, false)]);
        note_core_version(&save_dir, "mGBA", "0.11.0").unwrap();
        assert_eq!(
            core_versions(&save_dir).get("mGBA").map(String::as_str),
            Some("0.11.0")
        );
        assert_eq!(outdated(&save_dir), [(1, true), (2, false), (3, false)]);
        assert_eq!(
            slot_meta(&files, 2),
            Some(SlotMeta {
                saved_at_ms: Some(5),
                ..meta("mGBA", "0.11.0")
            })
        );
    }

    #[test]
    fn a_record_keeps_the_lid_and_an_old_one_reads_as_none() {
        let dir = TestDir::new("saves-slot-lid");
        let files = GameFiles::new(&dir.path("saves"), &lanterna());
        write(&dir, "saves/gba/1a/slot1.state", b"state");
        let at = std::time::UNIX_EPOCH + std::time::Duration::from_millis(5);
        for lid in [Some(true), Some(false), None] {
            let record = SlotMeta {
                lid_closed: lid,
                ..meta("melonDS DS", "1.4")
            };
            write_slot_meta(&files, 1, &record, at).unwrap();
            assert_eq!(slot_meta(&files, 1).unwrap().lid_closed, lid);
        }
        // None is not written at all: the file is what an older EmuDome wrote.
        let text = std::fs::read_to_string(files.meta(1)).unwrap();
        assert!(!text.contains("lidClosed"), "{text}");
        // A record from before the field, and one with it (the camelCase key).
        std::fs::write(
            files.meta(1),
            br#"{"core":"melonDS DS","coreVersion":"1.4","appVersion":"0.1.0"}"#,
        )
        .unwrap();
        assert_eq!(slot_meta(&files, 1).unwrap().lid_closed, None);
        std::fs::write(
            files.meta(1),
            br#"{"core":"melonDS DS","coreVersion":"1.4","appVersion":"0.1.0","lidClosed":true}"#,
        )
        .unwrap();
        assert_eq!(slot_meta(&files, 1).unwrap().lid_closed, Some(true));
    }

    /// #402: the content id round-trips under `contentId`; a record without it (an older EmuDome,
    /// or one synced from a device that has not updated) still reads, as None.
    #[test]
    fn a_record_keeps_the_content_id_and_an_old_one_reads_as_none() {
        let dir = TestDir::new("saves-slot-content-id");
        let files = GameFiles::new(&dir.path("saves"), &lanterna());
        write(&dir, "saves/gba/1a/slot1.state", b"state");
        let record = SlotMeta {
            content_id: Some("gba:1a".into()),
            ..meta("mGBA", "0.10")
        };
        write_slot_meta(&files, 1, &record, std::time::UNIX_EPOCH).unwrap();
        let text = std::fs::read_to_string(files.meta(1)).unwrap();
        assert!(text.contains(r#""contentId":"gba:1a""#), "{text}");
        assert_eq!(
            slot_meta(&files, 1).unwrap().content_id.as_deref(),
            Some("gba:1a")
        );
        std::fs::write(
            files.meta(1),
            br#"{"core":"mGBA","coreVersion":"0.10","appVersion":"0.1.0","savedAtMs":5}"#,
        )
        .unwrap();
        let old = slot_meta(&files, 1).unwrap();
        assert_eq!((old.content_id, old.saved_at_ms), (None, Some(5)));
    }

    #[test]
    fn undoing_a_save_puts_its_record_back_too() {
        let dir = TestDir::new("saves-slot-undo-meta");
        let files = GameFiles::new(&dir.path("saves"), &lanterna());
        write(&dir, "saves/gba/1a/slot4.state", b"old state");
        write_slot_meta(
            &files,
            4,
            &meta("mGBA", "0.10.2"),
            std::time::UNIX_EPOCH + std::time::Duration::from_millis(5),
        )
        .unwrap();
        let before = SlotContent::read(&files, 4).unwrap();
        write(&dir, "saves/gba/1a/slot4.state", b"new state");
        write_slot_meta(
            &files,
            4,
            &meta("mGBA", "0.11.0"),
            std::time::UNIX_EPOCH + std::time::Duration::from_millis(5),
        )
        .unwrap();
        before.restore(&files, 4).unwrap();
        assert_eq!(
            slot_meta(&files, 4),
            Some(SlotMeta {
                saved_at_ms: Some(5),
                ..meta("mGBA", "0.10.2")
            })
        );
    }

    #[test]
    fn a_broken_save_is_set_aside() {
        let dir = TestDir::new("saves-broken");
        let save_dir = dir.path("saves");
        let game = &lanterna();
        assert_eq!(check_in_game(&save_dir, game), SaveHealth::Missing);
        write(&dir, "saves/gba/1a/game.sav", b"");
        assert!(matches!(
            check_in_game(&save_dir, game),
            SaveHealth::Broken(_)
        ));
        let name = set_aside(&save_dir, game, 77).unwrap();
        assert_eq!(name, "broken-77.sav");
        assert!(dir.path("saves/gba/1a/broken-77.sav").is_file());
        assert_eq!(check_in_game(&save_dir, game), SaveHealth::Missing);
        assert_eq!(game_saves(&save_dir, game, 3).broken, vec![name]);
        write(&dir, "saves/gba/1a/game.sav", &[0xFF; 64]);
        assert_eq!(check_in_game(&save_dir, game), SaveHealth::Fine);
    }

    #[test]
    fn a_save_that_cannot_be_looked_at_is_not_called_broken() {
        // A NUL byte: the one error every system gives for a path without setting permissions.
        let save_dir = TestDir::new("saves-unreadable").path("sav\0es");
        assert!(matches!(
            check_in_game(&save_dir, &lanterna()),
            SaveHealth::Unreadable { .. }
        ));
    }

    fn dsv(data: &[u8]) -> Vec<u8> {
        let mut file = data.to_vec();
        file.extend_from_slice(DSV_TEXT);
        for v in [data.len() as u32, data.len() as u32, 2, 2, 512, 0] {
            file.extend_from_slice(&v.to_le_bytes());
        }
        file.extend_from_slice(DSV_COOKIE);
        file
    }

    #[test]
    fn imports_raw_desmume_and_action_replay() {
        let save = vec![0xAB; 512];
        assert_eq!(
            parse_import(&save, "game.sav").unwrap(),
            (ImportFormat::Raw, save.clone())
        );
        assert_eq!(
            parse_import(&dsv(&save), "game.dsv").unwrap(),
            (ImportFormat::Desmume, save.clone())
        );
        // A .dsv renamed to .sav.
        assert_eq!(
            parse_import(&dsv(&save), "game.sav").unwrap(),
            (ImportFormat::Desmume, save.clone())
        );
        assert_eq!(
            parse_import(&save, "game.dsv"),
            Err(ImportError::NotDesmume)
        );
        let mut duc = DUC_ID.to_vec();
        duc.resize(DUC_HEADER, 0);
        duc.extend_from_slice(&save);
        assert_eq!(
            parse_import(&duc, "GAME.DUC").unwrap(),
            (ImportFormat::ActionReplay, save.clone())
        );
        assert_eq!(
            parse_import(&save, "game.duc"),
            Err(ImportError::UnknownActionReplay)
        );
        assert_eq!(parse_import(&[], "game.sav"), Err(ImportError::Empty));
        assert!(matches!(
            parse_import(&save, "game.zip"),
            Err(ImportError::UnknownExtension(_))
        ));
    }

    fn found(name: &str, secs: u64) -> FoundSave {
        FoundSave {
            at: format!("/d/{name}"),
            name: name.to_owned(),
            modified: Some(std::time::UNIX_EPOCH + std::time::Duration::from_secs(secs)),
        }
    }

    #[test]
    fn saves_match_games_by_file_name() {
        let found = [
            found("Lanterna.dsv", 10),
            found("ALTRO GIOCO.dsv", 10),
            found("Nessuno.dsv", 10),
        ];
        let games = [
            ("lanterna.nds".to_owned(), 1),
            ("Altro gioco.nds".to_owned(), 2),
            ("Senza.nds".to_owned(), 3),
        ];
        let matches = match_saves(&found, &games);
        let pairs: Vec<(&str, i32)> = matches
            .iter()
            .map(|m| (m.file.name.as_str(), m.game))
            .collect();
        assert_eq!(pairs, [("Lanterna.dsv", 1), ("ALTRO GIOCO.dsv", 2)]);
    }

    #[test]
    fn a_document_name_pairs_with_its_game_whatever_the_suffix_case() {
        // Android's document names: the save and the ROM carry the same stem, another extension.
        let found = [found("Pokemon Unbound (v2.1.1.1).sav", 10)];
        let games = [("Pokemon Unbound (v2.1.1.1).gba".to_owned(), 7)];
        let matches = match_saves(&found, &games);
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].file.name, "Pokemon Unbound (v2.1.1.1).sav");
        assert_eq!(matches[0].game, 7);
        assert!(match_saves(&found, &[("Pokemon Unbound.gba".to_owned(), 7)]).is_empty());
    }

    #[test]
    fn ds_formats_go_to_ds_games_only_and_the_newest_wins() {
        let found = [
            found("Lanterna.dsv", 10),
            found("Lanterna.sav", 20),
            found("Volo.dsv", 30),
        ];
        let games = [("Lanterna.nds".to_owned(), 1), ("Volo.gba".to_owned(), 2)];
        let matches = match_saves(&found, &games);
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].file.name, "Lanterna.sav");
        assert_eq!(matches[0].game, 1);
    }

    #[test]
    fn a_folder_offers_only_the_saves_it_can_import() {
        let dir = TestDir::new("find-saves");
        let save = vec![0xAB; 512];
        write(&dir, "Battery/Lanterna.dsv", &dsv(&save));
        write(&dir, "Battery/Rotto.dsv", &save);
        write(&dir, "Battery/Volo.sav", &save);
        write(&dir, "Battery/note.txt", b"hello");
        write(&dir, "Battery/sub/Dentro.dsv", &dsv(&save));
        let names = |what| -> Vec<String> {
            let listed = list_dir(&dir.path("Battery")).unwrap();
            find_saves(listed, what, |at| std::fs::read(at).ok())
                .into_iter()
                .map(|f| f.name)
                .collect()
        };
        assert_eq!(names(FolderImport::Desmume), ["Lanterna.dsv"]);
        assert_eq!(names(FolderImport::Any), ["Lanterna.dsv", "Volo.sav"]);
        assert!(list_dir(&dir.path("missing")).is_err());
    }

    /// Documents held in memory by name; each opened one is a real file in the test folder.
    struct FakeDocs {
        dir: TestDir,
        files: Vec<(String, Result<Vec<u8>, std::io::ErrorKind>)>,
    }

    impl crate::library::Documents for FakeDocs {
        fn children(
            &self,
            tree: &str,
            _dir: Option<&str>,
        ) -> Result<Vec<crate::library::DocEntry>, crate::library::DocumentError> {
            Err(crate::library::DocumentError::other(format!(
                "{tree}: no tree"
            )))
        }

        fn entry(
            &self,
            uri: &str,
        ) -> Result<crate::library::DocEntry, crate::library::DocumentError> {
            Err(crate::library::DocumentError::other(format!(
                "{uri}: not used by the imports"
            )))
        }

        fn open(
            &self,
            uri: &str,
        ) -> Result<crate::library::OpenedDocument, crate::library::DocumentError> {
            let Some((_, data)) = self.files.iter().find(|(u, _)| u == uri) else {
                return Err(crate::library::DocumentError {
                    kind: std::io::ErrorKind::NotFound,
                    detail: format!("{uri}: gone"),
                });
            };
            let bytes = data.clone().map_err(|kind| crate::library::DocumentError {
                kind,
                detail: format!("{uri}: refused"),
            })?;
            let path = self
                .dir
                .path(&format!("docs/{}", uri.replace(['/', ':'], "_")));
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(&path, bytes).unwrap();
            Ok(crate::library::OpenedDocument {
                file: std::fs::File::open(&path).unwrap(),
                hold: Box::new(()),
            })
        }
    }

    #[test]
    fn a_save_document_is_read_and_imported_with_the_old_save_kept() {
        let dir = TestDir::new("import-document");
        let save_dir = dir.path("saves");
        let game = &lanterna();
        write(&dir, "saves/gba/1a/game.sav", b"old save");
        let save = vec![0xCD; 512];
        let docs = FakeDocs {
            dir: TestDir::new("import-document-files"),
            files: vec![("content://doc/1".to_owned(), Ok(dsv(&save)))],
        };
        let bytes = read_import_document(&docs, "content://doc/1").unwrap();
        import_file(&save_dir, game, "Lanterna.dsv", &bytes, 9, 5).unwrap();
        assert_eq!(
            std::fs::read(GameFiles::new(&save_dir, game).sram).unwrap(),
            save
        );
        let kept = backups(&save_dir, game);
        assert_eq!(kept.len(), 1);
        assert_eq!(kept[0].reason, BackupReason::Import);
        assert_eq!(
            std::fs::read(
                GameFiles::new(&save_dir, game)
                    .dir()
                    .join("backups")
                    .join(&kept[0].name)
            )
            .unwrap(),
            b"old save"
        );
    }

    #[test]
    fn a_document_that_cannot_be_read_says_why_and_nothing_is_written() {
        let dir = TestDir::new("import-document-refused");
        let save_dir = dir.path("saves");
        let docs = FakeDocs {
            dir: TestDir::new("import-document-refused-files"),
            files: vec![(
                "content://doc/2".to_owned(),
                Err(std::io::ErrorKind::PermissionDenied),
            )],
        };
        let refused = read_import_document(&docs, "content://doc/2").unwrap_err();
        assert_eq!(refused.kind, std::io::ErrorKind::PermissionDenied);
        let gone = read_import_document(&docs, "content://doc/3").unwrap_err();
        assert_eq!(gone.kind, std::io::ErrorKind::NotFound);
        assert!(!save_dir.exists());
    }

    #[test]
    fn an_empty_or_unknown_file_is_refused_before_anything_is_written() {
        let dir = TestDir::new("import-invalid");
        let save_dir = dir.path("saves");
        let game = &lanterna();
        assert!(matches!(
            import_file(&save_dir, game, "Lanterna.zip", &[1, 2, 3], 1, 5),
            Err(ImportFailure::Invalid(ImportError::UnknownExtension(_)))
        ));
        assert!(!save_dir.exists());
    }

    #[test]
    fn every_autosave_option_has_an_interval() {
        use std::time::Duration;

        use crate::settings::keys::SAVES_AUTOSAVE;
        use crate::settings::Kind;

        let Kind::Choice { options, .. } = SAVES_AUTOSAVE.entry().kind else {
            panic!("saves.autoq is a choice");
        };
        // The three the match lists: a new option fails here until it has its interval.
        assert_eq!(options, ["1min", "5min", "never"]);
        assert_eq!(super::autosave_every("1min"), Some(Duration::from_secs(60)));
        assert_eq!(
            super::autosave_every("5min"),
            Some(Duration::from_secs(300))
        );
        assert_eq!(super::autosave_every("never"), None);
        assert_eq!(
            super::autosave_every("soon"),
            Some(Duration::from_secs(300))
        );
    }
}
