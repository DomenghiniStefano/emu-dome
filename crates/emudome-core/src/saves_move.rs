//! The saves' folder of this device, and moving the saves to another one («Cartella dei
//! salvataggi», `saves.savedir`, Trello #511).
//!
//! Where they are: `<app local data>/saves-location.json`, `{ "$schema": 1, "dir": "<absolute
//! path>" }`, per device and never synced (a path means nothing on another device). No file means
//! EmuDome's own folder, `<app data>/saves`. Desktop only: on Android a folder the user picks is a
//! Storage Access Framework tree, not a path, and the cores take their save folder as a path (the
//! shell refuses there, the row is shown disabled).
//!
//! What is EmuDome's in that folder: each game's folder, `<console>/<hex of its key>`
//! ([`crate::GameFiles`]: in-game save, quick saves, backups, cheats, patches, and what the core
//! writes by itself there, Azahar's NAND), its screenshots `screenshots/<console>/<hex>`,
//! `cores.json`, and the old layout's backups (`backups/<stem>.<ms>.<reason>.sav`). Nothing else
//! in a folder the user chose, not even a ROM put in `gba/` or a `backups` folder of the user's,
//! is ever moved, removed or overwritten: it stays where it is, and a move says how many such
//! entries it left ([`Committed::others`]). A chosen folder carries a [`MARKER`] whose id the
//! location file records: a folder at that path without it (an empty mount point, another disk)
//! is not the saves' folder.
//!
//! Before anything reads or writes a save, [`Located::ready`] says whether the saves can be used
//! now: not while the location file is unreadable (rule 1: never treated as EmuDome's own folder
//! with nothing in it), nor while the folder chosen is not there (a disk unplugged): the shell
//! refuses to open a game, the sync leaves the saves alone, and the folder chosen is never made
//! again by itself (only EmuDome's own folder is made when missing).
//!
//! The move (engineering rule 1; the model is the identifier copy, [`crate::data_move`]):
//! - Refused before anything is written ([`check`]) when the location file is unreadable, when
//!   the folder the saves are in is a chosen one that is not there, when the folder chosen is the
//!   saves' folder, is inside it or holds it, already holds EmuDome saves that are not a copy of
//!   these, would make a 3DS game's own files too long for the system, or is on a disk without
//!   room for the saves. The shell refuses it too while a game is open, while a Drive sync runs,
//!   while a core let go may still write, and holds games and syncs off while it moves.
//! - The journal `<app local data>/saves-move.json` (from, to) is written first, then the folder
//!   chosen is stamped ([`STAMP`], the old folder's path in it). A folder is taken as the copy of
//!   an earlier pass only when its stamp **and** the journal name these two folders: a stamp alone
//!   (left by a move that went elsewhere) never lets a move remove or overwrite anything.
//! - Moving back to EmuDome's own folder: what an earlier move left there (a file changed after
//!   its copy) is set aside first, whole, into `saves-leftover-<ms>` beside it, never deleted.
//! - Each file is copied, its modification time kept, flushed to the disk and checked by size and
//!   MD5 against the original; a link (symbolic link, junction) is not followed: the move fails on
//!   it. A file of an earlier pass that is already equal is not copied again, but given the
//!   original's time and flushed too; an EmuDome file in the copy that the old folder no longer has
//!   is removed (only in a folder the journal and the stamp agree on).
//! - Only once every file is checked does the location file change (atomic, [`write_location`]):
//!   that is the moment the saves move, and the stamp goes at once (a quit afterwards must not
//!   leave a whole folder looking unfinished). Until then EmuDome uses the old folder, untouched;
//!   a move that stopped (an error, a crash, a power cut, the app quit meanwhile) leaves the saves
//!   there, and choosing the same folder again goes on from where it stopped
//!   ([`Located::unfinished`]).
//! - Then ([`finish`]) the old copies go: a file is removed only if the new folder holds one of
//!   the same size and modification time (copied and checked moments before); anything else
//!   stays, and so does every folder that still holds something (the old saves' folder itself is
//!   never removed). The journal goes last. A start that finds the journal of a move
//!   whose location had changed finishes this step ([`locate`]), unless the new folder is not
//!   there or the location cannot be read: then the journal stays for a later start.
//!
//! [`relocate`] points the saves at a folder that already holds them, nothing copied or removed:
//! after the folder chosen went away for good, or for a move refused because the folder holds
//! EmuDome saves of its own, and back to a disk after a while on EmuDome's own folder. Any folder
//! that holds EmuDome saves is taken as it is; one that holds none is refused (a wrong pick is not
//! taken for the saves), and so is the unfinished copy of a move (its [`STAMP`]). The sync forgets
//! every game's base first (the files are not the ones synced: a difference with Drive is a
//! conflict the user answers); a move keeps it (the same bytes).

use std::collections::BTreeSet;
use std::fs::{self, OpenOptions};
use std::io;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};

use crate::atomic::{sync_dir, TMP_SUFFIX};
use crate::core_profile::CoreId;
use crate::data_move::fingerprint;
use crate::save_path::PathLimits;
use crate::{write_atomic, ConsoleId, ErrorCode, GameFiles, GameKey, IoCause};

/// Where the saves are, in `<app local data>`.
pub const LOCATION_FILE: &str = "saves-location.json";

/// The journal of a move under way, in `<app local data>`.
pub const JOURNAL_FILE: &str = "saves-move.json";

/// The stamp of a folder the saves are being copied into; its content is the old folder's path.
pub const STAMP: &str = ".emudome-saves-move";

/// The mark of a folder the user chose for the saves; its content is an id the location file
/// records too ([`Located::ready`]).
pub const MARKER: &str = ".emudome-saves";

/// The folder, beside EmuDome's own saves' folder, what a move back finds there is set aside in.
pub const LEFTOVER_PREFIX: &str = "saves-leftover-";

/// Room kept free on the new disk beyond the saves themselves.
pub const ROOM_MARGIN: u64 = 64 * 1024 * 1024;

/// How far apart two modification times may be and still be the same file's (FAT keeps 2 s).
const MTIME_SLACK: Duration = Duration::from_secs(2);

/// The longest hex part of a 3DS game's key: a title id and its version ([`crate::game_key`]).
const LONGEST_3DS_HEX: &str = "00000000000000000000";

/// The files that say where the saves are, and EmuDome's own folder.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Places {
    /// `<app local data>`: the location file and the journal.
    pub local: PathBuf,
    /// `<app data>/saves`: where the saves are with no location file.
    pub default_root: PathBuf,
}

impl Places {
    pub fn location_file(&self) -> PathBuf {
        self.local.join(LOCATION_FILE)
    }

    pub fn journal_file(&self) -> PathBuf {
        self.local.join(JOURNAL_FILE)
    }

    /// Whether `root` is EmuDome's own folder.
    pub fn is_default(&self, root: &Path) -> bool {
        same_path(root, &self.default_root)
    }
}

#[derive(Serialize, Deserialize)]
struct LocationData {
    #[serde(rename = "$schema")]
    schema: u64,
    dir: PathBuf,
    /// The chosen folder's [`MARKER`] id (absent when the folder was not there to mark).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    id: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
struct Journal {
    #[serde(rename = "$schema")]
    schema: u64,
    from: PathBuf,
    to: PathBuf,
    /// Unix ms of the move's start.
    started: u64,
}

/// Where the saves are, as a start finds it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Located {
    pub root: PathBuf,
    /// A folder the user chose, not EmuDome's own.
    pub custom: bool,
    /// A move that did not finish copying: the folder it was going to, stamped, with part of the
    /// saves in it. Choosing it again goes on.
    pub unfinished: Option<PathBuf>,
    /// What the user should know: the location file unreadable, the folder not there.
    pub problem: Option<ErrorCode>,
    /// The id of the chosen folder's [`MARKER`], as the location file records it: a folder at
    /// that path without it (an empty mount point, another disk at the same letter) is not the
    /// saves' folder. `None` for EmuDome's own folder.
    pub marker: Option<String>,
}

impl Located {
    /// The saves' folder if the saves can be read and written now: not while the location file
    /// is unreadable, nor while the folder chosen is not there or is not the one chosen (its
    /// marker missing or another one: looked at now, not at start, so a disk plugged in again
    /// makes it ready). EmuDome's own folder is ready even when not made yet (no saves so far).
    pub fn ready(&self) -> Result<PathBuf, ErrorCode> {
        if let Some(unreadable @ ErrorCode::SavesLocationUnreadable { .. }) = &self.problem {
            return Err(unreadable.clone());
        }
        if self.custom && !is_chosen_folder(&self.root, self.marker.as_deref()) {
            return Err(ErrorCode::SavesFolderMissing {
                folder: self.root.to_string_lossy().into_owned(),
            });
        }
        Ok(self.root.clone())
    }
}

/// Whether `root` is there and carries the marker `id` (any folder, for a location recorded
/// without one).
fn is_chosen_folder(root: &Path, id: Option<&str>) -> bool {
    root.is_dir() && id.is_none_or(|id| read_marker(root).as_deref() == Some(id))
}

/// The id in `root`'s [`MARKER`], if it has one.
fn read_marker(root: &Path) -> Option<String> {
    let text = fs::read_to_string(root.join(MARKER)).ok()?;
    let id = text.trim();
    (!id.is_empty()).then(|| id.to_owned())
}

/// `root`'s marker id, written first if it has none (a new id: the time and the process).
fn ensure_marker(root: &Path) -> io::Result<String> {
    if let Some(id) = read_marker(root) {
        return Ok(id);
    }
    let nanos = SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .map_or(0, |d| d.as_nanos());
    let id = format!("{nanos:x}-{:x}", std::process::id());
    write_atomic(&root.join(MARKER), id.as_bytes())?;
    Ok(id)
}

/// Where the saves are (see the module comment). Finishes the last step of a move that changed
/// the location and stopped before its journal went.
pub fn locate(places: &Places) -> Located {
    let read = read_location(places);
    let (root, custom, marker, mut problem) = match &read {
        Ok(Some((dir, id))) => (dir.clone(), true, id.clone(), None),
        Ok(None) => (places.default_root.clone(), false, None, None),
        Err(e) => {
            log::warn!(
                "saves location: {} unreadable: {e}; the saves are not used until it reads",
                places.location_file().display()
            );
            let cause = IoCause::of(e);
            let code = ErrorCode::SavesLocationUnreadable { cause };
            (places.default_root.clone(), false, None, Some(code))
        }
    };
    if custom && !is_chosen_folder(&root, marker.as_deref()) {
        log::warn!("saves location: {} is not there", root.display());
        problem = Some(ErrorCode::SavesFolderMissing {
            folder: root.to_string_lossy().into_owned(),
        });
    }
    let unfinished = match read_journal(places) {
        Ok(None) => None,
        // Which folder is in use is not known: the journal may be the only record of it.
        Ok(Some(_)) if read.is_err() => None,
        // The location changed: only the old copies were left to remove, once the new folder is
        // there to compare them with.
        Ok(Some(journal)) if same_path(&journal.to, &root) => {
            if problem.is_none() && root.is_dir() {
                let left = remove_copied(&journal.from, &journal.to);
                log::info!(
                    "saves move to {} finished at start: {left} files left in {}",
                    journal.to.display(),
                    journal.from.display()
                );
                remove_stamp(&journal.to);
                remove_journal(places);
            } else {
                log::warn!(
                    "saves move to {}: the folder is not there, the old copies stay for now",
                    journal.to.display()
                );
            }
            None
        }
        Ok(Some(journal)) if journal.to.join(STAMP).is_file() => Some(journal.to),
        // The folder it was going to is gone: nothing to go on with (a stamp left there no longer
        // matches a journal, so it allows nothing).
        Ok(Some(_)) => {
            remove_journal(places);
            None
        }
        Err(e) => {
            log::warn!("saves move journal unreadable: {e}");
            None
        }
    };
    // The folder in use holds the saves themselves: a stamp there is a leftover.
    if problem.is_none() && root.join(STAMP).is_file() {
        log::info!(
            "saves location: a stale stamp in {} removed",
            root.display()
        );
        remove_stamp(&root);
    }
    Located {
        root,
        custom,
        unfinished,
        problem,
        marker,
    }
}

/// The folder of a move that did not finish copying while the saves are in `root`, if any. Read
/// only ([`locate`] at start finishes what a committed move left).
pub fn unfinished(places: &Places, root: &Path) -> Option<PathBuf> {
    match read_journal(places) {
        Ok(Some(journal))
            if same_path(&journal.from, root)
                && !same_path(&journal.to, root)
                && journal.to.join(STAMP).is_file() =>
        {
            Some(journal.to)
        }
        Ok(Some(_) | None) => None,
        Err(e) => {
            log::warn!("saves move journal unreadable: {e}");
            None
        }
    }
}

/// The location file: the user's folder and its marker id, or `None` for EmuDome's own. There
/// but unreadable (not JSON, not an absolute path) is an error, never EmuDome's own folder.
fn read_location(places: &Places) -> io::Result<Option<(PathBuf, Option<String>)>> {
    let bytes = match fs::read(places.location_file()) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e),
    };
    let data: LocationData = serde_json::from_slice(&bytes)
        .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
    if !data.dir.is_absolute() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            format!("{} is not an absolute path", data.dir.display()),
        ));
    }
    Ok(Some((data.dir, data.id)))
}

/// The saves are in `root` from now on: the location file written (atomic), or removed for
/// EmuDome's own folder. A chosen folder that is there gets its [`MARKER`] first, and the
/// location file records its id (returned).
pub fn write_location(places: &Places, root: &Path) -> io::Result<Option<String>> {
    if places.is_default(root) {
        return match fs::remove_file(places.location_file()) {
            Ok(()) => {
                sync_dir(&places.local);
                Ok(None)
            }
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e),
        };
    }
    let id = if root.is_dir() {
        Some(ensure_marker(root)?)
    } else {
        None
    };
    let data = LocationData {
        schema: 1,
        dir: root.to_path_buf(),
        id: id.clone(),
    };
    let bytes = serde_json::to_vec_pretty(&data).map_err(io::Error::other)?;
    write_atomic(&places.location_file(), &bytes)?;
    Ok(id)
}

fn read_journal(places: &Places) -> io::Result<Option<Journal>> {
    match fs::read(places.journal_file()) {
        Ok(bytes) => serde_json::from_slice(&bytes)
            .map(Some)
            .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

fn write_journal(places: &Places, journal: &Journal) -> io::Result<()> {
    let bytes = serde_json::to_vec_pretty(journal).map_err(io::Error::other)?;
    write_atomic(&places.journal_file(), &bytes)
}

fn remove_journal(places: &Places) {
    match fs::remove_file(places.journal_file()) {
        Ok(()) => sync_dir(&places.local),
        Err(e) if e.kind() == io::ErrorKind::NotFound => {}
        Err(e) => log::warn!("saves move journal not removed: {e}"),
    }
}

fn remove_stamp(dir: &Path) {
    match fs::remove_file(dir.join(STAMP)) {
        Ok(()) => {}
        Err(e) if e.kind() == io::ErrorKind::NotFound => {}
        Err(e) => log::warn!("stamp in {} not removed: {e}", dir.display()),
    }
}

/// A move asked for.
pub struct Move<'a> {
    pub places: &'a Places,
    /// The saves' folder now.
    pub from: &'a Path,
    /// The folder chosen (absolute).
    pub to: &'a Path,
    /// How long a path this process can create ([`crate::save_path`]).
    pub limits: PathLimits,
    /// The room left on the disk of a folder; `None` when the system cannot say (not checked).
    pub free_space: &'a dyn Fn(&Path) -> Option<u64>,
    /// Unix ms, for the journal and the name of a folder set aside.
    pub now_ms: u64,
}

/// How far the copy is. Sent after each file.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Progress {
    pub files: u64,
    pub total_files: u64,
    pub bytes: u64,
    pub total_bytes: u64,
}

/// A move whose copy is checked and whose location changed: the saves are in `to`. [`finish`]
/// removes the old copies.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Committed {
    pub from: PathBuf,
    pub to: PathBuf,
    pub files: u64,
    pub bytes: u64,
    /// Entries of the old folder that are not EmuDome's: not moved, left where they are.
    pub others: u64,
    /// Where what EmuDome's own folder held before the move back was set aside, if anything.
    pub set_aside: Option<PathBuf>,
    /// The marker id of the new folder (`None`: EmuDome's own), as the location file has it.
    pub marker: Option<String>,
}

/// One file of the saves, by its path under their folder.
#[derive(Clone, Debug, PartialEq, Eq)]
struct SavedFile {
    rel: PathBuf,
    size: u64,
}

/// What [`check`] found: the files to copy.
#[derive(Debug)]
pub struct Plan {
    files: Vec<SavedFile>,
    /// Entries of the old folder that are not EmuDome's.
    others: u64,
    /// The folder chosen is EmuDome's own and holds files of an earlier move: set aside first.
    set_aside: bool,
}

impl Plan {
    pub fn files(&self) -> usize {
        self.files.len()
    }

    pub fn bytes(&self) -> u64 {
        self.files.iter().map(|f| f.size).sum()
    }
}

/// The refusals, before anything is written (see the module comment).
pub fn check(request: &Move<'_>) -> Result<Plan, ErrorCode> {
    let (places, from, to) = (request.places, request.from, request.to);
    let read = match read_location(places) {
        Ok(read) => read,
        Err(e) => {
            log::warn!("saves move refused: the location file is unreadable: {e}");
            return Err(ErrorCode::SavesLocationUnreadable {
                cause: IoCause::of(&e),
            });
        }
    };
    let marked = match &read {
        Some((dir, id)) if same_path(dir, from) => id.as_deref(),
        Some(_) | None => None,
    };
    // The saves are on a disk that is not there (or another disk is at its place): nothing could
    // be copied, and committing an empty move would leave them where nothing points at them.
    if !places.is_default(from) && !is_chosen_folder(from, marked) {
        log::warn!("saves move refused: {} is not there", from.display());
        return Err(ErrorCode::SavesFolderMissing {
            folder: from.to_string_lossy().into_owned(),
        });
    }
    let (from_resolved, to_resolved) = (resolve(from), resolve(to));
    if from_resolved == to_resolved {
        return Err(ErrorCode::SavesMoveSameFolder);
    }
    if to_resolved.starts_with(&from_resolved) || from_resolved.starts_with(&to_resolved) {
        return Err(ErrorCode::SavesMoveInsideSaves);
    }
    let journal = read_journal(places).unwrap_or_else(|e| {
        log::warn!("saves move journal unreadable: {e}");
        None
    });
    let set_aside = match target_state(to, from, journal.as_ref()) {
        Ok(Target::Free | Target::Ours) => false,
        // What an earlier move left in EmuDome's own folder: set aside, never in the way.
        Ok(Target::Taken) if places.is_default(to) => true,
        Ok(Target::Taken) => return Err(ErrorCode::SavesMoveFolderNotEmpty),
        Err(e) => return Err(failed(to, &e)),
    };
    check_3ds(from, to, request.limits).map_err(|e| {
        log::warn!("saves move refused: {e}");
        ErrorCode::SavesMovePathTooLong {
            length: e.length,
            limit: e.limit,
        }
    })?;
    let listing = list(from).map_err(|e| failed(from, &e))?;
    // What an earlier pass copied already does not need room again.
    let missing: u64 = listing
        .files
        .iter()
        .filter(|f| {
            set_aside
                || !fs::metadata(to.join(&f.rel)).is_ok_and(|m| m.is_file() && m.len() == f.size)
        })
        .map(|f| f.size)
        .sum();
    if missing > 0 {
        let needed = missing.saturating_add(ROOM_MARGIN);
        if let Some(free) = (request.free_space)(&existing_ancestor(to)) {
            if free < needed {
                return Err(ErrorCode::SavesMoveNoRoom { needed, free });
            }
        }
    }
    Ok(Plan {
        files: listing.files,
        others: listing.others,
        set_aside,
    })
}

/// Moves the saves (see the module comment): checked, copied and verified, then the location
/// changed. `progress` after each file. On an error the saves are where they were, all of them.
pub fn run(request: &Move<'_>, progress: &mut dyn FnMut(Progress)) -> Result<Committed, ErrorCode> {
    run_with(request, progress, &mut copy_file)
}

fn run_with(
    request: &Move<'_>,
    progress: &mut dyn FnMut(Progress),
    copy: &mut dyn FnMut(&Path, &Path) -> io::Result<u64>,
) -> Result<Committed, ErrorCode> {
    let plan = check(request)?;
    let (from, to) = (request.from, request.to);
    log::info!(
        "saves move: {} → {}: {} files, {} bytes, {} entries not EmuDome's left",
        from.display(),
        to.display(),
        plan.files(),
        plan.bytes(),
        plan.others
    );
    // The journal first: a start that finds it knows a move may have begun.
    let journal = Journal {
        schema: 1,
        from: from.to_path_buf(),
        to: to.to_path_buf(),
        started: request.now_ms,
    };
    write_journal(request.places, &journal).map_err(|e| failed(&request.places.local, &e))?;
    let set_aside = if plan.set_aside {
        Some(set_aside(to, request.now_ms).map_err(|e| failed(to, &e))?)
    } else {
        None
    };
    fs::create_dir_all(to).map_err(|e| failed(to, &e))?;
    write_atomic(&to.join(STAMP), from.to_string_lossy().as_bytes()).map_err(|e| failed(to, &e))?;

    let mut done = Progress {
        files: 0,
        total_files: plan.files.len() as u64,
        bytes: 0,
        total_bytes: plan.bytes(),
    };
    progress(done);
    let mut folders = BTreeSet::new();
    for file in &plan.files {
        let (src, dst) = (from.join(&file.rel), to.join(&file.rel));
        if let Some(parent) = dst.parent() {
            fs::create_dir_all(parent).map_err(|e| failed(parent, &e))?;
            // Every folder made under `to`, up to it: flushed once the files are in.
            for folder in parent
                .ancestors()
                .take_while(|f| f.starts_with(to) && *f != to)
            {
                folders.insert(folder.to_path_buf());
            }
        }
        if equal_files(&src, &dst) {
            // An earlier pass's copy, already equal: given the original's time and flushed, as a
            // fresh copy is (that pass may have stopped before either).
            let modified = fs::metadata(&src).and_then(|m| m.modified());
            settle(modified, &dst).map_err(|e| failed(&dst, &e))?;
        } else {
            // A differing copy of an earlier pass may be read-only (its original was): writable
            // first, or the copy over it fails.
            unlock(&dst).map_err(|e| failed(&dst, &e))?;
            copy(&src, &dst).map_err(|e| failed(&src, &e))?;
        }
        done.files += 1;
        done.bytes += file.size;
        progress(done);
    }
    let kept: BTreeSet<&Path> = plan.files.iter().map(|f| f.rel.as_path()).collect();
    remove_extra(to, &kept).map_err(|e| failed(to, &e))?;
    // Deepest first, then `to` itself.
    for folder in folders.iter().rev() {
        sync_dir(folder);
    }
    sync_dir(to);
    // The moment the saves move.
    let marker =
        write_location(request.places, to).map_err(|e| failed(&request.places.local, &e))?;
    // Committed: the stamp is not needed any more, and a quit before `finish` must not leave a
    // whole folder looking like an unfinished copy.
    remove_stamp(to);
    log::info!("saves move: the saves are in {} now", to.display());
    Ok(Committed {
        from: from.to_path_buf(),
        to: to.to_path_buf(),
        files: done.files,
        bytes: done.bytes,
        others: plan.others,
        set_aside,
        marker,
    })
}

/// After [`run`]: the old copies removed, the stamp and the journal gone. How many EmuDome files
/// stayed in the old folder (not equal to their copy, or not removable).
pub fn finish(places: &Places, committed: &Committed) -> u64 {
    let left = remove_copied(&committed.from, &committed.to);
    if left > 0 {
        log::warn!(
            "saves move: {left} files stayed in {}",
            committed.from.display()
        );
    }
    remove_stamp(&committed.to);
    remove_journal(places);
    left
}

/// The saves are looked for in `to` from now on: a folder that holds EmuDome saves (the disk
/// chosen before, plugged in again; an older copy kept somewhere), whatever the state of the
/// folder in use (`current`), or EmuDome's own folder while the saves cannot be used where they
/// are (their folder gone, the location file unreadable). Nothing is copied or removed: the saves
/// of the folder left stay in it. Refused: the folder in use (`savesMoveSameFolder`), a folder
/// that is not there (`savesFolderMissing`), the unfinished copy of a move, stamped
/// (`savesRelocateUnfinished`: it lacks part of the saves), a folder with no EmuDome saves in it
/// (`savesRelocateNoSaves`: a wrong pick), and EmuDome's own folder, empty, while the saves can be
/// used where they are (`savesRelocateNotNeeded`: a move is for that). Then `forget_sync_base`
/// (the shell's: the sync index forgets every game's base, these files are not the ones synced);
/// its failure refuses the relocation, nothing changed. An unreadable location file is copied
/// aside first and then written over, so a location file is always there.
pub fn relocate(
    places: &Places,
    current: &Located,
    to: &Path,
    now_ms: u64,
    forget_sync_base: &mut dyn FnMut() -> Result<(), ErrorCode>,
) -> Result<(), ErrorCode> {
    // The folder in use, while it can be used: one that cannot (a location unreadable at start
    // that reads now, another disk at the chosen folder's path) may be chosen again.
    if current.ready().is_ok() && same_path(&current.root, to) {
        return Err(ErrorCode::SavesMoveSameFolder);
    }
    let read = read_location(places);
    let home = places.is_default(to);
    if !home && !to.is_dir() {
        return Err(ErrorCode::SavesFolderMissing {
            folder: to.to_string_lossy().into_owned(),
        });
    }
    if to.join(STAMP).is_file() {
        log::warn!(
            "saves location: {} is the unfinished copy of a move",
            to.display()
        );
        return Err(ErrorCode::SavesRelocateUnfinished);
    }
    if !holds_saves(to).map_err(|e| failed(to, &e))? {
        if !home {
            return Err(ErrorCode::SavesRelocateNoSaves);
        }
        if current.ready().is_ok() {
            return Err(ErrorCode::SavesRelocateNotNeeded);
        }
    }
    // What was synced from the folder in use says nothing of these files: forgotten before they
    // are taken, or nothing changes.
    forget_sync_base()?;
    if let Err(e) = &read {
        let aside = places
            .local
            .join(format!("saves-location.unreadable-{now_ms}.json"));
        log::warn!(
            "saves location unreadable ({e}): kept as {}",
            aside.display()
        );
        fs::copy(places.location_file(), &aside)
            .map_err(|e| failed(&places.location_file(), &e))?;
    }
    write_location(places, to).map_err(|e| failed(&places.local, &e))?;
    // A move from the folder left will not go on.
    remove_journal(places);
    log::info!(
        "saves location: the saves are looked for in {}",
        to.display()
    );
    Ok(())
}

/// `saves_move` failed on `at`: why for the interface, the rest for the log.
fn failed(at: &Path, e: &io::Error) -> ErrorCode {
    log::warn!("saves move: {}: {e}", at.display());
    ErrorCode::SavesMoveFailed {
        cause: IoCause::of(e),
    }
}

/// Whether a name is a temporary file of [`write_atomic`] (an interrupted write): not data.
fn is_tmp(name: &str) -> bool {
    name.ends_with(TMP_SUFFIX)
}

/// The entries of `dir` (name, path, type without following links), temporary files left out;
/// none when it is not there.
fn entries(dir: &Path) -> io::Result<Vec<(String, PathBuf, fs::FileType)>> {
    let read = match fs::read_dir(dir) {
        Ok(read) => read,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e),
    };
    let mut out = Vec::new();
    for entry in read {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if is_tmp(&name) {
            continue;
        }
        out.push((name, entry.path(), entry.file_type()?));
    }
    Ok(out)
}

/// A folder, not a link to one.
fn real_dir(kind: fs::FileType) -> bool {
    kind.is_dir() && !kind.is_symlink()
}

/// EmuDome's items in the saves' folder `root` (see the module comment), sorted: `cores.json`,
/// the old layout's backups (`backups/<stem>.<ms>.<reason>.sav`, by
/// [`crate::migration::legacy_backup`]), each game's folder (`<console>/<hex>`) and its
/// screenshots (`screenshots/<console>/<hex>`); and how many entries beside them are not
/// EmuDome's (a ROM put in `gba/`, the user's own folders and backups): never moved nor removed.
/// A link where an item would be is taken as the item, so that the move refuses it ([`take`]).
/// Nothing when `root` is not there.
fn owned(root: &Path) -> io::Result<(Vec<PathBuf>, u64)> {
    let mut items = Vec::new();
    let mut others = 0;
    for (name, path, kind) in entries(root)? {
        if name == STAMP || name == MARKER {
            continue;
        }
        if name == crate::saves::CORE_VERSIONS {
            items.push(path);
        } else if name == "backups" {
            if kind.is_symlink() {
                items.push(path);
            } else if kind.is_dir() {
                // The old layout's backups by their names only: a `backups` folder of the user's
                // own (a chosen folder at a disk's root) is never taken with them.
                for (file, at, kind) in entries(&path)? {
                    if (kind.is_file() || kind.is_symlink())
                        && crate::migration::legacy_backup(&file).is_some()
                    {
                        items.push(at);
                    } else {
                        others += 1;
                    }
                }
            } else {
                others += 1;
            }
        } else if name == "screenshots" {
            if kind.is_symlink() {
                items.push(path);
            } else if kind.is_dir() {
                for (console, at, kind) in entries(&path)? {
                    match ConsoleId::from_id(&console) {
                        Some(_) if kind.is_symlink() => items.push(at),
                        Some(id) if kind.is_dir() => {
                            game_folders(id, &at, &mut items, &mut others)?
                        }
                        Some(_) | None => others += 1,
                    }
                }
            } else {
                others += 1;
            }
        } else {
            match ConsoleId::from_id(&name) {
                Some(_) if kind.is_symlink() => items.push(path),
                Some(id) if kind.is_dir() => game_folders(id, &path, &mut items, &mut others)?,
                Some(_) | None => others += 1,
            }
        }
    }
    items.sort();
    Ok((items, others))
}

/// The game folders of one console's folder `dir` (named by a game key's hex) into `items`; the
/// rest counted in `others`.
fn game_folders(
    console: ConsoleId,
    dir: &Path,
    items: &mut Vec<PathBuf>,
    others: &mut u64,
) -> io::Result<()> {
    for (name, path, kind) in entries(dir)? {
        if (kind.is_dir() || kind.is_symlink()) && GameKey::new(console, &name).is_ok() {
            items.push(path);
        } else {
            *others += 1;
        }
    }
    Ok(())
}

/// The folders that hold EmuDome's items in `root`, deepest first: removed when a move leaves
/// them empty (never `root` itself).
fn holders(root: &Path) -> Vec<PathBuf> {
    let shots = root.join("screenshots");
    let mut out: Vec<PathBuf> = ConsoleId::ALL.iter().map(|c| shots.join(c.id())).collect();
    out.push(shots);
    out.extend(ConsoleId::ALL.iter().map(|c| root.join(c.id())));
    out.push(root.join("backups"));
    out
}

/// The saves' files, and the entries left out.
struct Listing {
    files: Vec<SavedFile>,
    others: u64,
}

/// Every file of EmuDome's items in the saves' folder, sorted; none when it is not there yet. A
/// link fails.
fn list(root: &Path) -> io::Result<Listing> {
    let (items, others) = owned(root)?;
    let mut files = Vec::new();
    for item in items {
        take(root, &item, &mut files)?;
    }
    Ok(Listing { files, others })
}

fn walk(root: &Path, dir: &Path, out: &mut Vec<SavedFile>) -> io::Result<()> {
    let mut found = entries(dir)?;
    found.sort_by(|a, b| a.0.cmp(&b.0));
    for (_, path, _) in found {
        take(root, &path, out)?;
    }
    Ok(())
}

/// One path under `root`: a file listed, a folder walked, anything else refused.
fn take(root: &Path, path: &Path, out: &mut Vec<SavedFile>) -> io::Result<()> {
    // Not following links.
    let meta = fs::symlink_metadata(path)?;
    let kind = meta.file_type();
    if kind.is_symlink() {
        return Err(io::Error::other(format!(
            "{}: a link (symbolic link or junction), not followed",
            path.display()
        )));
    }
    if kind.is_dir() {
        return walk(root, path, out);
    }
    if !kind.is_file() {
        return Err(io::Error::other(format!(
            "{}: not a file or a folder",
            path.display()
        )));
    }
    let rel = path
        .strip_prefix(root)
        .map_err(io::Error::other)?
        .to_path_buf();
    out.push(SavedFile {
        rel,
        size: meta.len(),
    });
    Ok(())
}

/// What the folder chosen holds.
enum Target {
    /// Not there, or no EmuDome file in it (other files stay as they are).
    Free,
    /// The copy an earlier pass of this same move made: its stamp and the journal name these
    /// folders.
    Ours,
    /// EmuDome files that are not a copy of these saves.
    Taken,
}

fn target_state(to: &Path, from: &Path, journal: Option<&Journal>) -> io::Result<Target> {
    match fs::metadata(to) {
        Ok(meta) if meta.is_dir() => {}
        Ok(_) => {
            return Err(io::Error::other(format!(
                "{} is not a folder",
                to.display()
            )))
        }
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Target::Free),
        Err(e) => return Err(e),
    }
    if !holds_saves(to)? {
        return Ok(Target::Free);
    }
    let journal_agrees = journal.is_some_and(|j| same_path(&j.from, from) && same_path(&j.to, to));
    let stamp_agrees = fs::read_to_string(to.join(STAMP))
        .is_ok_and(|source| same_path(Path::new(source.trim_end()), from));
    Ok(if journal_agrees && stamp_agrees {
        Target::Ours
    } else {
        Target::Taken
    })
}

/// Whether EmuDome's items in `root` hold any file.
fn holds_saves(root: &Path) -> io::Result<bool> {
    let (items, _) = owned(root)?;
    for item in items {
        let kind = fs::symlink_metadata(&item)?.file_type();
        if !real_dir(kind) || holds_files(&item)? {
            return Ok(true);
        }
    }
    Ok(false)
}

/// Whether `dir` holds anything but empty folders and temporary files. A link counts as
/// something: it is not looked into.
fn holds_files(dir: &Path) -> io::Result<bool> {
    for (_, path, kind) in entries(dir)? {
        if !real_dir(kind) || holds_files(&path)? {
            return Ok(true);
        }
    }
    Ok(false)
}

/// Moves EmuDome's items of EmuDome's own folder `root` into `saves-leftover-<now_ms>` beside it,
/// whole, at the same places under it (a rename on the same disk). Where they went.
fn set_aside(root: &Path, now_ms: u64) -> io::Result<PathBuf> {
    let parent = root
        .parent()
        .ok_or_else(|| io::Error::other(format!("{} has no parent", root.display())))?;
    let aside = parent.join(format!("{LEFTOVER_PREFIX}{now_ms}"));
    fs::create_dir_all(&aside)?;
    let (items, _) = owned(root)?;
    for item in items {
        let rel = item.strip_prefix(root).map_err(io::Error::other)?;
        let to = aside.join(rel);
        if let Some(folder) = to.parent() {
            fs::create_dir_all(folder)?;
        }
        log::info!(
            "saves move: {} set aside as {}",
            item.display(),
            to.display()
        );
        fs::rename(&item, &to)?;
    }
    for folder in holders(root) {
        if fs::remove_dir(&folder).is_ok() {
            log::debug!("saves move: removed the empty {}", folder.display());
        }
    }
    sync_dir(&aside);
    sync_dir(root);
    Ok(aside)
}

/// Under `to`, a 3DS game's own files fit in `limits`: the longest key, and every 3DS game saved
/// in `from` already.
fn check_3ds(
    from: &Path,
    to: &Path,
    limits: PathLimits,
) -> Result<(), crate::save_path::SavePathTooLong> {
    let profile = CoreId::Azahar.profile();
    let mut keys: Vec<GameKey> = GameKey::new(ConsoleId::N3ds, LONGEST_3DS_HEX)
        .into_iter()
        .collect();
    if let Ok(entries) = fs::read_dir(from.join(ConsoleId::N3ds.id())) {
        for entry in entries.flatten() {
            let name = entry.file_name();
            if let Some(key) = name
                .to_str()
                .and_then(|hex| GameKey::new(ConsoleId::N3ds, hex).ok())
            {
                keys.push(key);
            }
        }
    }
    for key in &keys {
        profile.check_save_dir(GameFiles::new(to, key).dir(), limits)?;
    }
    Ok(())
}

/// Removes, in EmuDome's items of the copy `root` (an earlier pass's, the journal and the stamp
/// agree), every file the saves do not have (`kept`): copies of files removed from the old folder
/// since that pass. Nothing outside EmuDome's items is looked at.
fn remove_extra(root: &Path, kept: &BTreeSet<&Path>) -> io::Result<()> {
    let (items, _) = owned(root)?;
    for item in items {
        remove_extra_in(root, &item, kept)?;
    }
    Ok(())
}

fn remove_extra_in(root: &Path, path: &Path, kept: &BTreeSet<&Path>) -> io::Result<()> {
    let kind = fs::symlink_metadata(path)?.file_type();
    if real_dir(kind) {
        for (_, inner, _) in entries(path)? {
            remove_extra_in(root, &inner, kept)?;
        }
        return Ok(());
    }
    let rel = path.strip_prefix(root).map_err(io::Error::other)?;
    if !kept.contains(rel) {
        log::info!(
            "saves move: {} is not in the saves any more",
            path.display()
        );
        unlock(path)?;
        fs::remove_file(path)?;
    }
    Ok(())
}

/// Copies `from` to `to` and checks the copy (see [`verified`]).
fn copy_file(from: &Path, to: &Path) -> io::Result<u64> {
    verified(from, to, |a, b| fs::copy(a, b).map(|_| ()))
}

/// Writes `to` from `from` with `write`, gives it `from`'s modification time, flushes it to the
/// disk and checks its size and MD5 against the original's. The bytes copied.
fn verified(
    from: &Path,
    to: &Path,
    write: impl FnOnce(&Path, &Path) -> io::Result<()>,
) -> io::Result<u64> {
    let original = fingerprint(from)?;
    let modified = fs::metadata(from)?.modified();
    write(from, to)?;
    settle(modified, to)?;
    let copy = fingerprint(to)?;
    if copy != original {
        return Err(io::Error::other(format!(
            "the copy differs from the original ({} bytes, {} expected)",
            copy.0, original.0
        )));
    }
    Ok(original.0)
}

/// Gives the copy `to` the original's modification time and flushes it to the disk. A read-only
/// copy (the original was) is made writable for that, then read-only again.
fn settle(modified: io::Result<SystemTime>, to: &Path) -> io::Result<()> {
    let permissions = fs::metadata(to)?.permissions();
    let read_only = permissions.readonly();
    if read_only {
        let mut writable = permissions.clone();
        set_writable(&mut writable);
        fs::set_permissions(to, writable)?;
    }
    // Flushing needs write access on Windows.
    let flushed = OpenOptions::new().write(true).open(to).and_then(|file| {
        match modified {
            Ok(at) => {
                if let Err(e) = file.set_modified(at) {
                    // The copy is whole all the same; its original stays in the old folder.
                    log::warn!("saves move: time of {} not kept: {e}", to.display());
                }
            }
            Err(e) => log::warn!("saves move: time of the original of {}: {e}", to.display()),
        }
        file.sync_all()
    });
    if read_only {
        fs::set_permissions(to, permissions)?;
    }
    flushed
}

// An `allow`, not an `expect`: the lint fires only on Unix targets (Linux, Android), where
// clearing read-only makes the file world-writable; on Windows it is unfulfilled.
#[allow(
    clippy::permissions_set_readonly_false,
    reason = "only for a copy EmuDome made or is about to write over: a read-only one is flushed, \
              copied over or removed"
)]
fn set_writable(permissions: &mut fs::Permissions) {
    permissions.set_readonly(false);
}

/// Makes `path` writable if it is there and read-only (a copy of a read-only original, about to
/// be written over or removed).
fn unlock(path: &Path) -> io::Result<()> {
    match fs::symlink_metadata(path) {
        Ok(meta) if meta.is_file() && meta.permissions().readonly() => {
            let mut permissions = meta.permissions();
            set_writable(&mut permissions);
            fs::set_permissions(path, permissions)
        }
        Ok(_) => Ok(()),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e),
    }
}

/// Whether `copy` is there and equal to `original` (size and MD5).
fn equal_files(original: &Path, copy: &Path) -> bool {
    if !copy.is_file() {
        return false;
    }
    match (fingerprint(original), fingerprint(copy)) {
        (Ok(a), Ok(b)) => a == b,
        (Err(_), _) | (_, Err(_)) => false,
    }
}

/// Whether `copy` is a copy of `original` this move made: same size, same modification time.
fn same_copy(original: &Path, copy: &Path) -> bool {
    let (Ok(a), Ok(b)) = (fs::metadata(original), fs::metadata(copy)) else {
        return false;
    };
    if !b.is_file() || a.len() != b.len() {
        return false;
    }
    match (a.modified(), b.modified()) {
        (Ok(x), Ok(y)) => {
            let gap = match x.duration_since(y) {
                Ok(d) => d,
                Err(e) => e.duration(),
            };
            gap <= MTIME_SLACK
        }
        (Err(_), _) | (_, Err(_)) => false,
    }
}

/// Removes from EmuDome's items of `from` every file `to` holds a copy of ([`same_copy`]), and
/// the folders left empty under them and holding them (never `from` itself, nor anything not
/// EmuDome's). How many EmuDome files stayed. Nothing at all when the two name one folder or one
/// holds the other (a link swapped in since): each file would be its own copy.
fn remove_copied(from: &Path, to: &Path) -> u64 {
    let (a, b) = (resolve(from), resolve(to));
    if a.starts_with(&b) || b.starts_with(&a) {
        log::warn!(
            "saves move: {} and {} are one folder now: nothing removed",
            from.display(),
            to.display()
        );
        return 0;
    }
    let items = match owned(from) {
        Ok((items, _)) => items,
        Err(e) => {
            log::warn!("saves move: {} not read: {e}", from.display());
            return 1;
        }
    };
    let mut left = 0;
    for item in items {
        left += remove_copied_entry(from, to, &item);
    }
    for folder in holders(from) {
        if fs::remove_dir(&folder).is_ok() {
            log::debug!("saves move: removed the empty {}", folder.display());
        }
    }
    // The saves are not here any more: no longer the folder chosen.
    match fs::remove_file(from.join(MARKER)) {
        Ok(()) => {}
        Err(e) if e.kind() == io::ErrorKind::NotFound => {}
        Err(e) => log::warn!("marker in {} not removed: {e}", from.display()),
    }
    sync_dir(from);
    left
}

fn remove_copied_entry(from: &Path, to: &Path, path: &Path) -> u64 {
    let Ok(meta) = fs::symlink_metadata(path) else {
        return 1;
    };
    let kind = meta.file_type();
    if real_dir(kind) {
        let mut left = 0;
        match entries(path) {
            Ok(inner) => {
                for (_, at, _) in inner {
                    left += remove_copied_entry(from, to, &at);
                }
            }
            Err(e) => {
                log::warn!("saves move: {} not read: {e}", path.display());
                return 1;
            }
        }
        sync_dir(path);
        // Still holding something: it stays.
        if fs::remove_dir(path).is_ok() {
            log::debug!("saves move: removed the empty {}", path.display());
        }
        return left;
    }
    let copied = kind.is_file()
        && path
            .strip_prefix(from)
            .is_ok_and(|rel| same_copy(path, &to.join(rel)));
    if !copied {
        return 1;
    }
    match fs::remove_file(path) {
        Ok(()) => 0,
        Err(e) => {
            log::warn!("saves move: {} not removed: {e}", path.display());
            1
        }
    }
}

/// `path` with its longest existing part made canonical (links and `.` resolved, on Windows the
/// case the disk keeps), the rest appended as written: two spellings of one folder compare equal.
fn resolve(path: &Path) -> PathBuf {
    let mut rest = Vec::new();
    let mut at = path;
    loop {
        if let Ok(found) = fs::canonicalize(at) {
            return rest.iter().rev().fold(found, |p, part| p.join(part));
        }
        match (at.parent(), at.file_name()) {
            (Some(parent), Some(name)) => {
                rest.push(name.to_os_string());
                at = parent;
            }
            (None, _) | (_, None) => return path.to_path_buf(),
        }
    }
}

/// Whether two paths name one folder ([`resolve`]).
pub fn same_path(a: &Path, b: &Path) -> bool {
    resolve(a) == resolve(b)
}

/// The nearest part of `path` that exists (the disk a folder not made yet will be on).
fn existing_ancestor(path: &Path) -> PathBuf {
    path.ancestors()
        .find(|p| p.exists())
        .unwrap_or(path)
        .to_path_buf()
}

#[cfg(test)]
mod tests;
