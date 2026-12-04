//! The notification centre (X03, Trello #32): what happened while the user was elsewhere (a
//! controller connected, later a sync done or a cover not found), kept until read. In game only the
//! short toasts show (G13); the notification is recorded and found in the panel later.
//!
//! Per device, never synced: `<app local data>/notifications.json`, written through
//! [`crate::write_atomic`]. The file says its layout (`"$schema": 1`); one that is there but cannot
//! be read (an I/O error, broken JSON, a newer layout) is never written over: [`Store`] refuses
//! every change with [`ErrorCode::NotificationsReadFailed`] and reads it again at the next call;
//! so is one made unreadable after it was read (checked before each write).
//! An item of a kind this build does not know (written by a newer one) is kept as it is and not
//! listed. At most [`MAX_KEPT`] items are kept, the oldest dropped first.
//!
//! Items carry codes and values, never sentences: the interface writes the text (i18n).

use std::io;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::Value as Json;
use ts_rs::TS;

use crate::{ErrorCode, IoCause};

/// The layout written today.
pub const SCHEMA: u64 = 1;
/// How many notifications are kept, read or not.
pub const MAX_KEPT: usize = 100;

/// What a notification says. TypeScript: `Notice` (generated).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Notice {
    /// A controller was connected while EmuDome ran (`name`: the device's own name, as SDL
    /// reports it; empty when it has none).
    ControllerConnected { name: String },
    /// A new version of EmuDome is ready to install (X06, Trello #44): downloaded with
    /// `general.updates` on automatic, found with «ask first». `version` as the release names it.
    UpdateReady { version: String },
    /// The first start of a new version with notes on this device («Novità», Trello #209):
    /// choosing it opens Settings › Informazioni › Novità. Only with `general.news` on.
    News { version: String },
}

/// One notification. TypeScript: `Notification` (generated).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Notification {
    pub id: u64,
    /// When it happened, in ms since the Unix epoch.
    pub at: u64,
    pub read: bool,
    pub notice: Notice,
}

/// An item of the file: one this build reads, or one it keeps as it is (a newer kind).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
enum Item {
    Known(Notification),
    Other(Json),
}

/// The version an update notice offers; `None` for any other item.
fn update_version(item: &Item) -> Option<&str> {
    match item {
        Item::Known(Notification {
            notice: Notice::UpdateReady { version },
            ..
        }) => Some(version),
        Item::Known(_) | Item::Other(_) => None,
    }
}

impl Item {
    fn id(&self) -> Option<u64> {
        match self {
            Item::Known(n) => Some(n.id),
            Item::Other(v) => v.get("id").and_then(Json::as_u64),
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
struct File {
    #[serde(rename = "$schema", default)]
    schema: u64,
    #[serde(rename = "nextId", default)]
    next_id: u64,
    #[serde(default)]
    items: Vec<Item>,
}

/// The notifications in memory, newest first.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct Notifications {
    items: Vec<Item>,
    next_id: u64,
}

impl Notifications {
    /// Reads a file's bytes. A newer layout is refused: this build cannot know what it means.
    pub fn parse(bytes: &[u8]) -> Result<Self, String> {
        let file: File = serde_json::from_slice(bytes).map_err(|e| e.to_string())?;
        if file.schema > SCHEMA {
            return Err(format!("layout {} is newer than {SCHEMA}", file.schema));
        }
        let highest = file.items.iter().filter_map(Item::id).max();
        Ok(Self {
            next_id: file.next_id.max(highest.map_or(0, |h| h + 1)),
            items: file.items,
        })
    }

    /// The file's bytes, in today's layout.
    pub fn to_bytes(&self) -> Vec<u8> {
        let file = File {
            schema: SCHEMA,
            next_id: self.next_id,
            items: self.items.clone(),
        };
        let mut bytes = serde_json::to_vec_pretty(&file).unwrap_or_default();
        bytes.push(b'\n');
        bytes
    }

    /// Adds a notification, unread, as the newest; the oldest beyond [`MAX_KEPT`] go.
    pub fn push(&mut self, notice: Notice, at: u64) -> u64 {
        let id = self.next_id;
        self.next_id += 1;
        self.items.insert(
            0,
            Item::Known(Notification {
                id,
                at,
                read: false,
                notice,
            }),
        );
        self.items.truncate(MAX_KEPT);
        id
    }

    /// Marks one read; false when it was already read or is not there.
    pub fn mark_read(&mut self, id: u64) -> bool {
        let mut changed = false;
        for item in &mut self.items {
            if let Item::Known(n) = item {
                if n.id == id && !n.read {
                    n.read = true;
                    changed = true;
                }
            }
        }
        changed
    }

    /// Marks every one read; false when none was unread.
    pub fn mark_all_read(&mut self) -> bool {
        let mut changed = false;
        for item in &mut self.items {
            if let Item::Known(n) = item {
                changed |= !n.read;
                n.read = true;
            }
        }
        changed
    }

    /// A new version offered (X06): the one update notice there is (owner, 2026-12-04). Every
    /// other update notice goes; the newest one of `version` already there stays as it is (read
    /// or not: each start offers the same version again), else a new one is added, unread.
    /// Returns whether anything changed.
    pub fn offer_update(&mut self, version: &str, at: u64) -> bool {
        let kept = self
            .items
            .iter()
            .position(|i| update_version(i).is_some_and(|v| v == version));
        let before = self.items.len();
        self.items = std::mem::take(&mut self.items)
            .into_iter()
            .enumerate()
            .filter(|(index, item)| update_version(item).is_none() || Some(*index) == kept)
            .map(|(_, item)| item)
            .collect();
        if kept.is_some() {
            return self.items.len() != before;
        }
        self.push(
            Notice::UpdateReady {
                version: version.to_owned(),
            },
            at,
        );
        true
    }

    /// At start: the update notices of `installed` (the running version) or older go, they have
    /// nothing left to install. One whose version cannot be read is kept. Returns whether
    /// anything changed.
    pub fn forget_installed_updates(&mut self, installed: &str) -> bool {
        let Some(installed) = crate::news::version_parts(installed) else {
            return false;
        };
        let before = self.items.len();
        self.items.retain(|item| {
            update_version(item)
                .and_then(crate::news::version_parts)
                .is_none_or(|v| v > installed)
        });
        self.items.len() != before
    }

    /// The ones this build reads, newest first.
    pub fn list(&self) -> Vec<Notification> {
        self.items
            .iter()
            .filter_map(|i| match i {
                Item::Known(n) => Some(n.clone()),
                Item::Other(_) => None,
            })
            .collect()
    }
}

/// The notifications file and what was read from it.
#[derive(Debug)]
pub struct Store {
    path: PathBuf,
    /// `Err`: the file is there but could not be read; it is read again at the next call.
    state: Result<Notifications, IoCause>,
}

impl Store {
    /// Reads `path`; a missing file is an empty list.
    pub fn open(path: PathBuf) -> Self {
        let state = read(&path);
        Self { path, state }
    }

    /// What was read, reading the file again if it could not be read before.
    fn ready(&mut self) -> Result<&mut Notifications, ErrorCode> {
        if self.state.is_err() {
            self.state = read(&self.path);
        }
        self.state
            .as_mut()
            .map_err(|cause| ErrorCode::NotificationsReadFailed { cause: *cause })
    }

    pub fn list(&mut self) -> Result<Vec<Notification>, ErrorCode> {
        Ok(self.ready()?.list())
    }

    /// Records a notification and writes the file.
    pub fn record(&mut self, notice: Notice, at: u64) -> Result<u64, ErrorCode> {
        let id = self.ready()?.push(notice, at);
        self.save()?;
        Ok(id)
    }

    /// [`Notifications::offer_update`], written when it changed.
    pub fn offer_update(&mut self, version: &str, at: u64) -> Result<bool, ErrorCode> {
        let changed = self.ready()?.offer_update(version, at);
        if changed {
            self.save()?;
        }
        Ok(changed)
    }

    /// [`Notifications::forget_installed_updates`], written when it changed.
    pub fn forget_installed_updates(&mut self, installed: &str) -> Result<bool, ErrorCode> {
        let changed = self.ready()?.forget_installed_updates(installed);
        if changed {
            self.save()?;
        }
        Ok(changed)
    }

    /// Marks one read; true when it changed (the file is written then).
    pub fn mark_read(&mut self, id: u64) -> Result<bool, ErrorCode> {
        let changed = self.ready()?.mark_read(id);
        if changed {
            self.save()?;
        }
        Ok(changed)
    }

    /// Marks every one read; true when one changed (the file is written then).
    pub fn mark_all_read(&mut self) -> Result<bool, ErrorCode> {
        let changed = self.ready()?.mark_all_read();
        if changed {
            self.save()?;
        }
        Ok(changed)
    }

    /// Writes what is in memory, once the file is seen to be still readable
    /// ([`crate::check_readable`]): one made unreadable since it was read (a permission taken
    /// away, a lock held elsewhere) is refused as a failed read, and read again at the next call.
    fn save(&mut self) -> Result<(), ErrorCode> {
        let bytes = self.ready()?.to_bytes();
        if let Err(e) = crate::check_readable(&self.path) {
            log::warn!(
                "notifications not written, the file cannot be read ({}): {e}",
                self.path.display()
            );
            let cause = IoCause::of(&e);
            self.state = Err(cause);
            return Err(ErrorCode::NotificationsReadFailed { cause });
        }
        write(&self.path, &bytes).map_err(|e| {
            log::warn!("notifications not written ({}): {e}", self.path.display());
            ErrorCode::NotificationsWriteFailed {
                cause: IoCause::of(&e),
            }
        })
    }
}

/// The file's notifications; why not (logged here with the OS's or the parser's text).
fn read(path: &Path) -> Result<Notifications, IoCause> {
    // As text: a file that is not UTF-8 is not valid JSON either, and is unreadable the same way.
    let (cause, detail) = match crate::atomic::read_text(path) {
        Ok(text) => match Notifications::parse(text.as_bytes()) {
            Ok(n) => return Ok(n),
            Err(detail) => (IoCause::Other, detail),
        },
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Notifications::default()),
        Err(e) => (IoCause::of(&e), e.to_string()),
    };
    log::warn!("notifications not read ({}): {detail}", path.display());
    Err(cause)
}

fn write(path: &Path, bytes: &[u8]) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    crate::write_atomic(path, bytes)
}

#[cfg(test)]
mod tests {
    use super::{Notice, Notifications, Store, MAX_KEPT};
    use crate::settings::test_dir::TestDir;
    use crate::ErrorCode;

    fn pad(name: &str) -> Notice {
        Notice::ControllerConnected { name: name.into() }
    }

    fn update(version: &str) -> Notice {
        Notice::UpdateReady {
            version: version.into(),
        }
    }

    fn notices(n: &Notifications) -> Vec<Notice> {
        n.list().into_iter().map(|n| n.notice).collect()
    }

    fn scratch() -> TestDir {
        TestDir::new("notifications")
    }

    #[test]
    fn a_missing_file_is_an_empty_list() {
        let dir = scratch();
        let mut store = Store::open(dir.path("notifications.json"));
        assert_eq!(store.list().unwrap(), vec![]);
    }

    #[test]
    fn what_is_recorded_survives_a_restart_newest_first() {
        let dir = scratch();
        let path = dir.path("deep/notifications.json");
        let mut store = Store::open(path.clone());
        let first = store.record(pad("8BitDo"), 10).unwrap();
        let second = store.record(pad("Xbox"), 20).unwrap();
        assert!(store.mark_read(first).unwrap());
        drop(store);

        let mut again = Store::open(path.clone());
        let list = again.list().unwrap();
        assert_eq!(
            list.iter().map(|n| (n.id, n.read)).collect::<Vec<_>>(),
            vec![(second, false), (first, true)]
        );
        assert_eq!(list[0].notice, pad("Xbox"));
        // New ids never reuse an old one.
        assert!(again.record(pad("Steam"), 30).unwrap() > second);
        let text = std::fs::read_to_string(&path).unwrap();
        assert!(text.contains("\"$schema\": 1"), "{text}");
    }

    #[test]
    fn an_unreadable_file_is_never_written_over_and_is_read_again_later() {
        let dir = scratch();
        let path = dir.path("notifications.json");
        std::fs::write(&path, b"{ broken").unwrap();
        let mut store = Store::open(path.clone());
        assert!(matches!(
            store.record(pad("Xbox"), 1),
            Err(ErrorCode::NotificationsReadFailed { .. })
        ));
        assert!(matches!(
            store.mark_all_read(),
            Err(ErrorCode::NotificationsReadFailed { .. })
        ));
        assert!(store.list().is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"{ broken");
        // Fixed on disk: the next call reads it and works again.
        std::fs::write(&path, br#"{ "$schema": 1, "items": [] }"#).unwrap();
        store.record(pad("Xbox"), 2).unwrap();
        assert_eq!(store.list().unwrap().len(), 1);
    }

    #[test]
    fn a_file_made_unreadable_after_it_was_read_is_never_written_over() {
        // Trello #178: read at start, then `chmod 000` or a lock held by another program.
        let dir = scratch();
        let path = dir.path("notifications.json");
        let mut store = Store::open(path.clone());
        store.record(pad("8BitDo"), 1).unwrap();
        let before = std::fs::read(&path).unwrap();
        {
            let _denied = crate::atomic::deny_reads(&path);
            assert!(matches!(
                store.record(pad("Xbox"), 2),
                Err(ErrorCode::NotificationsReadFailed {
                    cause: crate::IoCause::PermissionDenied
                })
            ));
            assert!(store.list().is_err());
            assert_eq!(std::fs::read(&path).unwrap(), before);
        }
        // Readable again: read from the file, the refused one is not there.
        store.record(pad("Steam"), 3).unwrap();
        let names: Vec<Notice> = store
            .list()
            .unwrap()
            .into_iter()
            .map(|n| n.notice)
            .collect();
        assert_eq!(names, vec![pad("Steam"), pad("8BitDo")]);
    }

    #[test]
    fn a_newer_layout_is_unreadable() {
        let dir = scratch();
        let path = dir.path("notifications.json");
        let newer = br#"{ "$schema": 2, "items": [] }"#;
        std::fs::write(&path, newer).unwrap();
        let mut store = Store::open(path.clone());
        assert!(store.record(pad("Xbox"), 1).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), newer);
    }

    #[test]
    fn a_kind_this_build_does_not_know_is_kept_and_not_listed() {
        let bytes = br#"{ "$schema": 1, "nextId": 3, "items": [
            { "id": 7, "at": 5, "read": false, "notice": { "kind": "syncDone", "games": 3 } },
            { "id": 2, "at": 4, "read": true, "notice": { "kind": "controllerConnected", "name": "Pad" } }
        ] }"#;
        let mut n = Notifications::parse(bytes).unwrap();
        assert_eq!(n.list().len(), 1);
        // The next id is past every id in the file, known or not.
        assert_eq!(n.push(pad("Xbox"), 9), 8);
        let written = String::from_utf8(n.to_bytes()).unwrap();
        assert!(written.contains("syncDone"), "{written}");
        assert!(n.mark_all_read());
        assert!(!n.mark_all_read());
        assert!(String::from_utf8(n.to_bytes())
            .unwrap()
            .contains("syncDone"));
    }

    #[test]
    fn at_most_max_kept_stay_the_oldest_go_first() {
        let mut n = Notifications::default();
        for at in 0..(MAX_KEPT as u64 + 5) {
            n.push(pad("Pad"), at);
        }
        let list = n.list();
        assert_eq!(list.len(), MAX_KEPT);
        assert_eq!(list[0].at, MAX_KEPT as u64 + 4);
        assert_eq!(list[MAX_KEPT - 1].at, 5);
    }

    #[test]
    fn a_new_version_replaces_every_older_update_notice() {
        // The owner, 2026-12-04: one update notice at most, the latest version's, so the only
        // update button there is downloads the latest.
        let mut n = Notifications::default();
        assert!(n.offer_update("0.0.16", 1));
        n.push(pad("Xbox"), 2);
        assert!(n.offer_update("0.0.17", 3));
        assert_eq!(notices(&n), vec![update("0.0.17"), pad("Xbox")]);
        let list = n.list();
        assert!(!list[0].read, "a newer version is news again");
        assert_eq!(list[0].at, 3);
    }

    #[test]
    fn the_same_version_offered_again_stays_as_it_was() {
        // Every start checks again and offers the same version: no new notice, the one read
        // stays read.
        let mut n = Notifications::default();
        n.offer_update("0.0.17", 1);
        let id = n.list()[0].id;
        assert!(n.mark_read(id));
        n.push(pad("Xbox"), 2);
        assert!(!n.offer_update("0.0.17", 3));
        let list = n.list();
        assert_eq!(notices(&n), vec![pad("Xbox"), update("0.0.17")]);
        assert!(list[1].read);
        assert_eq!(list[1].id, id);
    }

    #[test]
    fn piled_up_notices_of_older_builds_collapse_into_the_one_offered() {
        // Builds before this rule recorded one notice per start.
        let mut n = Notifications::default();
        n.push(update("0.0.16"), 1);
        n.push(update("0.0.17"), 2);
        n.push(update("0.0.17"), 3);
        assert!(n.offer_update("0.0.17", 4));
        assert_eq!(notices(&n), vec![update("0.0.17")]);
        assert_eq!(
            n.list()[0].at,
            3,
            "the newest of that version is the one kept"
        );
    }

    #[test]
    fn update_notices_of_the_installed_version_or_older_go_at_start() {
        let mut n = Notifications::default();
        n.push(update("0.0.9"), 1);
        n.push(pad("Xbox"), 2);
        n.push(update("0.0.17"), 3);
        n.push(update("0.0.18"), 4);
        n.push(update("broken"), 5);
        assert!(n.forget_installed_updates("0.0.17"));
        assert_eq!(
            notices(&n),
            vec![update("broken"), update("0.0.18"), pad("Xbox")],
            "a newer one stays; one whose version cannot be read is not guessed at"
        );
        assert!(!n.forget_installed_updates("0.0.17"));
        assert!(!n.forget_installed_updates("not a version"));
    }

    #[test]
    fn the_update_rules_keep_a_kind_this_build_does_not_know() {
        let bytes = br#"{ "$schema": 1, "nextId": 3, "items": [
            { "id": 2, "at": 5, "read": false, "notice": { "kind": "syncDone", "games": 3 } },
            { "id": 1, "at": 4, "read": false, "notice": { "kind": "updateReady", "version": "0.0.16" } }
        ] }"#;
        let mut n = Notifications::parse(bytes).unwrap();
        assert!(n.offer_update("0.0.17", 9));
        assert!(n.forget_installed_updates("0.0.17"));
        let written = String::from_utf8(n.to_bytes()).unwrap();
        assert!(written.contains("syncDone"), "{written}");
        assert!(n.list().is_empty());
    }

    #[test]
    fn the_update_rules_are_written_to_the_file() {
        let dir = scratch();
        let path = dir.path("notifications.json");
        let mut store = Store::open(path.clone());
        store.record(update("0.0.16"), 1).unwrap();
        assert!(store.offer_update("0.0.17", 2).unwrap());
        assert!(!store.offer_update("0.0.17", 3).unwrap());
        drop(store);
        let mut again = Store::open(path.clone());
        assert_eq!(
            again
                .list()
                .unwrap()
                .into_iter()
                .map(|n| n.notice)
                .collect::<Vec<_>>(),
            vec![update("0.0.17")]
        );
        assert!(again.forget_installed_updates("0.0.17").unwrap());
        drop(again);
        assert!(Store::open(path).list().unwrap().is_empty());
    }

    #[test]
    fn marking_read_tells_whether_anything_changed() {
        let mut n = Notifications::default();
        let id = n.push(pad("Pad"), 1);
        assert!(n.mark_read(id));
        assert!(!n.mark_read(id));
        assert!(!n.mark_read(99));
        assert!(!n.mark_all_read());
    }

    #[test]
    fn serializes_as_the_interface_reads_it() {
        let mut n = Notifications::default();
        n.push(pad("Xbox"), 42);
        assert_eq!(
            serde_json::to_value(n.list()).unwrap(),
            serde_json::json!([{ "id": 0, "at": 42, "read": false,
                "notice": { "kind": "controllerConnected", "name": "Xbox" } }])
        );
    }
}
