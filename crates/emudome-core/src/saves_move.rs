//! The saves' folder of this device, and moving the saves to another one («Cartella dei
//! salvataggi», `saves.savedir`, Trello #511).
//!
//! Where they are: `<app local data>/saves-location.json`, `{ "$schema": 1, "dir": "<absolute
//! path>" }`, per device and never synced (a path means nothing on another device). No file means
//! EmuDome's own folder, `<app data>/saves`. Desktop only: on Android a folder the user picks is a
//! Storage Access Framework tree, not a path, and the cores take their save folder as a path (the
//! shell refuses there, the row is shown disabled).
//!
//! What is EmuDome's in that folder ([`is_emudome_entry`]): every console's folder (one folder per
//! game, [`crate::GameFiles`]: in-game save, quick saves, backups, cheats, patches, and what the
//! core writes by itself there, Azahar's NAND), `screenshots/`, `cores.json`, and the old layout's
//! `backups/`. Nothing else in a folder the user chose is ever moved, removed or overwritten: it
//! stays where it is, and a move says how many such entries it left ([`Committed::others`]).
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
//!   that is the moment the saves move. Until then EmuDome uses the old folder, untouched; a move
//!   that stopped (an error, a crash, a power cut, the app quit meanwhile) leaves the saves there,
//!   and choosing the same folder again goes on from where it stopped ([`Located::unfinished`]).
//! - Then ([`finish`]) the old copies go: a file is removed only if the new folder holds one of
//!   the same size and modification time (copied and checked moments before); anything else
//!   stays, and so does every folder that still holds something (the old saves' folder itself is
//!   never removed). The stamp goes, the journal last. A start that finds the journal of a move
//!   whose location had changed finishes this step ([`locate`]), unless the new folder is not
//!   there or the location cannot be read: then the journal stays for a later start.
//!
//! When the folder chosen is gone for good, [`relocate`] points the saves at another folder that
//! holds them (or at EmuDome's own): nothing is copied or removed.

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

/// The folder, beside EmuDome's own saves' folder, what a move back finds there is set aside in.
pub const LEFTOVER_PREFIX: &str = "saves-leftover-";

/// Room kept free on the new disk beyond the saves themselves.
pub const ROOM_MARGIN: u64 = 64 * 1024 * 1024;

/// How far apart two modification times may be and still be the same file's (FAT keeps 2 s).
const MTIME_SLACK: Duration = Duration::from_secs(2);

/// The longest hex part of a 3DS game's key: a title id and its version ([`crate::game_key`]).
const LONGEST_3DS_HEX: &str = "00000000000000000000";

/// Whether an entry directly in the saves' folder is EmuDome's (see the module comment).
pub fn is_emudome_entry(name: &str) -> bool {
    name == "screenshots"
        || name == "backups"
        || name == crate::saves::CORE_VERSIONS
        || ConsoleId::from_id(name).is_some()
}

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
}

impl Located {
    /// The saves' folder if the saves can be read and written now: not while the location file
    /// is unreadable, nor while the folder chosen is not there (looked at now, not at start: a
    /// disk plugged in again makes it ready). EmuDome's own folder is ready even when not made
    /// yet (no saves so far).
    pub fn ready(&self) -> Result<PathBuf, ErrorCode> {
        if let Some(unreadable @ ErrorCode::SavesLocationUnreadable { .. }) = &self.problem {
            return Err(unreadable.clone());
        }
        if self.custom && !self.root.is_dir() {
            return Err(ErrorCode::SavesFolderMissing {
                folder: self.root.to_string_lossy().into_owned(),
            });
        }
        Ok(self.root.clone())
    }
}

/// Where the saves are (see the module comment). Finishes the last step of a move that changed
/// the location and stopped before its journal went.
pub fn locate(places: &Places) -> Located {
    let read = read_location(places);
    let (root, custom, mut problem) = match &read {
        Ok(Some(dir)) => (dir.clone(), true, None),
        Ok(None) => (places.default_root.clone(), false, None),
        Err(e) => {
            log::warn!(
                "saves location: {} unreadable: {e}; the saves are not used until it reads",
                places.location_file().display()
            );
            let cause = IoCause::of(e);
            let code = ErrorCode::SavesLocationUnreadable { cause };
            (places.default_root.clone(), false, Some(code))
        }
    };
    if custom && !root.is_dir() {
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
            if root.is_dir() {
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
    if read.is_ok() && root.join(STAMP).is_file() {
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

/// The location file: the user's folder, or `None` for EmuDome's own. There but unreadable (not
/// JSON, not an absolute path) is an error, never EmuDome's own folder.
fn read_location(places: &Places) -> io::Result<Option<PathBuf>> {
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
    Ok(Some(data.dir))
}

/// The saves are in `root` from now on: the location file written (atomic), or removed for
/// EmuDome's own folder.
pub fn write_location(places: &Places, root: &Path) -> io::Result<()> {
    if places.is_default(root) {
        return match fs::remove_file(places.location_file()) {
            Ok(()) => {
                sync_dir(&places.local);
                Ok(())
            }
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e),
        };
    }
    let data = LocationData {
        schema: 1,
        dir: root.to_path_buf(),
    };
    let bytes = serde_json::to_vec_pretty(&data).map_err(io::Error::other)?;
    write_atomic(&places.location_file(), &bytes)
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
    if let Err(e) = read_location(places) {
        log::warn!("saves move refused: the location file is unreadable: {e}");
        return Err(ErrorCode::SavesLocationUnreadable {
            cause: IoCause::of(&e),
        });
    }
    // The saves are on a disk that is not there: nothing could be copied, and committing an
    // empty move would leave them where nothing points at them any more.
    if !places.is_default(from) && !from.is_dir() {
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
    write_location(request.places, to).map_err(|e| failed(&request.places.local, &e))?;
    log::info!("saves move: the saves are in {} now", to.display());
    Ok(Committed {
        from: from.to_path_buf(),
        to: to.to_path_buf(),
        files: done.files,
        bytes: done.bytes,
        others: plan.others,
        set_aside,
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

/// The folder chosen is gone for good (or the location file unreadable): the saves are looked
/// for in `to` from now on, a folder that holds them already, or EmuDome's own folder. Nothing is
/// copied or removed. An unreadable location file is set aside first, never written over.
/// Refused while the saves can be used where they are (`from`, a move is for that).
pub fn relocate(places: &Places, from: &Path, to: &Path, now_ms: u64) -> Result<(), ErrorCode> {
    let read = read_location(places);
    if read.is_ok() && (places.is_default(from) || from.is_dir()) {
        return Err(ErrorCode::SavesRelocateNotNeeded);
    }
    if !places.is_default(to) && !to.is_dir() {
        return Err(ErrorCode::SavesFolderMissing {
            folder: to.to_string_lossy().into_owned(),
        });
    }
    if let Err(e) = &read {
        let aside = places
            .local
            .join(format!("saves-location.unreadable-{now_ms}.json"));
        log::warn!(
            "saves location unreadable ({e}): set aside as {}",
            aside.display()
        );
        fs::rename(places.location_file(), &aside)
            .map_err(|e| failed(&places.location_file(), &e))?;
    }
    write_location(places, to).map_err(|e| failed(&places.local, &e))?;
    // A move from the folder that is gone will not go on.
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

/// The EmuDome entries directly in `root` (see the module comment), sorted, and how many others
/// there are. None when it is not there.
fn top_entries(root: &Path) -> io::Result<(Vec<fs::DirEntry>, u64)> {
    let read = match fs::read_dir(root) {
        Ok(read) => read,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok((Vec::new(), 0)),
        Err(e) => return Err(e),
    };
    let mut ours = Vec::new();
    let mut others = 0;
    for entry in read {
        let entry = entry?;
        let name = entry.file_name();
        let text = name.to_string_lossy();
        if is_tmp(&text) || text == STAMP {
            continue;
        }
        if is_emudome_entry(&text) {
            ours.push(entry);
        } else {
            others += 1;
        }
    }
    ours.sort_by_key(fs::DirEntry::file_name);
    Ok((ours, others))
}

/// The saves' files, and the entries left out.
struct Listing {
    files: Vec<SavedFile>,
    others: u64,
}

/// Every EmuDome file of the saves' folder, sorted; none when it is not there yet. A link fails.
fn list(root: &Path) -> io::Result<Listing> {
    let (entries, others) = top_entries(root)?;
    let mut files = Vec::new();
    for entry in entries {
        take(root, &entry, &mut files)?;
    }
    Ok(Listing { files, others })
}

fn walk(root: &Path, dir: &Path, out: &mut Vec<SavedFile>) -> io::Result<()> {
    let mut entries = fs::read_dir(dir)?.collect::<io::Result<Vec<_>>>()?;
    entries.sort_by_key(fs::DirEntry::file_name);
    for entry in entries {
        if is_tmp(&entry.file_name().to_string_lossy()) {
            continue;
        }
        take(root, &entry, out)?;
    }
    Ok(())
}

/// One entry under `root`: a file listed, a folder walked, anything else refused.
fn take(root: &Path, entry: &fs::DirEntry, out: &mut Vec<SavedFile>) -> io::Result<()> {
    let path = entry.path();
    // `DirEntry::file_type` does not follow links.
    let kind = entry.file_type()?;
    if kind.is_symlink() {
        return Err(io::Error::other(format!(
            "{}: a link (symbolic link or junction), not followed",
            path.display()
        )));
    }
    if kind.is_dir() {
        return walk(root, &path, out);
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
        size: entry.metadata()?.len(),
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

/// Whether the EmuDome entries of `root` hold any file.
fn holds_saves(root: &Path) -> io::Result<bool> {
    let (entries, _) = top_entries(root)?;
    for entry in entries {
        let kind = entry.file_type()?;
        if !(kind.is_dir() && !kind.is_symlink()) || holds_files(&entry.path())? {
            return Ok(true);
        }
    }
    Ok(false)
}

/// Whether `dir` holds anything but empty folders and temporary files. A link counts as
/// something: it is not looked into.
fn holds_files(dir: &Path) -> io::Result<bool> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        if is_tmp(&entry.file_name().to_string_lossy()) {
            continue;
        }
        let kind = entry.file_type()?;
        if !(kind.is_dir() && !kind.is_symlink()) || holds_files(&entry.path())? {
            return Ok(true);
        }
    }
    Ok(false)
}

/// Moves the EmuDome entries of EmuDome's own folder `root` into `saves-leftover-<now_ms>` beside
/// it, whole (a rename on the same disk). Where they went.
fn set_aside(root: &Path, now_ms: u64) -> io::Result<PathBuf> {
    let parent = root
        .parent()
        .ok_or_else(|| io::Error::other(format!("{} has no parent", root.display())))?;
    let aside = parent.join(format!("{LEFTOVER_PREFIX}{now_ms}"));
    fs::create_dir_all(&aside)?;
    let (entries, _) = top_entries(root)?;
    for entry in entries {
        let to = aside.join(entry.file_name());
        log::info!(
            "saves move: {} set aside as {}",
            entry.path().display(),
            to.display()
        );
        fs::rename(entry.path(), &to)?;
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

/// Removes, in the EmuDome entries of the copy `root` (an earlier pass's, the journal and the
/// stamp agree), every file the saves do not have (`kept`): copies of files removed from the old
/// folder since that pass. Nothing outside EmuDome's entries is looked at.
fn remove_extra(root: &Path, kept: &BTreeSet<&Path>) -> io::Result<()> {
    let (entries, _) = top_entries(root)?;
    for entry in entries {
        remove_extra_in(root, &entry, kept)?;
    }
    Ok(())
}

fn remove_extra_in(root: &Path, entry: &fs::DirEntry, kept: &BTreeSet<&Path>) -> io::Result<()> {
    let path = entry.path();
    if is_tmp(&entry.file_name().to_string_lossy()) {
        return Ok(());
    }
    let kind = entry.file_type()?;
    if kind.is_dir() && !kind.is_symlink() {
        for inner in fs::read_dir(&path)? {
            remove_extra_in(root, &inner?, kept)?;
        }
        return Ok(());
    }
    let rel = path.strip_prefix(root).map_err(io::Error::other)?;
    if !kept.contains(rel) {
        log::info!(
            "saves move: {} is not in the saves any more",
            path.display()
        );
        fs::remove_file(&path)?;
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

#[expect(
    clippy::permissions_set_readonly_false,
    reason = "only for the moment a read-only copy is flushed: its permissions are put back after"
)]
fn set_writable(permissions: &mut fs::Permissions) {
    permissions.set_readonly(false);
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

/// Removes from the EmuDome entries of `from` every file `to` holds a copy of ([`same_copy`]),
/// and the folders left empty under them (never `from` itself, nor anything not EmuDome's). How
/// many EmuDome files stayed. Nothing at all when the two name one folder or one holds the other
/// (a link swapped in since): each file would be its own copy.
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
    let entries = match top_entries(from) {
        Ok((entries, _)) => entries,
        Err(e) => {
            log::warn!("saves move: {} not read: {e}", from.display());
            return 1;
        }
    };
    let mut left = 0;
    for entry in entries {
        left += remove_copied_entry(from, to, &entry);
    }
    sync_dir(from);
    left
}

fn remove_copied_entry(from: &Path, to: &Path, entry: &fs::DirEntry) -> u64 {
    let path = entry.path();
    if is_tmp(&entry.file_name().to_string_lossy()) {
        return 0;
    }
    let Ok(kind) = entry.file_type() else {
        return 1;
    };
    if kind.is_dir() && !kind.is_symlink() {
        let mut left = 0;
        match fs::read_dir(&path) {
            Ok(inner) => {
                for e in inner {
                    match e {
                        Ok(e) => left += remove_copied_entry(from, to, &e),
                        Err(_) => left += 1,
                    }
                }
            }
            Err(e) => {
                log::warn!("saves move: {} not read: {e}", path.display());
                return 1;
            }
        }
        sync_dir(&path);
        // Still holding something: it stays.
        if fs::remove_dir(&path).is_ok() {
            log::debug!("saves move: removed the empty {}", path.display());
        }
        return left;
    }
    let copied = kind.is_file()
        && path
            .strip_prefix(from)
            .is_ok_and(|rel| same_copy(&path, &to.join(rel)));
    if !copied {
        return 1;
    }
    match fs::remove_file(&path) {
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
