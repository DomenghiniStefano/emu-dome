//! The library database: one JSON file, `library.json`, in a folder the shell chooses.
//!
//! `{ "games": { "<id>": GameRecord }, "hashCache": { "<path>": CacheEntry }, "versionPins":
//! ["<id>"], "separatedGames": ["<id>"], "folderNames": { "<tree URI>": "<name>" } }` (the pins,
//! the games separated from their group and the picked Android folders' names only when there
//! are some), plus any key a newer version wrote (kept). Games are never deleted: a game whose file or folder is gone is
//! kept with `available: false`; one whose folder left `library.folders` is kept with
//! `listed: false` (hidden from the interface), so its play time, flags and cover come back with
//! it. Written atomically (`crate::write_atomic`). A file that cannot be parsed is moved aside
//! to `library.json.unreadable` and the library starts empty. A file that is there but cannot be
//! read (permission, I/O error, or not parsed and not moved aside) is never written over: the
//! library shows empty and every change is refused with `libraryReadFailed`, each one first
//! trying to read the file again. The library is read once and written from memory, so every
//! write first checks that the file can still be read (a permission taken away or a lock held by
//! another program since): if not, it is refused the same way.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value as Json};
use ts_rs::TS;

use super::group::{families, family_key, Family, Member, Pins, Separated};
use super::identity::Identity;
use super::scan::{location_rank, ScanOutcome, Skipped};
use crate::settings::ConsoleId;
use crate::{ErrorCode, GameKey, ImageProblem, IoCause};

/// Which picture a cover shows. TypeScript: `CoverKind` (generated).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum CoverKind {
    /// An image the user chose (copied into the covers folder).
    User,
    /// The icon inside the ROM (NDS banner, 3DS SMDH).
    Icon,
    /// Drawn by the interface: `colour` and the title.
    Generated,
}

/// One game as stored.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameRecord {
    pub id: GameKey,
    pub console: ConsoleId,
    pub title: String,
    pub path: String,
    /// The library folder it was found in; `None` for a file added on its own.
    pub folder: Option<String>,
    pub size: u64,
    /// Modification time of the file, Unix ms.
    pub mtime: u64,
    /// Reachable at the last scan.
    pub available: bool,
    /// Shown in the library (false once its folder left `library.folders`).
    pub listed: bool,
    pub play_time_secs: u64,
    /// Unix ms.
    pub last_played: Option<u64>,
    /// Unix ms.
    pub added_at: u64,
    pub cover: CoverKind,
    /// File name of the user's cover inside the covers folder.
    pub user_cover: Option<String>,
    /// Bumped at every cover change, so the webview reloads `emu://cover/<id>?v=<rev>`.
    pub cover_rev: u32,
    pub has_icon: bool,
    pub favourite: bool,
    pub hidden: bool,
    pub code: Option<String>,
    pub version: Option<u16>,
    /// «Rinomina» (#192, L10 before): the user's name for the game, over the header's `title`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
}

impl GameRecord {
    /// The name the interface shows: the user's, else the one from the ROM.
    pub fn shown_title(&self) -> &str {
        self.name.as_deref().unwrap_or(&self.title)
    }
}

/// Longest name «Rinomina» keeps, in characters.
pub const NAME_MAX: usize = 128;

/// A file already identified: reused while its size and modification time do not change.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheEntry {
    pub size: u64,
    pub mtime: u64,
    pub identity: Identity,
    /// The title rule `identity.title` was read with (`identity::TITLE_RULE`); 0 in a file
    /// written before the rule was recorded. An outdated one makes the next scan read the file
    /// again, so an unchanged file gets the new title (its id stays the same).
    #[serde(default)]
    pub title_rule: u32,
}

/// Path → identity of the files seen.
pub type HashCache = BTreeMap<String, CacheEntry>;

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Db {
    #[serde(default)]
    games: BTreeMap<String, GameRecord>,
    #[serde(default)]
    hash_cache: HashCache,
    /// The versions the user pinned in their families («Usa questa», Trello #102), by content
    /// id; text, so an id this version cannot parse is skipped, never a reason to set the
    /// whole file aside.
    #[serde(default, skip_serializing_if = "BTreeSet::is_empty")]
    version_pins: BTreeSet<String>,
    /// The games the user separated from their group («Separa dal gruppo», Trello #192), by
    /// content id: never in a family whatever their code says. Text like the pins; an older
    /// file has none.
    #[serde(default, skip_serializing_if = "BTreeSet::is_empty")]
    separated_games: BTreeSet<String>,
    /// The display names of the picked Android folders of `library.folders` (tree URI → name),
    /// as last read from the provider: shown when it cannot be asked any more (the read
    /// permission taken back, Trello #141). Optional: an older file has none.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    folder_names: BTreeMap<String, String>,
    /// The time played on the user's other devices, by game id, as their library lists on
    /// Drive last said (Trello #185, `elsewhere.rs`): kept for games not in the library too, so
    /// one that comes back has its time at once. Optional: an older file has none.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    play_elsewhere: super::elsewhere::Elsewhere,
    /// Anything else a newer version wrote.
    #[serde(flatten)]
    other: Map<String, Json>,
}

/// What [`Library::apply_scan`] changed.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ScanReport {
    /// Games found in the scanned folders and files.
    pub found: usize,
    /// Games that were not in the library before (new, or back with their folder).
    pub added: usize,
    /// Folders that could not be read.
    pub unreachable: Vec<String>,
    /// The files with a game's extension the scan did not take, by reason.
    pub skipped: Skipped,
}

/// The library of this device.
pub struct Library {
    file: PathBuf,
    db: Db,
    /// Why the file could not be read, while it cannot: no write may replace it.
    read_failed: Option<IoCause>,
}

impl Library {
    /// Opens `<dir>/library.json` (empty if missing).
    pub fn open(dir: &Path) -> Self {
        let file = dir.join("library.json");
        let mut library = Self {
            file,
            db: Db::default(),
            read_failed: None,
        };
        library.read();
        library
    }

    /// Reads the file into memory; on failure the library stays as it is and is marked unreadable.
    fn read(&mut self) {
        match read_db(&self.file) {
            ReadDb::Found(db) => {
                self.db = db;
                self.read_failed = None;
            }
            ReadDb::Missing => self.read_failed = None,
            ReadDb::Failed { cause, detail } => {
                log::warn!(
                    "libraryReadFailed: {}: {detail}; changes are refused until it reads",
                    self.file.display()
                );
                self.read_failed = Some(cause);
            }
        }
    }

    /// Before any change: a file that could not be read is read again, and the change is refused
    /// (`libraryReadFailed`) while it still cannot be.
    fn ensure_readable(&mut self) -> Result<(), ErrorCode> {
        if self.read_failed.is_some() {
            self.read();
        }
        match self.read_failed {
            Some(cause) => Err(ErrorCode::LibraryReadFailed { cause }),
            None => Ok(()),
        }
    }

    /// `Err(libraryReadFailed)` while the file could not be read: what the library holds then is
    /// not what the user has, so nothing may be decided from it (the game key migration waits).
    pub fn readable(&mut self) -> Result<(), ErrorCode> {
        self.ensure_readable()
    }

    /// The games shown in the library.
    pub fn games(&self) -> impl Iterator<Item = &GameRecord> {
        self.db.games.values().filter(|g| g.listed)
    }

    /// A game shown in the library.
    pub fn game(&self, id: &GameKey) -> Result<&GameRecord, ErrorCode> {
        self.db
            .games
            .get(id.as_str())
            .filter(|g| g.listed)
            .ok_or_else(|| ErrorCode::LibraryGameUnknown { id: id.to_string() })
    }

    /// Every file this library knows the key of: each game's file (shown or not) and every
    /// file in the hash cache (a second copy of a game, a file seen before). Facts only: what
    /// the one-time game key migration maps old file names and path hashes with.
    pub fn known_files(&self) -> Vec<(String, GameKey)> {
        let records = self
            .db
            .games
            .values()
            .map(|g| (g.path.clone(), g.id.clone()));
        let cached = self
            .db
            .hash_cache
            .iter()
            .map(|(path, c)| (path.clone(), c.identity.id.clone()));
        let mut files: Vec<(String, GameKey)> = records.chain(cached).collect();
        files.sort();
        files.dedup();
        files
    }

    /// The listed game whose file is `path`, if any.
    pub fn game_at(&self, path: &str) -> Option<&GameRecord> {
        self.games().find(|g| g.path == path)
    }

    fn game_mut(&mut self, id: &GameKey) -> Result<&mut GameRecord, ErrorCode> {
        self.ensure_readable()?;
        self.db
            .games
            .get_mut(id.as_str())
            .filter(|g| g.listed)
            .ok_or_else(|| ErrorCode::LibraryGameUnknown { id: id.to_string() })
    }

    /// The hash cache, for a scan running outside the lock.
    pub fn cache(&self) -> &HashCache {
        &self.db.hash_cache
    }

    /// Paths of the listed games added as single files (rechecked by every scan).
    pub fn single_files(&self) -> Vec<PathBuf> {
        self.games()
            .filter(|g| g.folder.is_none())
            .map(|g| PathBuf::from(&g.path))
            .collect()
    }

    /// Merges a scan: games found become listed and available (new ones are added), listed
    /// games not found become unavailable, games of folders no longer in `library.folders`
    /// leave the library (kept on disk, unlisted). A game whose document the provider did not
    /// open in time ([`ScanOutcome::unavailable`]), or whose tree was not listed in full
    /// ([`ScanOutcome::not_ready`]), keeps its availability. The same game in several
    /// places is kept at one path: the device's own storage over a cloud provider's
    /// ([`location_rank`]), then the path it has, else the first found. Writes the file.
    pub fn apply_scan(&mut self, scan: ScanOutcome, now_ms: u64) -> Result<ScanReport, ErrorCode> {
        self.ensure_readable()?;
        let mut seen: BTreeMap<&str, &super::scan::Found> = BTreeMap::new();
        for found in &scan.found {
            let is_current = |f: &super::scan::Found| {
                self.db
                    .games
                    .get(f.identity.id.as_str())
                    .is_some_and(|g| g.path == f.path)
            };
            // Duplicates: the copy on the device's own storage over one a cloud provider serves
            // (opening it may wait for a download, #420); then the path the game already has,
            // else the first one found.
            let better = seen.get(found.identity.id.as_str()).is_none_or(|kept| {
                let (rank, kept_rank) = (location_rank(&found.path), location_rank(&kept.path));
                rank < kept_rank || (rank == kept_rank && is_current(found))
            });
            if better {
                seen.insert(found.identity.id.as_str(), found);
            }
        }
        let folders: BTreeSet<&str> = scan.folders.iter().map(String::as_str).collect();
        let mut added = 0;
        for game in self.db.games.values_mut() {
            if let Some(found) = seen.get(game.id.as_str()) {
                if !game.listed {
                    game.listed = true;
                    added += 1;
                }
                game.available = true;
                game.path.clone_from(&found.path);
                game.folder.clone_from(&found.folder);
                game.size = found.size;
                game.mtime = found.mtime;
                game.title.clone_from(&found.identity.title);
                game.has_icon = found.identity.has_icon;
                if game.cover == CoverKind::Icon && !game.has_icon {
                    game.cover = CoverKind::Generated;
                }
            } else if game.folder.as_deref().is_some_and(|f| !folders.contains(f)) {
                game.listed = false;
            } else if !scan.unavailable.contains(&game.path)
                && !game
                    .folder
                    .as_ref()
                    .is_some_and(|f| scan.not_ready.contains(f))
            {
                game.available = false;
            }
            // Else its document was not opened in time, or its tree not listed in full yet: not
            // known to be gone, left as it was.
        }
        for (id, found) in &seen {
            if !self.db.games.contains_key(*id) {
                added += 1;
                self.db
                    .games
                    .insert((*id).to_owned(), new_record(found, now_ms));
            }
        }
        let report = ScanReport {
            found: seen.len(),
            added,
            unreachable: scan.unreachable,
            skipped: scan.skipped,
        };
        self.db.hash_cache = scan.cache;
        self.save()?;
        Ok(report)
    }

    /// A folder left `library.folders` (`remaining` is what is left): its games another chosen
    /// folder still holds move to the deepest of those (#468), the others leave the library
    /// (kept, unlisted); its remembered name is forgotten.
    pub fn unlist_folder(&mut self, folder: &str, remaining: &[String]) -> Result<(), ErrorCode> {
        self.ensure_readable()?;
        for game in self.db.games.values_mut() {
            if game.folder.as_deref() == Some(folder) {
                // The folders that hold it are nested in one another: the longest is the deepest.
                let holder = remaining
                    .iter()
                    .filter(|f| super::scan::holds(f, &game.path))
                    .max_by_key(|f| f.len());
                match holder {
                    Some(f) => game.folder = Some(f.clone()),
                    None => game.listed = false,
                }
            }
        }
        self.db.folder_names.remove(folder);
        self.save()
    }

    /// The display name last read for the picked folder `tree` ([`Self::remember_folder_name`]).
    pub fn folder_name(&self, tree: &str) -> Option<&str> {
        self.db.folder_names.get(tree).map(String::as_str)
    }

    /// Keeps `name`, read from the provider, as the picked folder `tree`'s name for when it
    /// cannot be read any more. Written only when it changed.
    pub fn remember_folder_name(&mut self, tree: &str, name: &str) -> Result<(), ErrorCode> {
        if self.folder_name(tree) == Some(name) {
            return Ok(());
        }
        self.ensure_readable()?;
        self.db
            .folder_names
            .insert(tree.to_owned(), name.to_owned());
        self.save()
    }

    pub fn set_flags(
        &mut self,
        id: &GameKey,
        favourite: Option<bool>,
        hidden: Option<bool>,
    ) -> Result<(), ErrorCode> {
        let game = self.game_mut(id)?;
        if let Some(f) = favourite {
            game.favourite = f;
        }
        if let Some(h) = hidden {
            game.hidden = h;
        }
        self.save()
    }

    /// «Rinomina» (#192). Blank, or the same as the ROM's title, goes back to the ROM's title;
    /// spaces around are dropped and a name longer than [`NAME_MAX`] is cut.
    pub fn set_name(&mut self, id: &GameKey, name: &str) -> Result<(), ErrorCode> {
        let game = self.game_mut(id)?;
        let name: String = name.trim().chars().take(NAME_MAX).collect();
        let name = name.trim_end();
        game.name = (!name.is_empty() && name != game.title).then(|| name.to_owned());
        self.save()
    }

    /// Changes the cover. `user_file` is the file name in the covers folder, for `User`.
    pub fn set_cover(
        &mut self,
        id: &GameKey,
        kind: CoverKind,
        user_file: Option<String>,
    ) -> Result<(), ErrorCode> {
        let game = self.game_mut(id)?;
        match kind {
            CoverKind::Icon if !game.has_icon => {
                return Err(crate::cover::invalid(
                    ImageProblem::Missing,
                    format!("{id}: the ROM has no icon"),
                ))
            }
            CoverKind::User if user_file.is_none() => {
                return Err(crate::cover::invalid(
                    ImageProblem::Missing,
                    format!("{id}: no image"),
                ))
            }
            CoverKind::Icon | CoverKind::User | CoverKind::Generated => {}
        }
        if kind == CoverKind::User {
            game.user_cover = user_file;
        }
        game.cover = kind;
        game.cover_rev = game.cover_rev.wrapping_add(1);
        self.save()
    }

    /// The file is not reachable now.
    pub fn set_unavailable(&mut self, id: &GameKey) -> Result<(), ErrorCode> {
        self.game_mut(id)?.available = false;
        self.save()
    }

    /// The game was opened now.
    pub fn mark_played(&mut self, id: &GameKey, now_ms: u64) -> Result<(), ErrorCode> {
        self.game_mut(id)?.last_played = Some(now_ms);
        self.save()
    }

    /// Adds a play stretch to the game's total.
    pub fn add_play_time(&mut self, id: &GameKey, secs: u64) -> Result<(), ErrorCode> {
        let game = self.game_mut(id)?;
        game.play_time_secs = game.play_time_secs.saturating_add(secs);
        self.save()
    }

    /// The time `id` was played on the user's other devices (#185), by device name.
    pub fn play_elsewhere(&self, id: &GameKey) -> &[super::elsewhere::PlayElsewhere] {
        self.db
            .play_elsewhere
            .get(id.as_str())
            .map_or(&[], Vec::as_slice)
    }

    /// `id`'s play time and last play on every device: this one's and the others' (#185).
    pub fn total_play(&self, game: &GameRecord) -> (u64, Option<u64>) {
        super::elsewhere::total(
            game.play_time_secs,
            game.last_played,
            self.play_elsewhere(&game.id),
        )
    }

    /// The other devices' time after a read of Drive (`elsewhere::merge`). Returns the games
    /// whose time changed; nothing is written when none did.
    pub fn set_play_elsewhere(
        &mut self,
        now: &super::elsewhere::OtherDevices,
    ) -> Result<Vec<GameKey>, ErrorCode> {
        self.ensure_readable()?;
        let merged = super::elsewhere::merge(&self.db.play_elsewhere, now);
        let changed: Vec<GameKey> = self
            .db
            .play_elsewhere
            .keys()
            .chain(merged.keys())
            .filter(|id| self.db.play_elsewhere.get(*id) != merged.get(*id))
            .filter_map(|id| GameKey::parse(id).ok())
            .collect::<std::collections::BTreeSet<_>>()
            .into_iter()
            .collect();
        if changed.is_empty() {
            return Ok(changed);
        }
        self.db.play_elsewhere = merged;
        self.save()?;
        Ok(changed)
    }

    /// The versions the user pinned in their families.
    pub fn pins(&self) -> Pins {
        self.db
            .version_pins
            .iter()
            .filter_map(|id| GameKey::parse(id).ok())
            .collect()
    }

    /// The games the user separated from their group.
    pub fn separated(&self) -> Separated {
        self.db
            .separated_games
            .iter()
            .filter_map(|id| GameKey::parse(id).ok())
            .collect()
    }

    /// `id` was separated from its group («Separa dal gruppo»).
    pub fn is_separated(&self, id: &GameKey) -> bool {
        self.db.separated_games.contains(id.as_str())
    }

    /// The families of regional versions among the games shown (Trello #102), the games the
    /// user separated left out (#192).
    pub fn families(&self) -> Vec<Family> {
        families(
            self.games().map(Member::from),
            &self.pins(),
            &self.separated(),
        )
    }

    /// «Separa dal gruppo» (`separated`, Trello #192): `id` becomes a game of its own, never in
    /// a family, and its own pin goes (the family shows its next version; restoring the group
    /// is automatic, the other versions' pin kept). Not `separated`: «Ripristina il
    /// raggruppamento automatico», `id` follows the rule again. Stored by content id, so it
    /// survives rescans and a moved file; allowed on any game (one in no family, a hidden one:
    /// kept, harmless). Nothing is written when nothing changes.
    pub fn set_separated(&mut self, id: &GameKey, separated: bool) -> Result<(), ErrorCode> {
        self.game_mut(id)?;
        if self.is_separated(id) == separated {
            return Ok(());
        }
        if separated {
            self.db.separated_games.insert(id.as_str().to_owned());
            self.db.version_pins.remove(id.as_str());
        } else {
            self.db.separated_games.remove(id.as_str());
        }
        self.save()
    }

    /// «Mostra questa in libreria» (`pin`): the library shows `id` for its family, whichever was
    /// launched last; any other pin of the family goes. Not `pin`: the family goes back to the
    /// version launched last.
    /// A game in no family, or separated from its group, has nothing to pin (nothing changes,
    /// nothing is written).
    pub fn pin_version(&mut self, id: &GameKey, pin: bool) -> Result<(), ErrorCode> {
        let game = self.game_mut(id)?;
        let family = family_key(game.console, game.code.as_deref());
        let Some(family) = family.filter(|_| !self.is_separated(id)) else {
            return Ok(());
        };
        // Every game of the family, shown or not: an unlisted one's pin would come back with it.
        let members: Vec<String> = self
            .db
            .games
            .values()
            .filter(|g| family_key(g.console, g.code.as_deref()).as_deref() == Some(&family))
            .map(|g| g.id.as_str().to_owned())
            .collect();
        self.db.version_pins.retain(|p| !members.contains(p));
        if pin {
            self.db.version_pins.insert(id.as_str().to_owned());
        }
        self.save()
    }

    /// Writes the file (the in-memory state stays as it is if this fails; the next write
    /// carries it). Refused while the file could not be read: it is never written over. The
    /// file is checked first ([`crate::check_readable`]): one that cannot be read any more (a
    /// permission taken away, a lock held elsewhere) is marked unreadable as a failed read is,
    /// and the next change reads it again before anything is decided.
    pub fn save(&mut self) -> Result<(), ErrorCode> {
        if let Some(cause) = self.read_failed {
            return Err(ErrorCode::LibraryReadFailed { cause });
        }
        if let Err(e) = crate::check_readable(&self.file) {
            log::warn!(
                "libraryReadFailed: {}: {e}; not written, changes are refused until it reads",
                self.file.display()
            );
            let cause = IoCause::of(&e);
            self.read_failed = Some(cause);
            return Err(ErrorCode::LibraryReadFailed { cause });
        }
        let write_failed = |cause: IoCause, e: &dyn std::fmt::Display| {
            log::warn!("libraryWriteFailed: {}: {e}", self.file.display());
            ErrorCode::LibraryWriteFailed { cause }
        };
        let mut bytes =
            serde_json::to_vec_pretty(&self.db).map_err(|e| write_failed(IoCause::Other, &e))?;
        bytes.push(b'\n');
        crate::write_atomic(&self.file, &bytes).map_err(|e| write_failed(IoCause::of(&e), &e))
    }
}

fn new_record(found: &super::scan::Found, now_ms: u64) -> GameRecord {
    let id = &found.identity;
    GameRecord {
        id: id.id.clone(),
        console: id.console,
        title: id.title.clone(),
        path: found.path.clone(),
        folder: found.folder.clone(),
        size: found.size,
        mtime: found.mtime,
        available: true,
        listed: true,
        play_time_secs: 0,
        last_played: None,
        added_at: now_ms,
        cover: if id.has_icon {
            CoverKind::Icon
        } else {
            CoverKind::Generated
        },
        user_cover: None,
        cover_rev: 0,
        has_icon: id.has_icon,
        favourite: false,
        hidden: false,
        code: id.code.clone(),
        version: id.version,
        name: None,
    }
}

/// Background colours of generated covers: muted tones that read with white text.
const COVER_COLOURS: &[&str] = &[
    "#3d4a6b", "#5b3d6b", "#6b3d4f", "#6b4a3d", "#5e5a35", "#3d6b52", "#3d5f6b", "#4a4f5e",
    "#6b3d3d", "#3d6b6b", "#54406e", "#2f5a4a",
];

/// The generated cover's colour for a game, `#rrggbb`, always the same for the same id.
pub fn cover_colour(id: &str) -> &'static str {
    // FNV-1a: stable across Rust versions and platforms.
    let hash = id.bytes().fold(0xcbf2_9ce4_8422_2325_u64, |h, b| {
        (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)
    });
    let index = usize::try_from(hash % COVER_COLOURS.len() as u64).unwrap_or_default();
    COVER_COLOURS.get(index).copied().unwrap_or("#4a4f5e")
}

/// What reading `library.json` gave.
enum ReadDb {
    Found(Db),
    /// No file (or a file that was not JSON, now moved aside).
    Missing,
    /// The file is there but could not be read: never to be written over. `detail` (the OS's
    /// text) for the log.
    Failed {
        cause: IoCause,
        detail: String,
    },
}

fn read_db(path: &Path) -> ReadDb {
    let text = match crate::atomic::read_text(path) {
        Ok(text) => text,
        // A file in place of one of its folders: no file can be there either.
        Err(e)
            if e.kind() == std::io::ErrorKind::NotFound
                || e.kind() == std::io::ErrorKind::NotADirectory =>
        {
            return ReadDb::Missing
        }
        Err(e) => {
            return ReadDb::Failed {
                cause: IoCause::of(&e),
                detail: e.to_string(),
            }
        }
    };
    match serde_json::from_str(&text) {
        Ok(db) => ReadDb::Found(db),
        Err(e) => {
            let aside = path.with_extension("json.unreadable");
            log::warn!(
                "libraryFileUnreadable: {}: {e}; moved to {}, starting empty",
                path.display(),
                aside.display()
            );
            match fs::rename(path, &aside) {
                Ok(()) => ReadDb::Missing,
                Err(not_moved) => ReadDb::Failed {
                    cause: IoCause::of(&not_moved),
                    detail: format!("not valid JSON ({e}) and not moved aside ({not_moved})"),
                },
            }
        }
    }
}
