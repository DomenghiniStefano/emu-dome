//! Settings files on disk.
//!
//! Layout (two roots, given by the shell):
//! - synced root (`<app data>/settings`, the one Drive sync will carry):
//!   `global.json`, `console/<console>.json`, `game/<console>-<hex>.json` (the game's key,
//!   [`GameKey::file_stem`]);
//! - device file (`<app local data>/local-settings/device.json`, never synced): the values of the
//!   per-device entries, at every level: `{ "global": {..}, "console": { "gba": {..} },
//!   "game": { "<console>-<hex>": {..} } }`.
//!
//! Each file is a flat JSON object `key → value`. The whole object is kept in memory and
//! written back, so keys this version does not know (from a newer version, or from another
//! device) survive. Writes go through [`crate::write_atomic`] (temporary file, fsync, rename).
//!
//! Reading a file has three outcomes, kept apart so that a file is never lost:
//! - missing: the level is empty, and the first write creates the file;
//! - not valid JSON: the file is renamed to `<name>.json.unreadable` (kept for the user), the
//!   level starts empty and the next write creates a new file; if the rename fails, it is
//!   treated as below;
//! - not readable (permission denied, a folder in its place, an I/O error): nothing is cached,
//!   the level reads as empty (the defaults show) and every write to that file is refused with
//!   `settingsReadFailed` until a later read succeeds. The file is never written over.
//!
//! When each value was last changed («Modificate di recente», T01) lives in the same layer as the
//! value, under the reserved key [`CHANGED_KEY`]: `"$changed": { "<key>": <Unix ms> }`. So the
//! time travels with the value: synced with the synced files, kept on this device for the
//! per-device entries. A reset records its time too (the value went back to the weaker level).
//! Older versions see `$changed` as an unknown key and keep it.
//!
//! Every file says its layout's version under [`SCHEMA_KEY`] (`"$schema": 6`, written on each
//! save; a file without it is version 0). A file read with an older version goes through
//! [`migrate`] in memory before use (0 → 1 changes nothing: version 1 only adds the number;
//! 1 → 2 renames the touch controls' styles; 2 → 3 turns `cloud.sauto` into the sync's moments;
//! 3 → 4 changes nothing within one file; 4 → 5 moves `general.accent` to the Kit's swatches;
//! 5 → 6 drops the touchpad's keys, [`DROPPED_AT_6`], from every layer); a file from a newer version is used as it is, its
//! unknown keys kept and its number never lowered.
//!
//! Layout 4 is the device file's: the keys of [`DEVICE_KEYS_AT_4`] were synced up to layout 3
//! and are per device from it (Trello #196: a screen layout fits one screen). A device file below
//! layout 4 (or none at all) takes, once, the values this device's synced files hold for those
//! keys, each at its own level, with their change times (`Store::move_to_device`); only then is
//! it written as layout 4. The synced files are left as they are: older versions on other devices
//! still read them, and this version never reads a per-device key from a synced file. When a
//! synced file cannot be read nothing is moved, and the device file stays below layout 4 to try
//! again. A device first started with this version finds no synced values yet and moves nothing,
//! so what another device syncs later never becomes this one's.
//!
//! What is in memory follows the disk: before each use, a file whose modification time or size
//! changed since it was read (another process, sync, the user) is read again, so a change made
//! elsewhere is neither missed nor written over by the next save. Before a write the file is
//! read again in full whatever its stamp: a file made unreadable since (a permission taken away,
//! a lock held by another program) keeps its stamp, and is refused as above, never written over.

use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value as Json};

use super::{entry, ConsoleId, GameKey, Level};
use crate::{ErrorCode, IoCause};

/// One level's values as stored: `key → JSON value`, unknown keys included.
pub type Layer = Map<String, Json>;

/// The reserved key of a layer that holds `key → Unix ms of its last change`.
pub const CHANGED_KEY: &str = "$changed";

/// The reserved top-level key of every settings file: its layout's version.
pub const SCHEMA_KEY: &str = "$schema";

/// The layout this version writes.
pub const SCHEMA_VERSION: u64 = 6;

/// The device file's layout from which the keys of [`DEVICE_KEYS_AT_4`] live in it.
const DEVICE_KEYS_LAYOUT: u64 = 4;

/// The keys that were synced up to layout 3 and are per device from layout 4 (Trello #196): the
/// DS / 3DS screens, the picture's size and shape, the touch controls' look. Each one is per
/// device in the catalogue (`settings/tests.rs`). `touch.thapt` was per device already; it is
/// listed so that a value an older version may have left in a synced file is kept too.
pub const DEVICE_KEYS_AT_4: &[&str] = &[
    "screens.cycle",
    "screens.custom",
    "screens.ratio",
    "screens.gap",
    "screens.rot",
    "video.scale",
    "video.aspect",
    "touch.tskin",
    "touch.topac",
    "touch.thide",
    "touch.thapt",
];

/// The version a file's top-level object says (0 when it says none).
fn schema_of(top: &Layer) -> u64 {
    top.get(SCHEMA_KEY).and_then(Json::as_u64).unwrap_or(0)
}

/// The steps from each layout to the next: `MIGRATIONS[n]` turns layout `n` into `n + 1`. A
/// layout change adds its step here and raises [`SCHEMA_VERSION`].
const MIGRATIONS: [fn(&mut Layer); SCHEMA_VERSION as usize] = [
    layout_0_to_1,
    layout_1_to_2,
    layout_2_to_3,
    layout_3_to_4,
    layout_4_to_5,
    layout_5_to_6,
];

/// 0 → 1: the same layout; version 1 only adds `$schema`, written on the next save.
fn layout_0_to_1(_top: &mut Layer) {}

/// 1 → 2: the touch controls' styles (`touch.tskin`, owner 2026-11-22) became «Fumé» (`smoke`)
/// and «Contorno» (`outline`). «Solo contorni» (`outlines`) is read as `outline`; «Vetro» and
/// «Contrasto alto» (`glass`, `contrast`) go, so the default (`smoke`) shows. Any other value is
/// left as it is (the engine ignores it as invalid, a newer one included).
fn layout_1_to_2(top: &mut Layer) {
    const SKIN: &str = "touch.tskin";
    match top.get(SKIN).and_then(Json::as_str) {
        Some("outlines") => {
            top.insert(SKIN.to_owned(), Json::from("outline"));
        }
        Some("glass" | "contrast") => {
            top.remove(SKIN);
        }
        Some(_) | None => {}
    }
}

/// 2 → 3: the Drive sync's «when» was one choice, `cloud.sauto` (`game` / `manual`); it is one
/// switch per moment now (`cloud.spull`, `cloud.spush`, `cloud.speriod`, `cloud.sbg`,
/// `cloud.sstart`). `manual` (only «Sincronizza ora») is every moment off; `game` is their
/// defaults, so nothing is written for it. The old key goes either way, with its change time.
/// A moment already set in the file (a newer version wrote both) is left as it is.
fn layout_2_to_3(top: &mut Layer) {
    const AUTO: &str = "cloud.sauto";
    let manual = top.get(AUTO).and_then(Json::as_str) == Some("manual");
    top.remove(AUTO);
    let changed = match top.get_mut(CHANGED_KEY) {
        Some(Json::Object(changed)) => changed.remove(AUTO),
        Some(_) | None => None,
    };
    if !manual {
        return;
    }
    let off = [
        ("cloud.spull", Json::Bool(false)),
        ("cloud.spush", Json::Bool(false)),
        ("cloud.speriod", Json::from("off")),
        ("cloud.sbg", Json::Bool(false)),
        ("cloud.sstart", Json::Bool(false)),
    ];
    for (key, value) in off {
        if top.contains_key(key) {
            continue;
        }
        top.insert(key.to_owned(), value);
        if let (Some(at), Some(Json::Object(times))) = (&changed, top.get_mut(CHANGED_KEY)) {
            times.insert(key.to_owned(), at.clone());
        }
    }
}

/// 3 → 4: nothing within one file. The keys of [`DEVICE_KEYS_AT_4`] move from the synced files
/// into the device file, across files, by the store (`Store::move_to_device`).
fn layout_3_to_4(_top: &mut Layer) {}

/// 4 → 5: `general.accent`'s swatches became the Kit's five accents (DS v2.1, Trello #424); see
/// [`kit_accent`], which every read also applies.
fn layout_4_to_5(top: &mut Layer) {
    kit_accent(top);
}

/// The layout from which the keys of [`DROPPED_AT_6`] are gone.
const DROPPED_LAYOUT: u64 = 6;

/// The touchpad's keys (Trello #244), gone from the catalogue at layout 6 (the redesign dropped
/// the touchpad). Both were per device, so they live in the device file's layers.
const DROPPED_AT_6: [&str; 2] = ["touch.tfree", "touch.tbpad"];

/// 5 → 6: the keys of [`DROPPED_AT_6`] go, with their change times. In a synced file they can
/// only come from a hand edit; the device file's layers are handled by [`drop_from_device`].
fn layout_5_to_6(top: &mut Layer) {
    drop_keys(top);
}

/// Removes the keys of [`DROPPED_AT_6`] and their change times from one layer.
fn drop_keys(layer: &mut Layer) {
    for key in DROPPED_AT_6 {
        layer.remove(key);
        if let Some(Json::Object(changed)) = layer.get_mut(CHANGED_KEY) {
            changed.remove(key);
        }
    }
}

/// The device file's values live one level down (`global`, `console.<id>`, `game.<stem>`), out of
/// [`migrate`]'s reach: a device file below layout 6 loses the keys of [`DROPPED_AT_6`] in each.
/// In memory only; the file changes on its next save, like every migration.
fn drop_from_device(layers: &mut DeviceLayers) {
    if schema_of(&layers.other) >= DROPPED_LAYOUT {
        return;
    }
    drop_keys(&mut layers.global);
    for layer in layers.console.values_mut().chain(layers.game.values_mut()) {
        drop_keys(layer);
    }
}

/// Each earlier `general.accent` swatch read as the Kit's accent that took its place (violet,
/// blue, teal, pink; amber is the same), with its change time kept: the user's choice is the same.
/// Applied on every read, whatever the file's layout, because an older version on another device
/// still writes the earlier swatches into a synced file that already says layout 5. Idempotent.
/// Any other value is left as it is: the engine takes any `#rrggbb` (`is_colour`), and the
/// interface shows one that is not a Kit accent as amber (`design-system/lib/accent.ts`).
fn kit_accent(top: &mut Layer) {
    const ACCENT: &str = "general.accent";
    const MOVED: [(&str, &str); 4] = [
        ("#7152f7", "#705de3"),
        ("#2f7ae5", "#2470d9"),
        ("#1f9d8a", "#007f89"),
        ("#c2417a", "#bf4387"),
    ];
    let now = top
        .get(ACCENT)
        .and_then(Json::as_str)
        .map(str::to_ascii_lowercase);
    if let Some((_, to)) = MOVED.iter().find(|(from, _)| now.as_deref() == Some(*from)) {
        top.insert(ACCENT.to_owned(), Json::from(*to));
    }
}

/// Brings a file's top-level object read from an older layout to [`SCHEMA_VERSION`], in memory
/// (the file itself changes on its next save). A newer file is left as it is, but for
/// [`kit_accent`], which holds at every layout.
fn migrate(top: &mut Layer) {
    let from = usize::try_from(schema_of(top)).unwrap_or(usize::MAX);
    for step in MIGRATIONS.iter().skip(from) {
        step(top);
    }
    kit_accent(top);
}

/// Before a save: the file says the layout it is in (a newer file keeps its number).
fn stamp_schema(top: &mut Layer) {
    let version = schema_of(top).max(SCHEMA_VERSION);
    top.insert(SCHEMA_KEY.to_owned(), Json::from(version));
}

/// Before a save of the device file: as [`stamp_schema`], except that a device file the keys of
/// [`DEVICE_KEYS_AT_4`] were not moved into yet stays below layout 4, so the move is tried again.
fn stamp_device_schema(top: &mut Layer) {
    let schema = schema_of(top);
    let version = if schema >= DEVICE_KEYS_LAYOUT {
        schema.max(SCHEMA_VERSION)
    } else {
        schema.max(DEVICE_KEYS_LAYOUT - 1)
    };
    top.insert(SCHEMA_KEY.to_owned(), Json::from(version));
}

/// What a file looked like when it was read: a change of either means someone else wrote it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Stamp {
    modified: Option<SystemTime>,
    len: u64,
}

/// The file's stamp now; `None` when there is no file (or it cannot be looked at).
fn stamp(path: &Path) -> Option<Stamp> {
    let meta = fs::metadata(path).ok()?;
    Some(Stamp {
        modified: meta.modified().ok(),
        len: meta.len(),
    })
}

/// A file's content as read, and its stamp then.
#[derive(Clone, Debug)]
struct Cached<T> {
    value: T,
    stamp: Option<Stamp>,
}

/// Which file (or which part of the device file) a level lives in.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub enum FileId {
    Global,
    Console(ConsoleId),
    Game(GameKey),
}

/// The per-device values, by level.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
struct DeviceLayers {
    #[serde(default)]
    global: Layer,
    #[serde(default)]
    console: BTreeMap<String, Layer>,
    #[serde(default)]
    game: BTreeMap<String, Layer>,
    /// Anything else a newer version wrote.
    #[serde(flatten)]
    other: Layer,
}

impl DeviceLayers {
    fn layer(&self, file: &FileId) -> Option<&Layer> {
        match file {
            FileId::Global => Some(&self.global),
            FileId::Console(c) => self.console.get(c.id()),
            FileId::Game(g) => self.game.get(&g.file_stem()),
        }
    }

    fn layer_mut(&mut self, file: &FileId) -> &mut Layer {
        match file {
            FileId::Global => &mut self.global,
            FileId::Console(c) => self.console.entry(c.id().to_owned()).or_default(),
            FileId::Game(g) => self.game.entry(g.file_stem()).or_default(),
        }
    }
}

impl FileId {
    pub(super) fn level(&self) -> Level {
        match self {
            FileId::Global => Level::Global,
            FileId::Console(_) => Level::Console,
            FileId::Game(_) => Level::Game,
        }
    }
}

/// What [`merge_files`] made of two copies of one synced settings file.
#[derive(Debug)]
pub struct Merged {
    /// The merged file; `remote`'s own bytes when it holds nothing else.
    pub bytes: Vec<u8>,
    /// Some value of `local` is not in it: that file is worth keeping.
    pub local_overridden: bool,
}

/// Merges two copies of one synced settings file that both changed since `base`, the file as this
/// device last synced it, key by key: a key only one side changed takes that side (a removal
/// included), a key both changed takes `remote`'s (Drive's). With no base, `remote` wins on every
/// key it holds and `local`'s other keys are kept. Each key's time in [`CHANGED_KEY`] follows its
/// value. `None`: a side is not a JSON object, so there is nothing to merge.
pub fn merge_files(base: Option<&[u8]>, local: &[u8], remote: &[u8]) -> Option<Merged> {
    let read = |bytes: &[u8]| {
        let mut layer: Layer = serde_json::from_slice(bytes).ok()?;
        migrate(&mut layer);
        Some(layer)
    };
    let (here, there) = (read(local)?, read(remote)?);
    let base = base.and_then(read);
    let times = |layer: &Layer| changed_of(layer).into_iter().collect::<BTreeMap<_, _>>();
    let (here_at, there_at) = (times(&here), times(&there));
    let keys: BTreeSet<&String> = here
        .keys()
        .chain(there.keys())
        .filter(|k| *k != SCHEMA_KEY && *k != CHANGED_KEY)
        .chain(here_at.keys())
        .chain(there_at.keys())
        .collect();
    let mut out = Layer::new();
    let mut at = Layer::new();
    let mut local_overridden = false;
    for key in keys {
        let (mine, theirs) = (here.get(key), there.get(key));
        let chosen = match &base {
            Some(base) if base.get(key) == theirs => mine,
            Some(_) => theirs,
            None => theirs.or(mine),
        };
        local_overridden |= mine.is_some() && chosen != mine;
        let time = match (chosen == mine, chosen == theirs) {
            (true, true) => here_at.get(key).max(there_at.get(key)),
            (true, false) => here_at.get(key),
            (false, _) => there_at.get(key),
        };
        if let Some(value) = chosen {
            out.insert(key.clone(), value.clone());
        }
        if let Some(time) = time {
            at.insert(key.clone(), Json::from(*time));
        }
    }
    if !at.is_empty() {
        out.insert(CHANGED_KEY.to_owned(), Json::Object(at));
    }
    let schema = schema_of(&here).max(schema_of(&there));
    out.insert(SCHEMA_KEY.to_owned(), Json::from(schema));
    stamp_schema(&mut out);
    let bytes = if serde_json::from_slice::<Layer>(remote).is_ok_and(|r| r == out) {
        remote.to_vec()
    } else {
        let mut bytes = serde_json::to_vec_pretty(&out).ok()?;
        bytes.push(b'\n');
        bytes
    };
    Some(Merged {
        bytes,
        local_overridden,
    })
}

/// The setting keys whose value differs between two reads of one file (added, changed or
/// removed); the reserved `$` keys are not settings.
pub(super) fn changed_keys(old: &Layer, new: &Layer) -> Vec<String> {
    old.keys()
        .chain(new.keys().filter(|k| !old.contains_key(*k)))
        .filter(|key| !key.starts_with('$') && old.get(*key) != new.get(*key))
        .cloned()
        .collect()
}

/// The keys of `layer` the catalogue knows but does not accept at `level` (a hand edit, or a
/// newer version): their values are ignored when resolving. Unknown keys and the reserved ones
/// are not listed: they are kept silently.
pub(super) fn refused_keys(layer: &Layer, level: Level) -> Vec<&str> {
    layer
        .keys()
        .filter(|key| !key.starts_with('$'))
        .filter(|key| entry(key).is_some_and(|e| !e.levels.accepts(level)))
        .map(String::as_str)
        .collect()
}

/// Warns once per read about every key `layer` holds at a level its entry does not accept.
fn warn_refused(layer: &Layer, level: Level, path: &Path) {
    for key in refused_keys(layer, level) {
        log::warn!(
            "settingLevelRefused: {key} is stored at {level:?} in {}, which its entry does not accept: value ignored",
            path.display()
        );
    }
}

/// A change to apply: `value: None` removes the key. `at` (Unix ms) records when, for
/// «Modificate di recente»; `None` leaves the record as it is.
pub struct Change<'a> {
    pub key: &'a str,
    pub per_device: bool,
    pub value: Option<Json>,
    pub at: Option<u64>,
}

/// The settings files, loaded on first use and kept in memory.
pub struct Store {
    synced_dir: PathBuf,
    device_file: PathBuf,
    /// Layers read (or found missing), with their file's stamp then; a file that could not be
    /// read is never here.
    synced: HashMap<FileId, Cached<Layer>>,
    device: Option<Cached<DeviceLayers>>,
    /// Files whose last read failed: logged once until they read again.
    unreadable: HashSet<PathBuf>,
    /// Keys of the synced files read again with another value than the store had (a Drive
    /// pull, a hand edit), until [`Store::take_outside_changes`].
    outside: Vec<(FileId, String)>,
}

impl Store {
    pub fn new(synced_dir: PathBuf, device_file: PathBuf) -> Self {
        Self {
            synced_dir,
            device_file,
            synced: HashMap::new(),
            device: None,
            unreadable: HashSet::new(),
            outside: Vec::new(),
        }
    }

    /// The keys whose value changed in the synced files since the store read them, by file,
    /// each once: every file already read is looked at again (a file never read has no
    /// screen showing it). Drained.
    pub fn take_outside_changes(&mut self) -> Vec<(FileId, String)> {
        let files: Vec<FileId> = self.synced.keys().cloned().collect();
        for file in files {
            // A file that cannot be read is logged by the read and keeps nothing to compare.
            if self.synced_layer(&file).is_err() {
                continue;
            }
        }
        let mut out: Vec<(FileId, String)> = Vec::new();
        for change in std::mem::take(&mut self.outside) {
            if !out.contains(&change) {
                out.push(change);
            }
        }
        out
    }

    fn synced_path(&self, file: &FileId) -> PathBuf {
        match file {
            FileId::Global => self.synced_dir.join("global.json"),
            FileId::Console(c) => self
                .synced_dir
                .join("console")
                .join(format!("{}.json", c.id())),
            FileId::Game(g) => self
                .synced_dir
                .join("game")
                .join(format!("{}.json", g.file_stem())),
        }
    }

    /// Drops what was read: the next use reads the files again (after something outside the
    /// store moved them, the one-time game key migration).
    pub fn forget(&mut self) {
        self.synced.clear();
        self.device = None;
    }

    /// The stored JSON for `key` at `file`, from the device file when `per_device`.
    pub fn get(&mut self, file: &FileId, per_device: bool, key: &str) -> Option<Json> {
        if per_device {
            self.device_layers().ok()?.layer(file)?.get(key).cloned()
        } else {
            self.synced_layer(file).ok()?.get(key).cloned()
        }
    }

    /// Applies the changes to `file` and writes the touched files (synced and/or device).
    /// On a write error nothing changes in memory. Refused with `settingsReadFailed`, writing
    /// nothing, when a file it would write could not be read.
    pub fn apply(&mut self, file: &FileId, changes: &[Change<'_>]) -> Result<(), ErrorCode> {
        let (device_changes, synced_changes): (Vec<&Change<'_>>, Vec<&Change<'_>>) =
            changes.iter().partition(|c| c.per_device);
        // Both files are read before either is written: a refusal writes nothing at all. Read
        // again in full, whatever the cached copy's stamp says: a file that can no longer be read
        // (a permission taken away, a lock held elsewhere) keeps its modification time and size,
        // and must not be written over from memory. The files are small.
        if !synced_changes.is_empty() {
            self.synced.remove(file);
        }
        if !device_changes.is_empty() {
            self.device = None;
        }
        let synced = if synced_changes.is_empty() {
            None
        } else {
            Some(self.synced_layer(file)?.clone())
        };
        let device = if device_changes.is_empty() {
            None
        } else {
            Some(self.device_layers()?.clone())
        };
        if let Some(mut layer) = synced {
            apply_to(&mut layer, &synced_changes);
            stamp_schema(&mut layer);
            let path = self.synced_path(file);
            write_json(&path, &layer)?;
            let stamp = stamp(&path);
            self.synced.insert(
                file.clone(),
                Cached {
                    value: layer,
                    stamp,
                },
            );
        }
        if let Some(mut layers) = device {
            apply_to(layers.layer_mut(file), &device_changes);
            stamp_device_schema(&mut layers.other);
            write_json(&self.device_file, &layers)?;
            self.device = Some(Cached {
                value: layers,
                stamp: stamp(&self.device_file),
            });
        }
        Ok(())
    }

    /// When each key of `file` was last changed (synced and per-device values together).
    pub fn changed_in(&mut self, file: &FileId) -> Vec<(String, u64)> {
        let mut out = self.synced_layer(file).map(changed_of).unwrap_or_default();
        if let Some(layer) = self.device_layers().ok().and_then(|d| d.layer(file)) {
            out.extend(changed_of(layer));
        }
        out
    }

    /// The games that have a settings file, or per-device values on this device.
    pub fn game_ids(&mut self) -> Vec<GameKey> {
        let mut ids: Vec<GameKey> = Vec::new();
        let dir = self.synced_dir.join("game");
        match fs::read_dir(&dir) {
            Ok(entries) => {
                for entry in entries.flatten() {
                    let path = entry.path();
                    if path.extension().is_some_and(|e| e == "json") {
                        if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                            if let Some(id) = GameKey::from_file_stem(stem) {
                                ids.push(id);
                            }
                        }
                    }
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => log::warn!("settingsReadFailed: {}: {e}", dir.display()),
        }
        let device_games: Vec<String> = self
            .device_layers()
            .map(|d| d.game.keys().cloned().collect())
            .unwrap_or_default();
        for key in device_games {
            if let Some(id) = GameKey::from_file_stem(&key) {
                if !ids.contains(&id) {
                    ids.push(id);
                }
            }
        }
        ids.sort();
        ids
    }

    /// The layer of `file`, read on first use and again whenever the file changed on disk since.
    /// A file that cannot be read is not cached: the next call reads it again.
    fn synced_layer(&mut self, file: &FileId) -> Result<&Layer, ErrorCode> {
        let path = self.synced_path(file);
        // Taken before reading: a change while it is read shows at the next use.
        let now = stamp(&path);
        if self.synced.get(file).is_none_or(|c| c.stamp != now) {
            let layer = match self.read::<Layer>(&path) {
                Ok(mut layer) => {
                    migrate(&mut layer);
                    warn_refused(&layer, file.level(), &path);
                    // Changed on disk behind the store's back (a Drive pull, a hand edit).
                    if let Some(old) = self.synced.get(file) {
                        for key in changed_keys(&old.value, &layer) {
                            self.outside.push((file.clone(), key));
                        }
                    }
                    layer
                }
                Err(e) => {
                    self.synced.remove(file);
                    return Err(e);
                }
            };
            self.synced.insert(
                file.clone(),
                Cached {
                    value: layer,
                    stamp: now,
                },
            );
        }
        Ok(&self
            .synced
            .entry(file.clone())
            .or_insert_with(|| Cached {
                value: Layer::new(),
                stamp: None,
            })
            .value)
    }

    /// The per-device layers, read on first use and again when the file changed; not cached when
    /// unreadable, as above.
    fn device_layers(&mut self) -> Result<&DeviceLayers, ErrorCode> {
        let path = self.device_file.clone();
        let now = stamp(&path);
        if self.device.as_ref().is_none_or(|c| c.stamp != now) {
            let mut now = now;
            let layers = match self.read::<DeviceLayers>(&path) {
                Ok(mut layers) => {
                    drop_from_device(&mut layers);
                    migrate(&mut layers.other);
                    warn_refused(&layers.global, Level::Global, &path);
                    for layer in layers.console.values() {
                        warn_refused(layer, Level::Console, &path);
                    }
                    for layer in layers.game.values() {
                        warn_refused(layer, Level::Game, &path);
                    }
                    if schema_of(&layers.other) < DEVICE_KEYS_LAYOUT
                        && self.move_to_device(&mut layers)
                    {
                        // Written by the move: the stamp it has now.
                        now = stamp(&path);
                    }
                    layers
                }
                Err(e) => {
                    self.device = None;
                    return Err(e);
                }
            };
            self.device = Some(Cached {
                value: layers,
                stamp: now,
            });
        }
        Ok(&self
            .device
            .get_or_insert_with(|| Cached {
                value: DeviceLayers::default(),
                stamp: None,
            })
            .value)
    }

    /// Once per device (layout 4, the module comment): the values the synced files hold for the
    /// keys of [`DEVICE_KEYS_AT_4`] copied into `layers` at the same level, with their change
    /// times, and the device file written as layout 4, even with nothing to move (so a later
    /// pull of another device's values is never taken for this one's). A value the device file
    /// has already is kept. Every synced file is read first: one that cannot be read, or a game
    /// folder that cannot be listed, moves and writes nothing, and so does a failed write; the
    /// next read of the device file tries again. The synced files are only read. True when the
    /// device file was written.
    fn move_to_device(&mut self, layers: &mut DeviceLayers) -> bool {
        let Some(found) = self.synced_values_to_move() else {
            return false;
        };
        let mut moved = layers.clone();
        let mut count = 0usize;
        for (place, layer) in found {
            let times = match layer.get(CHANGED_KEY) {
                Some(Json::Object(times)) => times.clone(),
                Some(_) | None => Map::new(),
            };
            for key in DEVICE_KEYS_AT_4 {
                let Some(value) = layer.get(*key) else {
                    continue;
                };
                let target = match &place {
                    Place::Global => &mut moved.global,
                    Place::Console(id) => moved.console.entry(id.clone()).or_default(),
                    Place::Game(stem) => moved.game.entry(stem.clone()).or_default(),
                };
                if target.contains_key(*key) {
                    continue;
                }
                target.insert((*key).to_owned(), value.clone());
                count += 1;
                if let Some(at) = times.get(*key) {
                    let record = target
                        .entry(CHANGED_KEY.to_owned())
                        .or_insert_with(|| Json::Object(Map::new()));
                    if !record.is_object() {
                        *record = Json::Object(Map::new());
                    }
                    if let Json::Object(record) = record {
                        record
                            .entry((*key).to_owned())
                            .or_insert_with(|| at.clone());
                    }
                }
            }
        }
        let version = schema_of(&moved.other).max(SCHEMA_VERSION);
        moved
            .other
            .insert(SCHEMA_KEY.to_owned(), Json::from(version));
        // A failed write is logged by `write_json`; the move is tried again at the next read.
        if write_json(&self.device_file, &moved).is_err() {
            return false;
        }
        log::info!(
            "settings: {count} values moved from the synced files into {} (layout {DEVICE_KEYS_LAYOUT})",
            self.device_file.display()
        );
        *layers = moved;
        true
    }

    /// Every synced file's layer (migrated in memory) and where its values go in the device
    /// file; `None` when one cannot be read or the game folder cannot be listed (logged).
    fn synced_values_to_move(&mut self) -> Option<Vec<(Place, Layer)>> {
        let mut files = vec![(Place::Global, self.synced_path(&FileId::Global))];
        for console in ConsoleId::ALL {
            files.push((
                Place::Console(console.id().to_owned()),
                self.synced_path(&FileId::Console(console)),
            ));
        }
        let games = self.synced_dir.join("game");
        let not_listed = |e: std::io::Error| {
            log::warn!(
                "settingsReadFailed: {}: {e}; per-device values not moved yet",
                games.display()
            );
        };
        match fs::read_dir(&games) {
            Ok(entries) => {
                for entry in entries {
                    let path = match entry {
                        Ok(entry) => entry.path(),
                        Err(e) => {
                            not_listed(e);
                            return None;
                        }
                    };
                    if path.extension().is_none_or(|e| e != "json") || path.is_dir() {
                        continue;
                    }
                    // Every game file, the old `path-…` ones included: the game key migration
                    // renames those in the device file as well.
                    if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                        files.push((Place::Game(stem.to_owned()), path.clone()));
                    }
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => {
                not_listed(e);
                return None;
            }
        }
        let mut found = Vec::with_capacity(files.len());
        for (place, path) in files {
            // An unreadable file is logged by `read`; nothing moves until every file reads.
            let mut layer = self.read::<Layer>(&path).ok()?;
            migrate(&mut layer);
            found.push((place, layer));
        }
        Some(found)
    }

    /// Reads a file: missing (or moved aside) gives the default; unreadable gives
    /// `settingsReadFailed`, logged once until the file reads again.
    fn read<T>(&mut self, path: &Path) -> Result<T, ErrorCode>
    where
        T: for<'de> Deserialize<'de> + Default,
    {
        match read_json(path) {
            Read::Found(value) => {
                self.unreadable.remove(path);
                Ok(value)
            }
            Read::Missing => {
                self.unreadable.remove(path);
                Ok(T::default())
            }
            Read::Failed { cause, detail } => {
                if self.unreadable.insert(path.to_path_buf()) {
                    log::warn!(
                        "settingsReadFailed: {}: {detail}; writes to it are refused until it reads",
                        path.display()
                    );
                }
                Err(ErrorCode::SettingsReadFailed { cause })
            }
        }
    }
}

/// Where a synced file's values go in the device file: the level, by its name there.
enum Place {
    Global,
    Console(String),
    Game(String),
}

/// What reading a settings file gave.
enum Read<T> {
    Found(T),
    /// No file (or a file that was not JSON, now moved aside).
    Missing,
    /// The file is there but could not be read: never to be written over. `detail` (the OS's
    /// text) for the log.
    Failed {
        cause: IoCause,
        detail: String,
    },
}

fn apply_to(layer: &mut Layer, changes: &[&Change<'_>]) {
    for change in changes {
        match &change.value {
            Some(v) => {
                layer.insert(change.key.to_owned(), v.clone());
            }
            None => {
                layer.remove(change.key);
            }
        }
        if let Some(at) = change.at {
            let times = layer
                .entry(CHANGED_KEY.to_owned())
                .or_insert_with(|| Json::Object(Map::new()));
            if !times.is_object() {
                // Something else under the reserved key: replaced, it can only be ours.
                *times = Json::Object(Map::new());
            }
            if let Json::Object(map) = times {
                map.insert(change.key.to_owned(), Json::from(at));
            }
        }
    }
}

/// The `$changed` record of a layer; malformed items are skipped.
fn changed_of(layer: &Layer) -> Vec<(String, u64)> {
    match layer.get(CHANGED_KEY) {
        Some(Json::Object(map)) => map
            .iter()
            .filter_map(|(key, at)| at.as_u64().map(|at| (key.clone(), at)))
            .collect(),
        Some(_) | None => Vec::new(),
    }
}

/// Reads a JSON file (the three outcomes of the module comment).
fn read_json<T: for<'de> Deserialize<'de>>(path: &Path) -> Read<T> {
    let text = match crate::atomic::read_text(path) {
        Ok(text) => text,
        // A file in place of one of its folders: no file can be there either.
        Err(e)
            if e.kind() == std::io::ErrorKind::NotFound
                || e.kind() == std::io::ErrorKind::NotADirectory =>
        {
            return Read::Missing
        }
        Err(e) => {
            return Read::Failed {
                cause: IoCause::of(&e),
                detail: e.to_string(),
            }
        }
    };
    match serde_json::from_str(&text) {
        Ok(value) => Read::Found(value),
        Err(e) => {
            let aside = path.with_extension("json.unreadable");
            log::warn!(
                "settingsFileUnreadable: {}: {e}; moved to {}, starting empty",
                path.display(),
                aside.display()
            );
            match fs::rename(path, &aside) {
                Ok(()) => Read::Missing,
                Err(not_moved) => Read::Failed {
                    cause: IoCause::of(&not_moved),
                    detail: format!("not valid JSON ({e}) and not moved aside ({not_moved})"),
                },
            }
        }
    }
}

/// Writes `value` as pretty JSON, atomically.
fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), ErrorCode> {
    let mut bytes = serde_json::to_vec_pretty(value)
        .map_err(|e| write_failed(IoCause::Other, &format!("{}: {e}", path.display())))?;
    bytes.push(b'\n');
    crate::write_atomic(path, &bytes)
        .map_err(|e| write_failed(IoCause::of(&e), &format!("{}: {e}", path.display())))
}

/// `settingsWriteFailed` for `cause`; the technical `detail` goes to the log only.
pub(crate) fn write_failed(cause: IoCause, detail: &dyn std::fmt::Display) -> ErrorCode {
    log::warn!("settingsWriteFailed: {detail}");
    ErrorCode::SettingsWriteFailed { cause }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{merge_files, Change, FileId, Store, SCHEMA_VERSION};
    use crate::settings::test_dir::TestDir;
    use crate::settings::{ConsoleId, GameKey};

    fn store(dir: &TestDir) -> Store {
        Store::new(dir.path("synced"), dir.path("local/device.json"))
    }

    fn set(key: &str, per_device: bool, value: serde_json::Value) -> Change<'_> {
        Change {
            key,
            per_device,
            value: Some(value),
            at: None,
        }
    }

    #[test]
    fn round_trip_through_the_files() {
        let dir = TestDir::new("store-round-trip");
        let game = FileId::Game(GameKey::parse("gba:7e57").unwrap());
        let console = FileId::Console(ConsoleId::Gba);
        {
            let mut s = store(&dir);
            s.apply(&FileId::Global, &[set("video.scale", false, json!("fill"))])
                .unwrap();
            s.apply(&console, &[set("video.vsync", true, json!(false))])
                .unwrap();
            s.apply(&game, &[set("audio.vol", false, json!(55))])
                .unwrap();
        }
        let mut s = store(&dir);
        assert_eq!(
            s.get(&FileId::Global, false, "video.scale"),
            Some(json!("fill"))
        );
        assert_eq!(s.get(&console, true, "video.vsync"), Some(json!(false)));
        assert_eq!(s.get(&console, false, "video.vsync"), None);
        assert_eq!(s.get(&game, false, "audio.vol"), Some(json!(55)));
    }

    #[test]
    fn unknown_keys_survive_a_write() {
        let dir = TestDir::new("store-unknown-keys");
        dir.write(
            "synced/global.json",
            r#"{ "future.thing": [1, 2], "video.scale": "fit" }"#,
        );
        dir.write(
            "local/device.json",
            r#"{ "global": { "future.local": true }, "version": 9 }"#,
        );
        let mut s = store(&dir);
        s.apply(
            &FileId::Global,
            &[
                set("video.scale", false, json!("fill")),
                set("video.vsync", true, json!(false)),
            ],
        )
        .unwrap();
        let synced: serde_json::Value =
            serde_json::from_str(&dir.read("synced/global.json")).unwrap();
        assert_eq!(
            synced,
            json!({ "$schema": SCHEMA_VERSION, "future.thing": [1, 2], "video.scale": "fill" })
        );
        let device: serde_json::Value =
            serde_json::from_str(&dir.read("local/device.json")).unwrap();
        assert_eq!(device["global"]["future.local"], json!(true));
        assert_eq!(device["global"]["video.vsync"], json!(false));
        assert_eq!(device["version"], json!(9));
        assert_eq!(device["$schema"], json!(SCHEMA_VERSION));
    }

    fn json_of(dir: &TestDir, rel: &str) -> serde_json::Value {
        serde_json::from_str(&dir.read(rel)).unwrap()
    }

    #[test]
    fn every_save_says_its_layout_and_a_file_without_one_reads_as_layout_0() {
        let dir = TestDir::new("store-schema");
        // Written before #81: no `$schema`.
        dir.write("synced/global.json", r#"{ "video.scale": "fit" }"#);
        let mut s = store(&dir);
        assert_eq!(
            s.get(&FileId::Global, false, "video.scale"),
            Some(json!("fit"))
        );
        // Reading changes nothing on disk...
        assert_eq!(json_of(&dir, "synced/global.json").get("$schema"), None);
        // ...the next save writes the layout.
        s.apply(&FileId::Global, &[set("audio.vol", false, json!(50))])
            .unwrap();
        assert_eq!(
            json_of(&dir, "synced/global.json")["$schema"],
            json!(SCHEMA_VERSION)
        );
        assert_eq!(
            json_of(&dir, "synced/global.json")["video.scale"],
            json!("fit")
        );
    }

    #[test]
    fn a_newer_layout_keeps_its_number_and_its_keys() {
        let dir = TestDir::new("store-schema-newer");
        dir.write(
            "synced/global.json",
            r#"{ "$schema": 7, "future.thing": { "deep": true }, "video.scale": "fit" }"#,
        );
        let mut s = store(&dir);
        s.apply(&FileId::Global, &[set("video.scale", false, json!("fill"))])
            .unwrap();
        assert_eq!(
            json_of(&dir, "synced/global.json"),
            json!({ "$schema": 7, "future.thing": { "deep": true }, "video.scale": "fill" })
        );
    }

    #[test]
    fn layout_2_reads_the_old_touch_styles_as_the_new_ones() {
        // «Solo contorni» becomes «Contorno»; «Vetro» and «Contrasto alto» go (the default,
        // «Fumé», shows); a value of layout 2 or one nobody knows is left alone.
        for (old, new) in [
            (json!("outlines"), Some(json!("outline"))),
            (json!("glass"), None),
            (json!("contrast"), None),
            (json!("outline"), Some(json!("outline"))),
            (json!("smoke"), Some(json!("smoke"))),
            (json!("future"), Some(json!("future"))),
        ] {
            for schema in [None, Some(1)] {
                let dir = TestDir::new("store-touch-skin");
                let mut file = json!({ "touch.tskin": old, "audio.vol": 40 });
                if let Some(n) = schema {
                    file["$schema"] = json!(n);
                }
                dir.write("synced/global.json", &file.to_string());
                let mut s = store(&dir);
                assert_eq!(
                    s.get(&FileId::Global, false, "touch.tskin"),
                    new,
                    "{old} at {schema:?}"
                );
                assert_eq!(s.get(&FileId::Global, false, "audio.vol"), Some(json!(40)));
                // Reading changes nothing on disk; the next save writes the new value.
                assert_eq!(json_of(&dir, "synced/global.json")["touch.tskin"], old);
                s.apply(&FileId::Global, &[set("audio.vol", false, json!(50))])
                    .unwrap();
                let saved = json_of(&dir, "synced/global.json");
                assert_eq!(saved.get("touch.tskin").cloned(), new);
                assert_eq!(saved["$schema"], json!(SCHEMA_VERSION));
            }
        }
    }

    #[test]
    fn a_layout_2_file_is_not_migrated_again() {
        // An older version wrote «Solo contorni» into a file already at layout 2 (it keeps the
        // newer number): the value stays as it is, and the engine ignores it as invalid.
        let dir = TestDir::new("store-touch-skin-2");
        dir.write(
            "synced/global.json",
            r#"{ "$schema": 2, "touch.tskin": "outlines" }"#,
        );
        let mut s = store(&dir);
        assert_eq!(
            s.get(&FileId::Global, false, "touch.tskin"),
            Some(json!("outlines"))
        );
    }

    #[test]
    fn layout_4_moves_the_accent_to_the_kit_swatches() {
        // Each earlier swatch becomes the Kit's accent that took its place (any case), amber and
        // anything else stay; the change time is kept.
        let cases = [
            ("#7152f7", "#705de3"),
            ("#2F7AE5", "#2470d9"),
            ("#1f9d8a", "#007f89"),
            ("#c2417a", "#bf4387"),
            ("#faa40f", "#faa40f"),
            ("#123456", "#123456"),
        ];
        for (old, new) in cases {
            let dir = TestDir::new("store-accent");
            let file = json!({
                "$schema": 4, "general.accent": old, "$changed": { "general.accent": 1234 }
            });
            dir.write("synced/global.json", &file.to_string());
            let mut s = store(&dir);
            assert_eq!(
                s.get(&FileId::Global, false, "general.accent"),
                Some(json!(new)),
                "{old}"
            );
            s.apply(&FileId::Global, &[set("audio.vol", false, json!(50))])
                .unwrap();
            let saved = json_of(&dir, "synced/global.json");
            assert_eq!(saved["general.accent"], json!(new));
            assert_eq!(saved["$changed"]["general.accent"], json!(1234));
            assert_eq!(saved["$schema"], json!(SCHEMA_VERSION));
        }
    }

    #[test]
    fn an_old_swatch_in_a_layout_5_file_is_read_as_the_kit_accent() {
        // An older version on another device synced its swatch back into a file at layout 5.
        let dir = TestDir::new("store-accent-5");
        dir.write(
            "synced/global.json",
            r##"{ "$schema": 5, "general.accent": "#2f7ae5" }"##,
        );
        let mut s = store(&dir);
        assert_eq!(
            s.get(&FileId::Global, false, "general.accent"),
            Some(json!("#2470d9"))
        );
    }

    #[test]
    fn layout_3_reads_the_old_automatic_sync_as_one_switch_per_moment() {
        // `manual`: every moment off, with the old key's change time; `game` (the default):
        // nothing written, the moments keep their defaults. The old key goes either way.
        let moments = [
            ("cloud.spull", json!(false)),
            ("cloud.spush", json!(false)),
            ("cloud.speriod", json!("off")),
            ("cloud.sbg", json!(false)),
            ("cloud.sstart", json!(false)),
        ];
        for (old, manual) in [("manual", true), ("game", false)] {
            let dir = TestDir::new("store-cloud-auto");
            let file = json!({
                "$schema": 2, "cloud.sauto": old, "audio.vol": 40,
                "$changed": { "cloud.sauto": 1234 }
            });
            dir.write("synced/global.json", &file.to_string());
            let mut s = store(&dir);
            assert_eq!(s.get(&FileId::Global, false, "cloud.sauto"), None);
            for (key, off) in &moments {
                let want = manual.then(|| off.clone());
                assert_eq!(s.get(&FileId::Global, false, key), want, "{old}: {key}");
            }
            s.apply(&FileId::Global, &[set("audio.vol", false, json!(50))])
                .unwrap();
            let saved = json_of(&dir, "synced/global.json");
            assert_eq!(saved.get("cloud.sauto"), None);
            assert_eq!(saved["$changed"].get("cloud.sauto"), None);
            assert_eq!(saved["$schema"], json!(SCHEMA_VERSION));
            if manual {
                assert_eq!(saved["cloud.speriod"], json!("off"));
                assert_eq!(saved["$changed"]["cloud.spull"], json!(1234));
            } else {
                assert_eq!(saved.get("cloud.spull"), None);
            }
        }
        // A moment a newer version already wrote is kept as it is.
        let dir = TestDir::new("store-cloud-auto-kept");
        dir.write(
            "synced/global.json",
            r#"{ "$schema": 2, "cloud.sauto": "manual", "cloud.spull": true }"#,
        );
        let mut s = store(&dir);
        assert_eq!(
            s.get(&FileId::Global, false, "cloud.spull"),
            Some(json!(true))
        );
        assert_eq!(
            s.get(&FileId::Global, false, "cloud.spush"),
            Some(json!(false))
        );
    }

    #[test]
    fn layout_5_drops_the_touchpad_keys_and_keeps_every_other_value() {
        // The touchpad (`touch.tfree`, `touch.tbpad`) left the catalogue at layout 6: a file of
        // layout 5 that holds them loads, keeps its other values and change times, and loses them
        // only on its next save (the atomic write), never by being read.
        let dir = TestDir::new("store-touchpad-gone");
        let game = FileId::Game(GameKey::parse("nds:7e57").unwrap());
        let device = json!({
            "$schema": 5,
            "global": {
                "touch.tfree": false, "touch.topac": 40,
                "$changed": { "touch.tfree": 1, "touch.topac": 2 }
            },
            "console": { "gba": { "touch.tfree": true, "video.scale": "fill" } },
            "game": { "nds-7e57": { "touch.tbpad": true, "touch.tskin": "outline" } },
            "future.thing": 1
        });
        dir.write("local/device.json", &device.to_string());
        dir.write(
            "synced/global.json",
            r#"{ "$schema": 5, "touch.tfree": false, "audio.vol": 40 }"#,
        );
        let before = dir.read("local/device.json");
        let mut s = store(&dir);
        let gba = FileId::Console(ConsoleId::Gba);
        assert_eq!(s.get(&FileId::Global, true, "touch.tfree"), None);
        assert_eq!(s.get(&FileId::Global, false, "touch.tfree"), None);
        assert_eq!(s.get(&gba, true, "touch.tfree"), None);
        assert_eq!(s.get(&game, true, "touch.tbpad"), None);
        assert_eq!(s.get(&FileId::Global, true, "touch.topac"), Some(json!(40)));
        assert_eq!(s.get(&gba, true, "video.scale"), Some(json!("fill")));
        assert_eq!(s.get(&game, true, "touch.tskin"), Some(json!("outline")));
        assert_eq!(s.get(&FileId::Global, false, "audio.vol"), Some(json!(40)));
        assert_eq!(dir.read("local/device.json"), before);
        s.apply(&FileId::Global, &[set("touch.thide", true, json!("5s"))])
            .unwrap();
        s.apply(&FileId::Global, &[set("audio.vol", false, json!(50))])
            .unwrap();
        let saved = json_of(&dir, "local/device.json");
        assert_eq!(saved["$schema"], json!(SCHEMA_VERSION));
        assert_eq!(
            saved["global"],
            json!({
                "touch.topac": 40, "touch.thide": "5s",
                "$changed": saved["global"]["$changed"].clone()
            })
        );
        assert_eq!(saved["global"]["$changed"].get("touch.tfree"), None);
        assert_eq!(saved["global"]["$changed"]["touch.topac"], json!(2));
        assert_eq!(saved["console"]["gba"], json!({ "video.scale": "fill" }));
        assert_eq!(
            saved["game"]["nds-7e57"],
            json!({ "touch.tskin": "outline" })
        );
        assert_eq!(saved["future.thing"], json!(1));
        let synced = json_of(&dir, "synced/global.json");
        assert_eq!(synced.get("touch.tfree"), None);
        assert_eq!(synced["$schema"], json!(SCHEMA_VERSION));
    }

    #[test]
    fn a_file_changed_on_disk_is_read_again_and_never_written_over() {
        let dir = TestDir::new("store-mtime");
        let mut s = store(&dir);
        s.apply(
            &FileId::Global,
            &[Change {
                key: "video.scale",
                per_device: false,
                value: Some(json!("fit")),
                at: Some(1_000),
            }],
        )
        .unwrap();
        // Another process (sync, another window) writes the file: a new key, a new value, its
        // own `$changed` record.
        dir.write(
            "synced/global.json",
            r#"{ "$schema": 1, "video.scale": "stretch", "audio.vol": 30,
                 "$changed": { "video.scale": 2000, "audio.vol": 2000 } }"#,
        );
        assert_eq!(
            s.get(&FileId::Global, false, "video.scale"),
            Some(json!("stretch"))
        );
        // A save now starts from what is on disk: the other process's values stay.
        s.apply(
            &FileId::Global,
            &[Change {
                key: "video.vsync",
                per_device: false,
                value: Some(json!(false)),
                at: Some(3_000),
            }],
        )
        .unwrap();
        let file = json_of(&dir, "synced/global.json");
        assert_eq!(file["video.scale"], json!("stretch"));
        assert_eq!(file["audio.vol"], json!(30));
        assert_eq!(file["video.vsync"], json!(false));
        assert_eq!(
            file["$changed"],
            json!({ "video.scale": 2000, "audio.vol": 2000, "video.vsync": 3000 })
        );
    }

    #[test]
    fn the_device_file_changed_on_disk_is_read_again_too() {
        let dir = TestDir::new("store-mtime-device");
        let mut s = store(&dir);
        s.apply(&FileId::Global, &[set("video.vsync", true, json!(false))])
            .unwrap();
        assert_eq!(
            s.get(&FileId::Global, true, "video.vsync"),
            Some(json!(false))
        );
        dir.write(
            "local/device.json",
            r#"{ "$schema": 1, "global": { "video.vsync": true, "video.api": "vulkan" } }"#,
        );
        assert_eq!(
            s.get(&FileId::Global, true, "video.vsync"),
            Some(json!(true))
        );
        assert_eq!(
            s.get(&FileId::Global, true, "video.api"),
            Some(json!("vulkan"))
        );
    }

    #[test]
    fn removing_a_key_writes_it_out() {
        let dir = TestDir::new("store-remove");
        let mut s = store(&dir);
        s.apply(&FileId::Global, &[set("video.scale", false, json!("fill"))])
            .unwrap();
        s.apply(
            &FileId::Global,
            &[Change {
                key: "video.scale",
                per_device: false,
                value: None,
                at: None,
            }],
        )
        .unwrap();
        assert_eq!(store(&dir).get(&FileId::Global, false, "video.scale"), None);
    }

    #[test]
    fn an_unreadable_file_is_moved_aside_not_overwritten() {
        let dir = TestDir::new("store-unreadable");
        dir.write("synced/global.json", "{ not json");
        let mut s = store(&dir);
        assert_eq!(s.get(&FileId::Global, false, "video.scale"), None);
        assert_eq!(dir.read("synced/global.json.unreadable"), "{ not json");
        s.apply(&FileId::Global, &[set("video.scale", false, json!("fill"))])
            .unwrap();
        assert_eq!(dir.read("synced/global.json.unreadable"), "{ not json");
    }

    #[test]
    fn a_failed_write_changes_nothing_in_memory() {
        let dir = TestDir::new("store-failed-write");
        // A file where the synced folder should be: creating global.json inside it fails.
        dir.write("synced", "not a folder");
        let mut s = store(&dir);
        let result = s.apply(&FileId::Global, &[set("video.scale", false, json!("fill"))]);
        assert!(matches!(
            result,
            Err(crate::ErrorCode::SettingsWriteFailed { .. })
        ));
        assert_eq!(s.get(&FileId::Global, false, "video.scale"), None);
    }

    /// Puts a folder (with a file inside) where `rel` should be a file: reading it fails on
    /// every OS (Windows: access denied; Linux and Android: is a directory).
    fn make_unreadable(dir: &TestDir, rel: &str) {
        dir.write(&format!("{rel}/inside.txt"), "kept");
    }

    #[test]
    fn an_unreadable_file_is_never_written_and_writes_are_refused() {
        let dir = TestDir::new("store-read-failed");
        make_unreadable(&dir, "synced/global.json");
        let mut s = store(&dir);
        // Reads fall back to the defaults.
        assert_eq!(s.get(&FileId::Global, false, "video.scale"), None);
        for _ in 0..2 {
            let result = s.apply(&FileId::Global, &[set("video.scale", false, json!("fill"))]);
            assert!(
                matches!(result, Err(crate::ErrorCode::SettingsReadFailed { .. })),
                "{result:?}"
            );
        }
        assert!(dir.path("synced/global.json").is_dir());
        assert_eq!(dir.read("synced/global.json/inside.txt"), "kept");
        // Other files are not affected.
        s.apply(
            &FileId::Console(ConsoleId::Gba),
            &[set("video.scale", false, json!("fit"))],
        )
        .unwrap();
    }

    #[test]
    fn an_unreadable_device_file_refuses_the_whole_change() {
        let dir = TestDir::new("store-device-read-failed");
        make_unreadable(&dir, "local/device.json");
        let mut s = store(&dir);
        let result = s.apply(
            &FileId::Global,
            &[
                set("video.scale", false, json!("fill")),
                set("video.vsync", true, json!(false)),
            ],
        );
        assert!(matches!(
            result,
            Err(crate::ErrorCode::SettingsReadFailed { .. })
        ));
        // Neither the synced file nor the device file was written.
        assert!(!dir.path("synced/global.json").exists());
        assert_eq!(dir.read("local/device.json/inside.txt"), "kept");
        assert_eq!(s.get(&FileId::Global, false, "video.scale"), None);
    }

    #[test]
    fn a_file_made_unreadable_after_it_was_read_is_never_written_over() {
        // Trello #178: `chmod 000` (or a lock held by another program) changes neither the
        // modification time nor the size, so the cached copy's stamp still matches.
        let dir = TestDir::new("store-unreadable-later");
        dir.write(
            "synced/global.json",
            r#"{ "audio.vol": 40, "future.thing": true }"#,
        );
        let mut s = store(&dir);
        assert_eq!(s.get(&FileId::Global, false, "audio.vol"), Some(json!(40)));
        let before = dir.read("synced/global.json");
        let path = dir.path("synced/global.json");
        {
            let _denied = crate::atomic::deny_reads(&path);
            for _ in 0..2 {
                let result = s.apply(&FileId::Global, &[set("video.scale", false, json!("fill"))]);
                assert!(
                    matches!(
                        result,
                        Err(crate::ErrorCode::SettingsReadFailed {
                            cause: crate::IoCause::PermissionDenied
                        })
                    ),
                    "{result:?}"
                );
            }
            assert_eq!(dir.read("synced/global.json"), before);
            // While it cannot be read, nothing from it is shown either.
            assert_eq!(s.get(&FileId::Global, false, "audio.vol"), None);
        }
        // Readable again: the next change is saved over what the file holds.
        s.apply(&FileId::Global, &[set("video.scale", false, json!("fill"))])
            .unwrap();
        assert_eq!(
            json_of(&dir, "synced/global.json"),
            json!({ "$schema": SCHEMA_VERSION, "audio.vol": 40, "future.thing": true, "video.scale": "fill" })
        );
    }

    #[test]
    fn a_device_file_made_unreadable_after_it_was_read_refuses_the_whole_change() {
        let dir = TestDir::new("store-device-unreadable-later");
        let mut s = store(&dir);
        s.apply(&FileId::Global, &[set("video.vsync", true, json!(false))])
            .unwrap();
        let before = dir.read("local/device.json");
        let _denied = crate::atomic::deny_reads(&dir.path("local/device.json"));
        let result = s.apply(
            &FileId::Global,
            &[
                set("video.scale", false, json!("fill")),
                set("video.vsync", true, json!(true)),
            ],
        );
        assert!(
            matches!(result, Err(crate::ErrorCode::SettingsReadFailed { .. })),
            "{result:?}"
        );
        // Neither file was written.
        assert!(!dir.path("synced/global.json").exists());
        assert_eq!(dir.read("local/device.json"), before);
    }

    #[test]
    fn writes_resume_once_the_file_reads_again_and_nothing_is_lost() {
        let dir = TestDir::new("store-read-recovers");
        make_unreadable(&dir, "synced/global.json");
        let mut s = store(&dir);
        assert!(s
            .apply(&FileId::Global, &[set("video.scale", false, json!("fill"))])
            .is_err());
        // The drive comes back / the permission is fixed: the real file is there again.
        std::fs::remove_dir_all(dir.path("synced/global.json")).unwrap();
        dir.write(
            "synced/global.json",
            r#"{ "audio.vol": 40, "future.thing": true }"#,
        );
        assert_eq!(s.get(&FileId::Global, false, "audio.vol"), Some(json!(40)));
        s.apply(&FileId::Global, &[set("video.scale", false, json!("fill"))])
            .unwrap();
        let synced: serde_json::Value =
            serde_json::from_str(&dir.read("synced/global.json")).unwrap();
        assert_eq!(
            synced,
            json!({ "$schema": SCHEMA_VERSION, "audio.vol": 40, "future.thing": true, "video.scale": "fill" })
        );
    }

    #[test]
    fn a_merge_keeps_each_sides_own_changes_with_their_times() {
        let base = br#"{"$schema":6,"gone":1,"mine":1,"theirs":1}"#;
        let mine = br#"{"$schema":6,"mine":2,"theirs":1,"$changed":{"gone":5,"mine":7}}"#;
        let theirs = br#"{"$schema":6,"gone":1,"mine":1,"theirs":3,"$changed":{"theirs":9}}"#;

        let merged = merge_files(Some(base), mine, theirs).unwrap();

        assert_eq!(
            serde_json::from_slice::<serde_json::Value>(&merged.bytes).unwrap(),
            json!({
                "$schema": SCHEMA_VERSION,
                "mine": 2,
                "theirs": 3,
                "$changed": {"gone": 5, "mine": 7, "theirs": 9},
            })
        );
        assert!(merged.local_overridden, "`theirs` had another value here");
        assert!(merge_files(None, b"not json", theirs).is_none());
    }
}
