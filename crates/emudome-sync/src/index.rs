//! The sync index: what this device last synced, one JSON file (`<app data>/sync/index.json`).
//!
//! `{ "$schema": 1, "deviceId": "...", "files": { "<path>": { "id", "md5", "modified", "size" } },
//! "changesToken": "...", "root": { "id", "name" } }` plus any key a newer version wrote (kept).
//! `<path>` is the file's place under EmuDome's folder on Drive (`gba/<hex>/game.sav`,
//! `settings/global.json`): the game's key, never a ROM path (rule 2). An entry says: at the
//! last sync, the local file and the Drive file `id` both had `md5`; it is the base of the
//! conflict decision ([`crate::decide`]).
//!
//! Written only through `emudome_core::write_atomic`, after every file synced, so an
//! interruption leaves an index that matches what was done. A file that is not valid JSON is
//! moved aside (`index.json.unreadable`) and the index starts empty, which is safe: with no base,
//! two sides that differ are a conflict the user is asked about, never an overwrite. A file that
//! is there but cannot be read (permission, I/O error) is never written over: every change is
//! refused with [`SyncError::IndexReadFailed`], each one first trying to read it again. The index
//! is read once and written from memory, so each write first checks that the file can still be
//! read (`emudome_core::check_readable`) and is refused the same way when it cannot.
//!
//! One index is shared by every operation of the run: `SyncIndex` is a handle, its clones share
//! the one copy in memory. Each call takes a short lock, reads or changes the entries and, for a
//! change, writes the file from that merged state before the lock goes. The lock is never held
//! across a Drive call, so two operations on different games interleave, each one's entries
//! reach the file, and a write never puts back an older copy of another game's entries.
//!
//! The device id (random, made once) lives here too: the index is this device's own and is
//! never uploaded.
//!
//! So does EmuDome's folder on Drive (`"root": { "id", "name" }`, [`crate::root`]): the folder the
//! entries' paths are under. Remembering another folder forgets the entries and the changes
//! token in the same write ([`SyncIndex::set_root`]).

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use emudome_core::{GameKey, IoCause};
use parking_lot::{Mutex, MutexGuard};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value as Json};

use crate::SyncError;

/// The layout version written in `$schema`.
pub const SCHEMA_VERSION: u64 = 1;

/// EmuDome's folder on Drive as this device last found it ([`crate::root`]): its id (what
/// finds it again wherever the user moved it) and its name (shown, and used to make it again).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RootFolder {
    pub id: String,
    pub name: String,
}

/// One synced file as it was at its last sync.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    /// The Drive file id.
    pub id: String,
    /// The MD5 both sides had (lowercase hex).
    pub md5: String,
    /// Drive's `modifiedTime` then, Unix ms.
    pub modified: u64,
    pub size: u64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Data {
    #[serde(rename = "$schema", default)]
    schema: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    device_id: Option<String>,
    #[serde(default)]
    files: BTreeMap<String, Entry>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    changes_token: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    root: Option<RootFolder>,
    /// Anything else a newer version wrote.
    #[serde(flatten)]
    other: Map<String, Json>,
}

/// The `<console>/<hex>` part of a synced path that is a game's, else `None`.
fn game_folder(path: &str) -> Option<&str> {
    let mut parts = path.splitn(3, '/');
    let (console, hex, _) = (parts.next()?, parts.next()?, parts.next()?);
    GameKey::parse(&format!("{console}:{hex}")).ok()?;
    Some(&path[..console.len() + 1 + hex.len()])
}

/// The index of this device: a handle to the one copy of this run, cheap to clone. Every call
/// locks it only for its own duration (never across an `.await`).
#[derive(Clone)]
pub struct SyncIndex {
    shared: Arc<Shared>,
}

struct Shared {
    inner: Mutex<Inner>,
    /// Held while EmuDome's folder or a folder under it is looked for or made (the folder, its
    /// migration, the folders of a console or of a game): two operations on different games
    /// never make the same folder twice. Lookups and creations only, never a transfer.
    structure: Arc<tokio::sync::Mutex<()>>,
}

struct Inner {
    file: PathBuf,
    data: Data,
    /// Why the file could not be read, while it cannot: no write may replace it.
    read_failed: Option<(IoCause, String)>,
}

enum Read {
    Found(Data),
    Missing,
    Failed(IoCause, String),
}

impl SyncIndex {
    /// Opens `<dir>/index.json` (empty if missing).
    pub fn open(dir: &Path) -> Self {
        let mut inner = Inner {
            file: dir.join("index.json"),
            data: Data::default(),
            read_failed: None,
        };
        inner.read();
        Self {
            shared: Arc::new(Shared {
                inner: Mutex::new(inner),
                structure: Arc::new(tokio::sync::Mutex::new(())),
            }),
        }
    }

    fn inner(&self) -> MutexGuard<'_, Inner> {
        self.shared.inner.lock()
    }

    /// The gate of the folders' structure on Drive (see `Shared::structure`), owned so it can be
    /// waited for in steps.
    pub fn structure(&self) -> Arc<tokio::sync::Mutex<()>> {
        self.shared.structure.clone()
    }

    pub fn path(&self) -> PathBuf {
        self.inner().file.clone()
    }

    /// `Err(IndexReadFailed)` while the file cannot be read (tried again first): nothing may be
    /// decided from an index that is not the one on disk.
    pub fn readable(&self) -> Result<(), SyncError> {
        self.inner().readable()
    }

    /// The entry of `path`.
    pub fn get(&self, path: &str) -> Option<Entry> {
        self.inner().data.files.get(path).cloned()
    }

    /// Every entry under `prefix` (`gba/<hex>/`).
    pub fn under(&self, prefix: &str) -> Vec<(String, Entry)> {
        self.inner()
            .data
            .files
            .range(prefix.to_owned()..)
            .take_while(|(k, _)| k.starts_with(prefix))
            .map(|(k, v)| (k.clone(), v.clone()))
            .collect()
    }

    /// Records `path` as synced and writes the index.
    pub fn set(&self, path: &str, entry: Entry) -> Result<(), SyncError> {
        let mut inner = self.inner();
        inner.readable()?;
        let before = inner.data.files.insert(path.to_owned(), entry);
        inner.save().inspect_err(|_| {
            // What is in memory stays what is on disk.
            match before {
                Some(old) => inner.data.files.insert(path.to_owned(), old),
                None => inner.data.files.remove(path),
            };
        })
    }

    /// Forgets `path` and writes the index.
    pub fn remove(&self, path: &str) -> Result<(), SyncError> {
        let mut inner = self.inner();
        inner.readable()?;
        let Some(before) = inner.data.files.remove(path) else {
            return Ok(());
        };
        inner.save().inspect_err(|_| {
            inner.data.files.insert(path.to_owned(), before);
        })
    }

    /// Forgets every path of `paths` and writes the index once.
    pub fn remove_many(&self, paths: &[String]) -> Result<(), SyncError> {
        let mut inner = self.inner();
        inner.readable()?;
        let before: Vec<(String, Entry)> = paths
            .iter()
            .filter_map(|p| inner.data.files.remove(p).map(|e| (p.clone(), e)))
            .collect();
        if before.is_empty() {
            return Ok(());
        }
        inner.save().inspect_err(|_| {
            inner.data.files.extend(before);
        })
    }

    /// This device's id: made once (random) and kept.
    pub fn device_id(&self) -> Result<String, SyncError> {
        let mut inner = self.inner();
        inner.readable()?;
        if let Some(id) = &inner.data.device_id {
            return Ok(id.clone());
        }
        let id = crate::oauth::random_token(12).map_err(SyncError::local_other)?;
        inner.data.device_id = Some(id.clone());
        inner.save().inspect_err(|_| inner.data.device_id = None)?;
        Ok(id)
    }

    /// The `changes.list` page token of the last sync.
    pub fn changes_token(&self) -> Option<String> {
        self.inner().data.changes_token.clone()
    }

    pub fn set_changes_token(&self, token: &str) -> Result<(), SyncError> {
        let mut inner = self.inner();
        inner.readable()?;
        let before = inner.data.changes_token.replace(token.to_owned());
        inner
            .save()
            .inspect_err(|_| inner.data.changes_token = before)
    }

    /// EmuDome's folder on Drive as last found or chosen.
    pub fn root(&self) -> Option<RootFolder> {
        self.inner().data.root.clone()
    }

    /// Remembers `root` as EmuDome's folder. With `keep_base` false the entries and the changes
    /// token are forgotten in the same write: they describe another folder's files, and with no
    /// base two sides that differ are a conflict the user is asked about, never an overwrite.
    pub fn set_root(&self, root: RootFolder, keep_base: bool) -> Result<(), SyncError> {
        let mut inner = self.inner();
        inner.readable()?;
        if inner.data.root.as_ref() == Some(&root) && keep_base {
            return Ok(());
        }
        let before_root = inner.data.root.replace(root);
        let (before_files, before_token) = if keep_base {
            (None, None)
        } else {
            (
                Some(std::mem::take(&mut inner.data.files)),
                inner.data.changes_token.take(),
            )
        };
        inner.save().inspect_err(|_| {
            inner.data.root = before_root;
            if let Some(files) = before_files {
                inner.data.files = files;
                inner.data.changes_token = before_token;
            }
        })
    }

    /// Forgets the entries of every game (`<console>/<hex>/…`) in one write; the settings and the
    /// library lists keep theirs, and so do the root and the changes token. For saves that are
    /// other bytes than the ones synced (another folder of saves taken as it is): with no base,
    /// a side that differs from Drive is a conflict the user is asked about, never a push of
    /// older saves over newer ones. How many entries went.
    pub fn forget_games(&self) -> Result<usize, SyncError> {
        let mut inner = self.inner();
        inner.readable()?;
        let games: Vec<String> = inner
            .data
            .files
            .keys()
            .filter(|path| game_folder(path).is_some())
            .cloned()
            .collect();
        if games.is_empty() {
            return Ok(0);
        }
        let before: Vec<(String, Entry)> = games
            .iter()
            .filter_map(|p| inner.data.files.remove(p).map(|e| (p.clone(), e)))
            .collect();
        inner.save().inspect_err(|_| {
            inner.data.files.extend(before);
        })?;
        Ok(games.len())
    }

    /// Whether any file was ever synced from this device.
    pub fn has_entries(&self) -> bool {
        !self.inner().data.files.is_empty()
    }

    /// How many games have a file synced (a path `<console>/<hex>/…` whose first two parts are
    /// a game's key; the settings and the library lists are not games).
    pub fn synced_games(&self) -> u32 {
        let inner = self.inner();
        let games: BTreeSet<&str> = inner
            .data
            .files
            .keys()
            .filter_map(|path| game_folder(path))
            .collect();
        u32::try_from(games.len()).unwrap_or(u32::MAX)
    }
}

impl Inner {
    fn read(&mut self) {
        match read_data(&self.file) {
            Read::Found(data) => {
                self.data = data;
                self.read_failed = None;
            }
            Read::Missing => self.read_failed = None,
            Read::Failed(cause, detail) => {
                log::warn!(
                    "cloudIndexReadFailed: {}: {detail}; sync refused until it reads",
                    self.file.display()
                );
                self.read_failed = Some((cause, detail));
            }
        }
    }

    fn readable(&mut self) -> Result<(), SyncError> {
        if self.read_failed.is_some() {
            self.read();
        }
        match &self.read_failed {
            Some((cause, detail)) => Err(SyncError::IndexReadFailed(*cause, detail.clone())),
            None => Ok(()),
        }
    }

    /// Writes what is in memory, once the file is seen to be still readable
    /// (`emudome_core::check_readable`): one made unreadable since it was read (a permission
    /// taken away, a lock held elsewhere) is refused as a failed read, and read again first at
    /// the next change.
    fn save(&mut self) -> Result<(), SyncError> {
        if let Err(e) = emudome_core::check_readable(&self.file) {
            log::warn!(
                "cloudIndexReadFailed: {}: {e}; not written, sync refused until it reads",
                self.file.display()
            );
            let failed = (IoCause::of(&e), e.to_string());
            self.read_failed = Some(failed.clone());
            return Err(SyncError::IndexReadFailed(failed.0, failed.1));
        }
        self.data.schema = self.data.schema.max(SCHEMA_VERSION);
        let mut text = serde_json::to_vec_pretty(&self.data)
            .map_err(|e| SyncError::local_other(format!("sync index: {e}")))?;
        text.push(b'\n');
        emudome_core::write_atomic(&self.file, &text).map_err(|e| SyncError::local(&self.file, &e))
    }
}

fn read_data(path: &Path) -> Read {
    let text = match fs::read_to_string(path) {
        Ok(text) => text,
        Err(e)
            if e.kind() == std::io::ErrorKind::NotFound
                || e.kind() == std::io::ErrorKind::NotADirectory =>
        {
            return Read::Missing
        }
        Err(e) => return Read::Failed(IoCause::of(&e), e.to_string()),
    };
    match serde_json::from_str(&text) {
        Ok(data) => Read::Found(data),
        Err(e) => {
            let aside = path.with_extension("json.unreadable");
            log::warn!(
                "cloudIndexUnreadable: {}: {e}; moved to {}, starting empty",
                path.display(),
                aside.display()
            );
            match fs::rename(path, &aside) {
                Ok(()) => Read::Missing,
                Err(not_moved) => Read::Failed(
                    IoCause::of(&not_moved),
                    format!("not valid JSON ({e}) and not moved aside ({not_moved})"),
                ),
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use serde_json::{json, Value as Json};

    use super::{Entry, RootFolder, SyncIndex};
    use crate::test_http::TestDir;
    use crate::SyncError;

    fn entry(md5: &str) -> Entry {
        Entry {
            id: "id1".into(),
            md5: md5.into(),
            modified: 5,
            size: 3,
        }
    }

    fn on_disk(dir: &TestDir) -> Json {
        serde_json::from_slice(&fs::read(dir.path("sync/index.json")).unwrap()).unwrap()
    }

    #[test]
    fn keeps_entries_the_device_and_unknown_keys() {
        let dir = TestDir::new("index-keep");
        dir.write(
            "sync/index.json",
            br#"{ "$schema": 1, "future": [1], "files": {} }"#,
        );
        let index = SyncIndex::open(&dir.path("sync"));
        index.set("gba/1a/game.sav", entry("aa")).unwrap();
        let device = index.device_id().unwrap();
        assert_eq!(index.device_id().unwrap(), device, "made once");
        index.set_changes_token("42").unwrap();
        let json = on_disk(&dir);
        assert_eq!(json["$schema"], json!(1));
        assert_eq!(json["future"], json!([1]));
        assert_eq!(json["deviceId"], json!(device));
        assert_eq!(json["changesToken"], json!("42"));
        assert_eq!(
            json["files"]["gba/1a/game.sav"],
            json!({ "id": "id1", "md5": "aa", "modified": 5, "size": 3 })
        );
        let again = SyncIndex::open(&dir.path("sync"));
        assert_eq!(again.get("gba/1a/game.sav"), Some(entry("aa")));
        assert_eq!(again.changes_token().as_deref(), Some("42"));

        again.set("gba/1a/slot1.state", entry("bb")).unwrap();
        again.set("gba/1b/game.sav", entry("cc")).unwrap();
        let under: Vec<String> = again.under("gba/1a/").into_iter().map(|(k, _)| k).collect();
        assert_eq!(under, vec!["gba/1a/game.sav", "gba/1a/slot1.state"]);
        again.remove("gba/1a/game.sav").unwrap();
        assert_eq!(
            SyncIndex::open(&dir.path("sync")).get("gba/1a/game.sav"),
            None
        );
    }

    #[test]
    fn counts_the_games_synced_not_the_settings_or_the_lists() {
        let dir = TestDir::new("index-games");
        let index = SyncIndex::open(&dir.path("sync"));
        assert_eq!(index.synced_games(), 0);
        for path in [
            "gba/1a2b/game.sav",
            "gba/1a2b/slot1.state",
            "nds/3c4d/game.sav",
            "settings/global.json",
            "library/device.json",
            "gba/not-hex/game.sav",
        ] {
            index.set(path, entry("aa")).unwrap();
        }
        assert_eq!(index.synced_games(), 2);
    }

    #[test]
    fn forgetting_the_games_keeps_the_settings_the_lists_and_the_root() {
        let dir = TestDir::new("index-forget-games");
        let index = SyncIndex::open(&dir.path("sync"));
        assert_eq!(index.forget_games().unwrap(), 0, "nothing to write");
        assert!(!dir.path("sync/index.json").exists());
        for path in [
            "gba/1a2b/game.sav",
            "nds/3c4d/game.sav",
            "settings/global.json",
            "library/device.json",
        ] {
            index.set(path, entry("aa")).unwrap();
        }
        let root = RootFolder {
            id: "root1".into(),
            name: "EmuDome".into(),
        };
        index.set_root(root.clone(), true).unwrap();

        assert_eq!(index.forget_games().unwrap(), 2);

        assert_eq!(index.get("gba/1a2b/game.sav"), None);
        assert_eq!(index.synced_games(), 0);
        assert_eq!(index.get("settings/global.json"), Some(entry("aa")));
        assert_eq!(index.root(), Some(root));
        // On disk too: another handle reads the same.
        let again = SyncIndex::open(&dir.path("sync"));
        assert_eq!(again.get("nds/3c4d/game.sav"), None);
        assert_eq!(again.get("library/device.json"), Some(entry("aa")));
        assert!(on_disk(&dir)["files"].get("gba/1a2b/game.sav").is_none());
    }

    #[test]
    fn the_root_folder_is_kept_and_another_one_forgets_the_base() {
        let dir = TestDir::new("index-root");
        let index = SyncIndex::open(&dir.path("sync"));
        index.set("gba/1a/game.sav", entry("aa")).unwrap();
        index.set_changes_token("7").unwrap();
        let root = |id: &str, name: &str| RootFolder {
            id: id.into(),
            name: name.into(),
        };
        // The folder this device's base was made in: the base stays.
        index.set_root(root("r1", "EmuDome"), true).unwrap();
        assert_eq!(index.get("gba/1a/game.sav"), Some(entry("aa")));
        assert_eq!(
            on_disk(&dir)["root"],
            json!({ "id": "r1", "name": "EmuDome" })
        );
        // Another folder: the base and the changes token go in the same write.
        index.set_root(root("r2", "Giochi"), false).unwrap();
        assert!(!index.has_entries());
        assert_eq!(index.changes_token(), None);
        let again = SyncIndex::open(&dir.path("sync"));
        assert_eq!(again.root(), Some(root("r2", "Giochi")));
        assert_eq!(again.get("gba/1a/game.sav"), None);
    }

    #[test]
    fn an_index_that_is_not_json_is_moved_aside_and_starts_empty() {
        let dir = TestDir::new("index-garbage");
        dir.write("sync/index.json", b"{ not json");
        let index = SyncIndex::open(&dir.path("sync"));
        index.readable().unwrap();
        assert_eq!(index.get("x"), None);
        assert_eq!(
            fs::read(dir.path("sync/index.json.unreadable")).unwrap(),
            b"{ not json"
        );
        index.set("x", entry("aa")).unwrap();
    }

    #[test]
    fn an_index_that_cannot_be_read_is_never_written_over() {
        let dir = TestDir::new("index-unreadable");
        // A folder where the file should be: there, but not readable as a file.
        fs::create_dir_all(dir.path("sync/index.json/inside")).unwrap();
        let index = SyncIndex::open(&dir.path("sync"));
        assert!(matches!(
            index.set("x", entry("aa")),
            Err(SyncError::IndexReadFailed(..))
        ));
        assert!(matches!(
            index.device_id(),
            Err(SyncError::IndexReadFailed(..))
        ));
        assert!(dir.path("sync/index.json/inside").is_dir(), "untouched");
        // Once it reads again, writes work.
        fs::remove_dir_all(dir.path("sync/index.json")).unwrap();
        index.set("x", entry("aa")).unwrap();
        assert_eq!(on_disk(&dir)["files"]["x"]["md5"], json!("aa"));
    }

    #[test]
    fn an_index_made_unreadable_after_it_was_read_is_never_written_over() {
        // Trello #178: read at start, then made unreadable (a permission taken away, a lock held
        // elsewhere; here a folder in its place, which fails on every OS).
        let dir = TestDir::new("index-unreadable-later");
        let index = SyncIndex::open(&dir.path("sync"));
        index.set("a", entry("aa")).unwrap();
        let before = fs::read(dir.path("sync/index.json")).unwrap();
        fs::rename(dir.path("sync/index.json"), dir.path("sync/away.json")).unwrap();
        fs::create_dir_all(dir.path("sync/index.json/inside")).unwrap();
        assert!(matches!(
            index.set("b", entry("bb")),
            Err(SyncError::IndexReadFailed(..))
        ));
        assert!(dir.path("sync/index.json/inside").is_dir(), "untouched");
        // The file is back: the next change reads it first and keeps what it holds.
        fs::remove_dir_all(dir.path("sync/index.json")).unwrap();
        fs::rename(dir.path("sync/away.json"), dir.path("sync/index.json")).unwrap();
        assert_eq!(fs::read(dir.path("sync/index.json")).unwrap(), before);
        index.set("c", entry("cc")).unwrap();
        let disk = on_disk(&dir);
        assert_eq!(disk["files"]["a"]["md5"], json!("aa"));
        assert_eq!(disk["files"]["b"], Json::Null);
        assert_eq!(disk["files"]["c"]["md5"], json!("cc"));
    }

    #[test]
    fn a_failed_write_leaves_memory_as_the_disk() {
        let dir = TestDir::new("index-write-fails");
        let index = SyncIndex::open(&dir.path("sync"));
        index.set("a", entry("aa")).unwrap();
        // The folder becomes a file: the next write cannot happen.
        fs::remove_dir_all(dir.path("sync")).unwrap();
        fs::write(dir.path("sync"), b"").unwrap();
        assert!(matches!(
            index.set("b", entry("bb")),
            Err(SyncError::Local(..))
        ));
        assert_eq!(index.get("b"), None);
        assert_eq!(index.get("a"), Some(entry("aa")));
    }

    #[test]
    fn remove_many_forgets_the_paths_in_one_write_and_a_failed_write_keeps_them() {
        let dir = TestDir::new("index-remove-many");
        let index = SyncIndex::open(&dir.path("sync"));
        for p in ["a", "b", "c"] {
            index.set(p, entry("aa")).unwrap();
        }
        // A path the index never had is no change and writes nothing.
        index.remove_many(&["zz".to_owned()]).unwrap();
        index
            .remove_many(&["a".to_owned(), "b".to_owned()])
            .unwrap();
        assert_eq!(index.get("a"), None);
        assert_eq!(index.get("c"), Some(entry("aa")));
        assert_eq!(on_disk(&dir)["files"].as_object().unwrap().len(), 1);
        fs::remove_dir_all(dir.path("sync")).unwrap();
        fs::write(dir.path("sync"), b"").unwrap();
        assert!(index.remove_many(&["c".to_owned()]).is_err());
        assert_eq!(index.get("c"), Some(entry("aa")));
    }

    #[test]
    fn handles_share_one_copy_and_every_write_keeps_the_others_entries() {
        // Two operations on two games, each through its own handle, writing at the same time:
        // the file holds every entry of both, never one side's older copy.
        let dir = TestDir::new("index-shared");
        let index = SyncIndex::open(&dir.path("sync"));
        let workers: Vec<_> = ["gba/1a/", "gba/2b/"]
            .into_iter()
            .map(|game| {
                let mine = index.clone();
                std::thread::spawn(move || {
                    for n in 0..25 {
                        mine.set(&format!("{game}f{n}"), entry("aa")).unwrap();
                    }
                })
            })
            .collect();
        for worker in workers {
            worker.join().unwrap();
        }
        let disk = on_disk(&dir);
        assert_eq!(disk["files"].as_object().unwrap().len(), 50);
        assert_eq!(index.under("gba/1a/").len(), 25);
        assert_eq!(
            SyncIndex::open(&dir.path("sync")).under("gba/2b/").len(),
            25
        );
    }

    #[test]
    fn an_unreadable_index_refuses_every_handle_and_is_never_written_over() {
        let dir = TestDir::new("index-shared-unreadable");
        fs::create_dir_all(dir.path("sync/index.json/inside")).unwrap();
        let index = SyncIndex::open(&dir.path("sync"));
        let other = index.clone();
        for handle in [&index, &other] {
            assert!(matches!(
                handle.set("x", entry("aa")),
                Err(SyncError::IndexReadFailed(..))
            ));
        }
        assert!(dir.path("sync/index.json/inside").is_dir(), "untouched");
    }
}
