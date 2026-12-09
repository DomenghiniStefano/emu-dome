//! The patches of each game and the link of a patched game to its original, on disk.
//!
//! In the **original** game's own saves folder ([`GameFiles`], keyed by its `GameKey` like
//! everything stored per game): `patches.json`, `{ "$schema": 1, "patches": [{ "file", "name",
//! "format" }] }`, the patches in the order they are applied, and each patch file as it was
//! given in `patches/<sha1 of the file>.<ips|ups|bps>` (so the same patch is one file, and the
//! name in the list is only what the user calls it). The Drive sync walks the folder, so the
//! patches go with the game's saves: the patch syncs, the patched ROM does not (docs/decisions.md).
//! The list is not a setting (`content.patches` in docs/customization.md is not in the catalogue):
//! it is kept like the cheats, a file per game.
//!
//! In the **patched** game's folder (the key of the patched content, [`super::patched`]):
//! `patched-from.json`, `{ "$schema": 1, "original": "gba:..." }`, the metadata that keeps the
//! link to the original so a save can be copied by hand; nothing of the original's is shared.
//!
//! Every write goes through [`write_atomic`]; a list or a link that cannot be read is never
//! written over (engineering rule 1): a change is refused until it reads again. A patch file is
//! written before the list that names it, and removed after the list stops naming it, so a stop
//! in between leaves an unused file at worst, never a list that points at nothing.

use std::io;

use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};

use crate::core::GameFiles;
use crate::write_atomic;
use crate::GameKey;

use super::{inspect, Format, PatchError, MAX_PATCH_BYTES};

/// The layout of `patches.json` and `patched-from.json` this version writes and reads.
const SCHEMA: u32 = 1;

/// The longest name a patch is given in the list, in characters.
const NAME_MAX: usize = 120;

/// One patch of a game.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Entry {
    /// The file kept for it, `<sha1 of its bytes>.<extension>`: the list's identity for the
    /// patch.
    pub file: String,
    /// What the user calls it: the name of the file it came from.
    pub name: String,
    pub format: Format,
}

#[derive(Serialize, Deserialize)]
struct Stored {
    #[serde(rename = "$schema")]
    schema: u32,
    patches: Vec<Entry>,
}

#[derive(Serialize, Deserialize)]
struct StoredLink {
    #[serde(rename = "$schema")]
    schema: u32,
    original: GameKey,
}

/// What a game's `patches.json` says.
#[derive(Debug)]
pub enum Found {
    /// No file: the game has no patches.
    Missing,
    Patches(Vec<Entry>),
    /// There but unreadable (an I/O error, not JSON, a newer layout, a file name that is not one
    /// of ours).
    Unreadable(io::Error),
}

/// Why a change to a game's patches was not made.
#[derive(Debug)]
pub enum StoreError {
    /// The list cannot be read: it is left as it is and nothing changes until it reads again.
    Unreadable(io::Error),
    /// The file is not a patch ([`inspect`]).
    Patch(PatchError),
    /// The file is larger than [`MAX_PATCH_BYTES`].
    TooLarge,
    /// This patch is already in the list.
    AlreadyAdded,
    /// No patch of the list has this file name.
    NotInList,
    /// The new order is not the list's patches, each once.
    NotThePatches,
    Io(io::Error),
}

impl From<io::Error> for StoreError {
    fn from(e: io::Error) -> Self {
        StoreError::Io(e)
    }
}

/// Reads a game's patches list.
pub fn read(files: &GameFiles) -> Found {
    let bytes = match std::fs::read(files.patches()) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Found::Missing,
        Err(e) => return Found::Unreadable(e),
    };
    let stored = match serde_json::from_slice::<Stored>(&bytes) {
        Ok(s) => s,
        Err(e) => return Found::Unreadable(io::Error::new(io::ErrorKind::InvalidData, e)),
    };
    if stored.schema > SCHEMA {
        return Found::Unreadable(io::Error::other(format!(
            "layout {} is newer than {SCHEMA}",
            stored.schema
        )));
    }
    // The names are joined to a folder: only ours are taken, whatever the file says.
    if let Some(bad) = stored.patches.iter().find(|e| !is_stored_name(e)) {
        return Found::Unreadable(io::Error::new(
            io::ErrorKind::InvalidData,
            format!("{:?} is not a patch file name of ours", bad.file),
        ));
    }
    Found::Patches(stored.patches)
}

/// The list a change starts from: empty when there is none, an error when it cannot be read.
fn current(files: &GameFiles) -> Result<Vec<Entry>, StoreError> {
    match read(files) {
        Found::Missing => Ok(Vec::new()),
        Found::Patches(list) => Ok(list),
        Found::Unreadable(e) => Err(StoreError::Unreadable(e)),
    }
}

fn save(files: &GameFiles, list: &[Entry]) -> io::Result<()> {
    let bytes = serde_json::to_vec_pretty(&Stored {
        schema: SCHEMA,
        patches: list.to_vec(),
    })
    .map_err(io::Error::other)?;
    write_atomic(&files.patches(), &bytes)
}

/// Adds a patch, last in the order. `name` is the file's name (a path is cut to its last part).
/// The file must be a patch ([`inspect`]); the same patch twice is refused. Returns the list.
pub fn add(files: &GameFiles, name: &str, bytes: &[u8]) -> Result<Vec<Entry>, StoreError> {
    if u64::try_from(bytes.len()).map_or(true, |n| n > MAX_PATCH_BYTES) {
        return Err(StoreError::TooLarge);
    }
    let format = inspect(bytes).map_err(StoreError::Patch)?.format;
    let mut list = current(files)?;
    let file = format!("{}.{}", hex(&Sha1::digest(bytes)), format.extension());
    if list.iter().any(|e| e.file == file) {
        return Err(StoreError::AlreadyAdded);
    }
    write_atomic(&files.patch_file(&file), bytes)?;
    list.push(Entry {
        file,
        name: clean_name(name, format),
        format,
    });
    save(files, &list)?;
    Ok(list)
}

/// Takes the patch kept as `file` out of the list, and its file with it unless another entry
/// still names it. Returns the list.
pub fn remove(files: &GameFiles, file: &str) -> Result<Vec<Entry>, StoreError> {
    let mut list = current(files)?;
    let before = list.len();
    list.retain(|e| e.file != file);
    if list.len() == before {
        return Err(StoreError::NotInList);
    }
    save(files, &list)?;
    if let Err(e) = std::fs::remove_file(files.patch_file(file)) {
        if e.kind() != io::ErrorKind::NotFound {
            log::warn!("patch file {file} left behind: {e}");
        }
    }
    Ok(list)
}

/// Puts the patches in this order (their `file` names, each once). Returns the list.
pub fn reorder(files: &GameFiles, order: &[String]) -> Result<Vec<Entry>, StoreError> {
    let list = current(files)?;
    let mut sorted: Vec<&String> = order.iter().collect();
    sorted.sort();
    let mut have: Vec<&String> = list.iter().map(|e| &e.file).collect();
    have.sort();
    if sorted != have {
        return Err(StoreError::NotThePatches);
    }
    let list: Vec<Entry> = order
        .iter()
        .filter_map(|f| list.iter().find(|e| &e.file == f).cloned())
        .collect();
    save(files, &list)?;
    Ok(list)
}

/// The bytes of every patch of the game, in the order they are applied. A game with none gets
/// an empty list; a patch file that is gone is an error (not a game opened without its patch),
/// and so is one larger than [`MAX_PATCH_BYTES`] (the folder is synced: a file may come from
/// anywhere), checked before it is read.
pub fn load(files: &GameFiles) -> Result<Vec<Vec<u8>>, StoreError> {
    current(files)?
        .iter()
        .map(|e| {
            let path = files.patch_file(&e.file);
            if std::fs::metadata(&path)?.len() > MAX_PATCH_BYTES {
                return Err(StoreError::TooLarge);
            }
            std::fs::read(path).map_err(StoreError::Io)
        })
        .collect()
}

/// What a patched game's `patched-from.json` says.
#[derive(Debug)]
pub enum Link {
    /// No file: not recorded as a patched game.
    Missing,
    Original(GameKey),
    Unreadable(io::Error),
}

/// Reads the link of a patched game (`files` are its own) to the game it comes from.
pub fn read_link(files: &GameFiles) -> Link {
    let bytes = match std::fs::read(files.patched_from()) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Link::Missing,
        Err(e) => return Link::Unreadable(e),
    };
    match serde_json::from_slice::<StoredLink>(&bytes) {
        Ok(s) if s.schema <= SCHEMA => Link::Original(s.original),
        Ok(s) => Link::Unreadable(io::Error::other(format!(
            "layout {} is newer than {SCHEMA}",
            s.schema
        ))),
        Err(e) => Link::Unreadable(io::Error::new(io::ErrorKind::InvalidData, e)),
    }
}

/// Records that the game of `files` (the patched game's own) comes from `original`. Refused over
/// a link file that cannot be read.
pub fn write_link(files: &GameFiles, original: &GameKey) -> io::Result<()> {
    if let Link::Unreadable(e) = read_link(files) {
        return Err(e);
    }
    let bytes = serde_json::to_vec_pretty(&StoredLink {
        schema: SCHEMA,
        original: original.clone(),
    })
    .map_err(io::Error::other)?;
    write_atomic(&files.patched_from(), &bytes)
}

/// Whether `entry.file` is `<40 lowercase hex>.<its format's extension>`.
fn is_stored_name(entry: &Entry) -> bool {
    entry
        .file
        .strip_suffix(entry.format.extension())
        .and_then(|stem| stem.strip_suffix('.'))
        .is_some_and(|hash| {
            hash.len() == 40 && hash.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
        })
}

/// The last part of a path, without control characters, at most [`NAME_MAX`] characters; a name
/// for the format when nothing is left.
fn clean_name(name: &str, format: Format) -> String {
    let last = name.rsplit(['/', '\\']).next().unwrap_or("");
    let cleaned: String = last
        .chars()
        .filter(|c| !c.is_control())
        .take(NAME_MAX)
        .collect();
    let cleaned = cleaned.trim();
    if cleaned.is_empty() {
        format!("patch.{}", format.extension())
    } else {
        cleaned.to_owned()
    }
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
