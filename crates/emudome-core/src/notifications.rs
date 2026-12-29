//! The notification centre (X03, Trello #32, #386): what happened while the user was elsewhere,
//! kept until removed. Some are an open matter (saves not uploaded, two versions of a game's saves,
//! something not working, [`Notice::matter`]): one per matter is kept, a newer one replaces it,
//! and it goes once the matter is settled ([`Notifications::resolve`]). The interface shows each
//! new one as a banner, then in the bell's list.
//!
//! A few are the sync's history instead, the lines of the Cloud's «Attività» ([`Notice::is_log`]:
//! what a game's saves and the settings moved, a sync that did not go through): born read, so never
//! a banner nor a count, not in the bell's list, out of reach of its «Elimina», and capped on their
//! own ([`MAX_LOGGED`]) so that they never push a real notification out.
//!
//! Per device, never synced: `<app local data>/notifications.json`, written through
//! [`crate::write_atomic`]. The file says its layout (`"$schema": 1`); one that is there but cannot
//! be read (an I/O error, broken JSON, a newer layout) is never written over: [`Store`] refuses
//! every change with [`ErrorCode::NotificationsReadFailed`] and reads it again at the next call;
//! so is one made unreadable after it was read (checked before each write).
//! An item of a kind this build does not know (written by a newer one) is kept as it is and not
//! listed. At most [`MAX_KEPT`] notifications and [`MAX_LOGGED`] «Attività» lines are kept, the
//! oldest dropped first. Beside them the file keeps the update version whose notice the user
//! removed, the parts whose problem was reported and has not recovered (a removed notice does not
//! come back at the next start), and the sync's failure already told while no sync has gone
//! through since (one line per outage).
//!
//! Items carry codes and values, never sentences: the interface writes the text (i18n).

use std::collections::BTreeSet;
use std::io;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::Value as Json;
use ts_rs::TS;

use crate::{ErrorCode, GameKey, IoCause};

/// The layout written today.
pub const SCHEMA: u64 = 1;
/// How many notifications are kept, read or not.
pub const MAX_KEPT: usize = 100;
/// How many «Attività» lines ([`Notice::is_log`]) are kept besides them.
pub const MAX_LOGGED: usize = 50;
/// A sync's line takes in the same one that follows it within this time (the periodic pushes of a
/// long game make one line, not one every few minutes).
pub const MERGE_WITHIN_MS: u64 = 60 * 60 * 1000;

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
    /// A game's saves did not go up to Drive after it closed (#386): «Riprova». An open matter,
    /// settled by a push of the game that goes through.
    SavesNotUploaded { game: GameKey, title: String },
    /// A game's saves changed here and on Drive (G04, #386): «Scegli». An open matter, settled
    /// once the user chose.
    SavesConflict { game: GameKey, title: String },
    /// A game was played on another device since its list was last read (#386): `minutes` more
    /// on `device` (its name, as its list says).
    PlayedElsewhere {
        game: GameKey,
        title: String,
        device: String,
        minutes: u64,
    },
    /// A scan added `count` games to the library (#386).
    GamesFound { count: u32 },
    /// A sync the user asked for, or the one at start, moved files (#329): `uploaded` went up to
    /// Drive, `downloaded` came down. Never recorded when nothing moved.
    SyncDone { uploaded: u32, downloaded: u32 },
    /// A part of EmuDome is not working (#386; the health list's code is the toast's): an open
    /// matter, settled once it works again.
    Problem { part: ProblemPart },
    /// A game's saves moved in a sync: `uploaded` files went up, `downloaded` came down. A line of
    /// «Attività».
    SavesSynced {
        game: GameKey,
        title: String,
        uploaded: u32,
        downloaded: u32,
    },
    /// The settings' files moved in a sync. A line of «Attività».
    SettingsSynced { uploaded: u32, downloaded: u32 },
    /// A sync did not go through. A line of «Attività», one per outage
    /// ([`Notifications::report_sync_failure`]).
    SyncFailed { reason: SyncProblem },
}

/// Why a sync did not go through, as «Attività» says it. TypeScript: `SyncProblem` (generated).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum SyncProblem {
    /// Google Drive cannot be reached or does not answer.
    Unreachable,
    /// The access to Drive is gone: sign in again.
    SignIn,
    /// Drive has no room.
    DriveFull,
    /// Drive refused a request.
    Refused,
    /// A file of this device cannot be read or written, or its disk is full.
    Device,
}

/// Whether two counts moved the same way: only up, only down, or both.
fn same_way((up, down): (u32, u32), (other_up, other_down): (u32, u32)) -> bool {
    (up > 0) == (other_up > 0) && (down > 0) == (other_down > 0)
}

/// What a [`Notice::Problem`] is about. TypeScript: `ProblemPart` (generated).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum ProblemPart {
    Video,
    Audio,
    Controllers,
    Data,
}

/// An open matter: the notices of one are the same question, so only the newest is kept.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Matter {
    SavesNotUploaded(GameKey),
    SavesConflict(GameKey),
    Problem(ProblemPart),
}

impl Notice {
    /// The game this notice is about, if one.
    pub fn game(&self) -> Option<&GameKey> {
        match self {
            Notice::SavesNotUploaded { game, .. }
            | Notice::SavesConflict { game, .. }
            | Notice::PlayedElsewhere { game, .. }
            | Notice::SavesSynced { game, .. } => Some(game),
            Notice::ControllerConnected { .. }
            | Notice::UpdateReady { .. }
            | Notice::News { .. }
            | Notice::GamesFound { .. }
            | Notice::SyncDone { .. }
            | Notice::Problem { .. }
            | Notice::SettingsSynced { .. }
            | Notice::SyncFailed { .. } => None,
        }
    }

    /// The open matter this notice is about; `None`: it stands alone.
    pub fn matter(&self) -> Option<Matter> {
        match self {
            Notice::SavesNotUploaded { game, .. } => Some(Matter::SavesNotUploaded(game.clone())),
            Notice::SavesConflict { game, .. } => Some(Matter::SavesConflict(game.clone())),
            Notice::Problem { part } => Some(Matter::Problem(*part)),
            Notice::ControllerConnected { .. }
            | Notice::UpdateReady { .. }
            | Notice::News { .. }
            | Notice::PlayedElsewhere { .. }
            | Notice::GamesFound { .. }
            | Notice::SyncDone { .. }
            | Notice::SavesSynced { .. }
            | Notice::SettingsSynced { .. }
            | Notice::SyncFailed { .. } => None,
        }
    }

    /// Whether this is a line of the sync's history («Attività») and not a notification.
    pub fn is_log(&self) -> bool {
        matches!(
            self,
            Notice::SavesSynced { .. } | Notice::SettingsSynced { .. } | Notice::SyncFailed { .. }
        )
    }

    /// The one line `self` and `newer` make, when they are the same sync's work seen again: the
    /// same game (or the settings), moved the same way. The larger counts: the same files go up
    /// again and again while a game runs.
    fn merged(&self, newer: &Notice) -> Option<Notice> {
        if let Notice::SavesSynced {
            game,
            title,
            uploaded,
            downloaded,
        } = newer
        {
            let Notice::SavesSynced {
                game: old,
                uploaded: up,
                downloaded: down,
                ..
            } = self
            else {
                return None;
            };
            return (old == game && same_way((*up, *down), (*uploaded, *downloaded))).then(|| {
                Notice::SavesSynced {
                    game: game.clone(),
                    title: title.clone(),
                    uploaded: (*up).max(*uploaded),
                    downloaded: (*down).max(*downloaded),
                }
            });
        }
        if let Notice::SettingsSynced {
            uploaded,
            downloaded,
        } = newer
        {
            let Notice::SettingsSynced {
                uploaded: up,
                downloaded: down,
            } = self
            else {
                return None;
            };
            return same_way((*up, *down), (*uploaded, *downloaded)).then(|| {
                Notice::SettingsSynced {
                    uploaded: (*up).max(*uploaded),
                    downloaded: (*down).max(*downloaded),
                }
            });
        }
        None
    }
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
    fn matter(&self) -> Option<Matter> {
        match self {
            Item::Known(n) => n.notice.matter(),
            Item::Other(_) => None,
        }
    }

    fn id(&self) -> Option<u64> {
        match self {
            Item::Known(n) => Some(n.id),
            Item::Other(v) => v.get("id").and_then(Json::as_u64),
        }
    }

    /// An «Attività» line this build reads.
    fn is_log(&self) -> bool {
        matches!(self, Item::Known(n) if n.notice.is_log())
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
    #[serde(
        rename = "dismissedUpdate",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    dismissed_update: Option<Json>,
    // As values: a part a newer build knows is kept as it is, never failing the whole file.
    #[serde(
        rename = "reportedProblems",
        default,
        skip_serializing_if = "Vec::is_empty"
    )]
    reported_problems: Vec<Json>,
    // As a value too: a reason a newer build knows reads as none told.
    #[serde(
        rename = "reportedSync",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    reported_sync: Option<Json>,
}

/// The notifications in memory, newest first.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct Notifications {
    items: Vec<Item>,
    next_id: u64,
    /// The update version whose notice the user removed ([`Self::offer_update`] skips it).
    dismissed_update: Option<String>,
    /// The parts whose problem was reported and has not recovered since
    /// ([`Self::report_problem`]).
    reported_problems: BTreeSet<ProblemPart>,
    /// The reported parts this build does not know (written by a newer one), kept as they are.
    reported_other: Vec<Json>,
    /// The sync's failure told and not followed by a sync that went through
    /// ([`Self::report_sync_failure`]).
    reported_sync: Option<SyncProblem>,
}

impl Notifications {
    /// Reads a file's bytes. A newer layout is refused: this build cannot know what it means.
    pub fn parse(bytes: &[u8]) -> Result<Self, String> {
        let file: File = serde_json::from_slice(bytes).map_err(|e| e.to_string())?;
        if file.schema > SCHEMA {
            return Err(format!("layout {} is newer than {SCHEMA}", file.schema));
        }
        let highest = file.items.iter().filter_map(Item::id).max();
        let (known, other): (Vec<_>, Vec<_>) = file
            .reported_problems
            .into_iter()
            .map(|v| serde_json::from_value::<ProblemPart>(v.clone()).map_err(|_| v))
            .partition(Result::is_ok);
        Ok(Self {
            next_id: file.next_id.max(highest.map_or(0, |h| h + 1)),
            items: file.items,
            // Anything but a version (a newer build's form) is read as nothing removed.
            dismissed_update: file
                .dismissed_update
                .and_then(|v| v.as_str().map(str::to_owned)),
            reported_problems: known.into_iter().filter_map(Result::ok).collect(),
            reported_other: other.into_iter().filter_map(Result::err).collect(),
            reported_sync: file
                .reported_sync
                .and_then(|v| serde_json::from_value(v).ok()),
        })
    }

    /// The file's bytes, in today's layout.
    pub fn to_bytes(&self) -> Vec<u8> {
        let file = File {
            schema: SCHEMA,
            next_id: self.next_id,
            items: self.items.clone(),
            dismissed_update: self.dismissed_update.clone().map(Json::String),
            reported_problems: self
                .reported_problems
                .iter()
                .filter_map(|p| serde_json::to_value(p).ok())
                .chain(self.reported_other.iter().cloned())
                .collect(),
            reported_sync: self
                .reported_sync
                .and_then(|p| serde_json::to_value(p).ok()),
        };
        let mut bytes = serde_json::to_vec_pretty(&file).unwrap_or_default();
        bytes.push(b'\n');
        bytes
    }

    /// Adds a notification as the newest, unread (an «Attività» line born read); the oldest beyond
    /// [`MAX_KEPT`] go, the lines beyond [`MAX_LOGGED`].
    pub fn push(&mut self, notice: Notice, at: u64) -> u64 {
        let id = self.next_id;
        self.next_id += 1;
        self.items.insert(
            0,
            Item::Known(Notification {
                id,
                at,
                read: notice.is_log(),
                notice,
            }),
        );
        let (mut kept, mut logged) = (0, 0);
        self.items.retain(|i| {
            let (count, max) = if i.is_log() {
                (&mut logged, MAX_LOGGED)
            } else {
                (&mut kept, MAX_KEPT)
            };
            *count += 1;
            *count <= max
        });
        id
    }

    /// Adds a notification as [`push`](Self::push) does; one of an open matter first takes the
    /// place of the earlier ones of that matter. Games found add up in the unread «games found»
    /// there is (a copy into a watched folder takes several scans): its count summed, its time
    /// now, first in the list, its id kept, so the interface shows no second banner.
    pub fn put(&mut self, notice: Notice, at: u64) -> u64 {
        if let Some(id) = self.add_to_last_line(&notice, at) {
            return id;
        }
        if let Notice::GamesFound { count } = notice {
            if let Some(id) = self.add_to_unread_found(count, at) {
                return id;
            }
        }
        if matches!(notice, Notice::SyncDone { .. }) {
            // A newer «sync done» takes the place of an unread older one (read ones stay).
            self.items.retain(|i| {
                !matches!(i, Item::Known(n) if !n.read && matches!(n.notice, Notice::SyncDone { .. }))
            });
        }
        if let Notice::ControllerConnected { name } = &notice {
            // The same controller connected again takes the place of its unread older notice.
            self.items.retain(|i| {
                !matches!(i, Item::Known(n) if !n.read
                    && matches!(&n.notice, Notice::ControllerConnected { name: old } if old == name))
            });
        }
        if let Some(matter) = notice.matter() {
            self.resolve(&matter);
        }
        self.push(notice, at)
    }

    /// The newest «Attività» line taking `notice` in ([`Notice::merged`], within
    /// [`MERGE_WITHIN_MS`]): first in the list, its id kept, its time now.
    fn add_to_last_line(&mut self, notice: &Notice, at: u64) -> Option<u64> {
        let pos = self.items.iter().position(Item::is_log)?;
        let merged = match self.items.get(pos) {
            Some(Item::Known(last)) if at.saturating_sub(last.at) <= MERGE_WITHIN_MS => {
                last.notice.merged(notice)?
            }
            Some(Item::Known(_) | Item::Other(_)) | None => return None,
        };
        let Item::Known(mut n) = self.items.remove(pos) else {
            return None;
        };
        n.notice = merged;
        n.at = at;
        let id = n.id;
        self.items.insert(0, Item::Known(n));
        Some(id)
    }

    fn add_to_unread_found(&mut self, count: u32, at: u64) -> Option<u64> {
        let pos = self.items.iter().position(|i| {
            matches!(i, Item::Known(n) if !n.read && matches!(n.notice, Notice::GamesFound { .. }))
        })?;
        let Item::Known(mut n) = self.items.remove(pos) else {
            return None;
        };
        if let Notice::GamesFound { count: before } = n.notice {
            n.notice = Notice::GamesFound {
                count: before.saturating_add(count),
            };
        }
        n.at = at;
        let id = n.id;
        self.items.insert(0, Item::Known(n));
        Some(id)
    }

    /// A part stopped working: its problem is recorded ([`put`](Self::put)) unless it was
    /// already reported and has not recovered since (resolved or settled), whether its notice is
    /// still there, read, or removed by the user: each start finds a failing part failing again.
    /// Returns whether it was recorded.
    pub fn report_problem(&mut self, part: ProblemPart, at: u64) -> bool {
        if self.reported_problems.contains(&part) {
            return false;
        }
        // After `put`: its `resolve` of the matter forgets the part.
        self.put(Notice::Problem { part }, at);
        self.reported_problems.insert(part);
        true
    }

    /// A sync did not go through: its line is added unless the same reason was told and no sync
    /// has gone through since ([`Self::sync_worked`]), so an outage makes one line however many
    /// tries fail. Returns whether it was added.
    pub fn report_sync_failure(&mut self, reason: SyncProblem, at: u64) -> bool {
        if self.reported_sync == Some(reason) {
            return false;
        }
        self.put(Notice::SyncFailed { reason }, at);
        self.reported_sync = Some(reason);
        true
    }

    /// A sync went through: the next failure is news again. Returns whether anything changed.
    pub fn sync_worked(&mut self) -> bool {
        self.reported_sync.take().is_some()
    }

    /// The matter is settled: its notifications go, and a problem's part is no longer reported.
    /// Returns whether anything changed (to be written).
    pub fn resolve(&mut self, matter: &Matter) -> bool {
        let forgot = match matter {
            Matter::Problem(part) => self.reported_problems.remove(part),
            Matter::SavesNotUploaded(_) | Matter::SavesConflict(_) => false,
        };
        let before = self.items.len();
        self.items.retain(|i| i.matter().as_ref() != Some(matter));
        forgot || self.items.len() != before
    }

    /// Every open matter `open` says is no longer open is settled: for a list that says which are
    /// (the sync's pending games and conflicts). Returns whether anything changed (to be written).
    pub fn settle(&mut self, open: impl Fn(&Matter) -> bool) -> bool {
        let reported = self.reported_problems.len();
        self.reported_problems
            .retain(|part| open(&Matter::Problem(*part)));
        let before = self.items.len();
        self.items.retain(|i| i.matter().is_none_or(|m| open(&m)));
        self.items.len() != before || self.reported_problems.len() != reported
    }

    /// Removes the ones whose id is in `ids` (the user's ×). Returns whether one went.
    pub fn remove(&mut self, ids: &[u64]) -> bool {
        self.remove_by_user(|i| i.id().is_some_and(|id| ids.contains(&id)))
    }

    /// «Elimina le lette»: every read one goes; the ones this build does not read stay, and the
    /// «Attività» lines, which the bell does not list.
    pub fn clear_read(&mut self) -> bool {
        self.remove_by_user(|i| matches!(i, Item::Known(n) if n.read && !n.notice.is_log()))
    }

    /// «Elimina tutte»: every one this build reads goes, open matters too; the ones it does not
    /// read stay, and the «Attività» lines.
    pub fn clear_all(&mut self) -> bool {
        self.remove_by_user(|i| matches!(i, Item::Known(n) if !n.notice.is_log()))
    }

    /// The user removes the items `gone` picks; an update notice among them is remembered, so
    /// its version is not offered again ([`Self::offer_update`]).
    fn remove_by_user(&mut self, gone: impl Fn(&Item) -> bool) -> bool {
        let before = self.items.len();
        let mut dismissed = None;
        self.items.retain(|i| {
            if !gone(i) {
                return true;
            }
            if let Some(v) = update_version(i) {
                dismissed = Some(v.to_owned());
            }
            false
        });
        if dismissed.is_some() {
            self.dismissed_update = dismissed;
        }
        self.items.len() != before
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
    /// or not: each start offers the same version again), else a new one is added, unread,
    /// unless the user removed this version's notice. Returns whether anything changed.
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
        if kept.is_some() || self.dismissed_update.as_deref() == Some(version) {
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

    /// Records a notification ([`Notifications::put`]) and writes the file.
    pub fn record(&mut self, notice: Notice, at: u64) -> Result<u64, ErrorCode> {
        let id = self.ready()?.put(notice, at);
        self.save()?;
        Ok(id)
    }

    /// [`Notifications::resolve`], written when it changed.
    pub fn resolve(&mut self, matter: &Matter) -> Result<bool, ErrorCode> {
        let changed = self.ready()?.resolve(matter);
        if changed {
            self.save()?;
        }
        Ok(changed)
    }

    /// [`Notifications::settle`], written when it changed.
    pub fn settle(&mut self, open: impl Fn(&Matter) -> bool) -> Result<bool, ErrorCode> {
        let changed = self.ready()?.settle(open);
        if changed {
            self.save()?;
        }
        Ok(changed)
    }

    /// [`Notifications::remove`], written when it changed.
    pub fn remove(&mut self, ids: &[u64]) -> Result<bool, ErrorCode> {
        let changed = self.ready()?.remove(ids);
        if changed {
            self.save()?;
        }
        Ok(changed)
    }

    /// [`Notifications::clear_read`], written when it changed.
    pub fn clear_read(&mut self) -> Result<bool, ErrorCode> {
        let changed = self.ready()?.clear_read();
        if changed {
            self.save()?;
        }
        Ok(changed)
    }

    /// [`Notifications::clear_all`], written when it changed.
    pub fn clear_all(&mut self) -> Result<bool, ErrorCode> {
        let changed = self.ready()?.clear_all();
        if changed {
            self.save()?;
        }
        Ok(changed)
    }

    /// [`Notifications::report_problem`], written when it was recorded.
    pub fn report_problem(&mut self, part: ProblemPart, at: u64) -> Result<bool, ErrorCode> {
        let changed = self.ready()?.report_problem(part, at);
        if changed {
            self.save()?;
        }
        Ok(changed)
    }

    /// [`Notifications::report_sync_failure`], written when it was added.
    pub fn report_sync_failure(&mut self, reason: SyncProblem, at: u64) -> Result<bool, ErrorCode> {
        let changed = self.ready()?.report_sync_failure(reason, at);
        if changed {
            self.save()?;
        }
        Ok(changed)
    }

    /// [`Notifications::sync_worked`], written when it changed.
    pub fn sync_worked(&mut self) -> Result<bool, ErrorCode> {
        let changed = self.ready()?.sync_worked();
        if changed {
            self.save()?;
        }
        Ok(changed)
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
    use super::{
        Matter, Notice, Notifications, ProblemPart, Store, SyncProblem, MAX_KEPT, MAX_LOGGED,
        MERGE_WITHIN_MS,
    };
    use crate::settings::test_dir::TestDir;
    use crate::ErrorCode;
    use crate::GameKey;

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

    fn unsent(game: &str) -> Notice {
        Notice::SavesNotUploaded {
            game: GameKey::parse(game).unwrap(),
            title: "Game".into(),
        }
    }

    #[test]
    fn one_notice_per_open_matter_the_newest_unread_and_gone_once_settled() {
        let mut n = Notifications::default();
        n.put(unsent("gba:01"), 10);
        n.put(pad("Xbox"), 15);
        n.put(unsent("gba:02"), 18);
        n.mark_all_read();
        let newest = n.put(unsent("gba:01"), 20);
        n.put(
            Notice::Problem {
                part: ProblemPart::Audio,
            },
            21,
        );
        n.put(
            Notice::Problem {
                part: ProblemPart::Audio,
            },
            22,
        );
        let list = n.list();
        assert_eq!(list.len(), 4);
        assert_eq!(list[1].id, newest);
        assert!(!list[1].read);
        assert!(n.resolve(&Matter::SavesNotUploaded(GameKey::parse("gba:01").unwrap())));
        assert!(n.resolve(&Matter::Problem(ProblemPart::Audio)));
        assert!(!n.resolve(&Matter::Problem(ProblemPart::Audio)));
        assert_eq!(notices(&n), vec![unsent("gba:02"), pad("Xbox")]);
        assert!(!n.settle(|m| *m == Matter::SavesNotUploaded(GameKey::parse("gba:02").unwrap())));
        assert!(n.settle(|_| false));
        assert_eq!(notices(&n), vec![pad("Xbox")]);
    }

    #[test]
    fn games_found_add_up_in_the_unread_one_which_keeps_its_id() {
        let found = |count| Notice::GamesFound { count };
        let mut n = Notifications::default();
        let first = n.put(found(2), 1);
        n.put(pad("Xbox"), 2);
        // A copy that takes a few scans: one notification, its count summed, newest, same id
        // (so no second banner).
        assert_eq!(n.put(found(3), 3), first);
        assert_eq!(notices(&n), vec![found(5), pad("Xbox")]);
        assert_eq!(n.list()[0].at, 3);
        // Once read, the next scan is a new notification.
        n.mark_all_read();
        assert_ne!(n.put(found(1), 4), first);
        assert_eq!(notices(&n), vec![found(1), found(5), pad("Xbox")]);
    }

    #[test]
    fn a_newer_sync_done_replaces_the_unread_one_and_leaves_read_ones() {
        let done = |uploaded, downloaded| Notice::SyncDone {
            uploaded,
            downloaded,
        };
        let mut n = Notifications::default();
        n.put(done(1, 0), 1);
        n.put(pad("Xbox"), 2);
        n.put(done(0, 2), 3);
        assert_eq!(notices(&n), vec![done(0, 2), pad("Xbox")]);
        n.mark_all_read();
        n.put(done(3, 1), 4);
        assert_eq!(notices(&n), vec![done(3, 1), done(0, 2), pad("Xbox")]);
    }

    #[test]
    fn removed_and_read_ones_go_the_unknown_kinds_stay() {
        let bytes = br#"{"$schema":1,"nextId":3,"items":[{"id":2,"at":3,"read":true,"notice":{"kind":"fromTheFuture"}},{"id":1,"at":2,"read":true,"notice":{"kind":"news","version":"1.0.0"}},{"id":0,"at":1,"read":false,"notice":{"kind":"gamesFound","count":3}}]}"#;
        let mut n = Notifications::parse(bytes).unwrap();
        assert!(n.clear_read());
        assert_eq!(notices(&n), vec![Notice::GamesFound { count: 3 }]);
        assert!(n.remove(&[0]));
        assert!(!n.remove(&[0]));
        assert!(n.list().is_empty());
        assert!(String::from_utf8(n.to_bytes())
            .unwrap()
            .contains("fromTheFuture"));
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
    fn a_removed_update_notice_is_not_offered_again_a_newer_version_is() {
        let mut n = Notifications::default();
        n.offer_update("0.0.17", 1);
        let id = n.list()[0].id;
        assert!(n.remove(&[id]));
        assert!(
            !n.offer_update("0.0.17", 2),
            "the same version stays removed"
        );
        assert!(n.list().is_empty());
        assert!(n.offer_update("0.0.18", 3));
        assert_eq!(notices(&n), vec![update("0.0.18")]);
        // Removed through «Elimina le lette» or «Elimina tutte» the same way.
        n.mark_all_read();
        assert!(n.clear_read());
        assert!(!n.offer_update("0.0.18", 4));
        n.offer_update("0.0.19", 5);
        assert!(n.clear_all());
        assert!(!n.offer_update("0.0.19", 6));
        assert!(n.list().is_empty());
    }

    #[test]
    fn a_problem_already_reported_is_not_recorded_again_until_its_part_recovers() {
        let audio = Notice::Problem {
            part: ProblemPart::Audio,
        };
        let mut n = Notifications::default();
        assert!(n.report_problem(ProblemPart::Audio, 1));
        // Read, the next start finds the part still failing: nothing new, the notice stays read.
        n.mark_all_read();
        assert!(!n.report_problem(ProblemPart::Audio, 2));
        assert!(n.list()[0].read);
        // Removed by the user: it stays removed.
        n.clear_all();
        assert!(!n.report_problem(ProblemPart::Audio, 3));
        assert!(n.list().is_empty());
        // Recovered (resolved in the run, or settled at a start where it works), then failing
        // again: a new notice.
        n.resolve(&Matter::Problem(ProblemPart::Audio));
        assert!(n.report_problem(ProblemPart::Audio, 4));
        assert_eq!(notices(&n), vec![audio.clone()]);
        n.clear_all();
        n.settle(|m| *m != Matter::Problem(ProblemPart::Audio));
        assert!(n.report_problem(ProblemPart::Audio, 5));
        // A settle that keeps the part open keeps it reported.
        n.clear_all();
        n.settle(|_| true);
        assert!(!n.report_problem(ProblemPart::Audio, 6));
    }

    #[test]
    fn a_recovery_is_written_even_when_no_notice_goes() {
        // #470 review: removed by the user, then recovered (in the run, or at a start where it
        // works): the next failure, after a restart, is a new notice.
        type Recover = fn(&mut Store) -> Result<bool, ErrorCode>;
        let recoveries: [Recover; 2] = [
            |s| s.resolve(&Matter::Problem(ProblemPart::Audio)),
            |s| s.settle(|_| false),
        ];
        for recover in recoveries {
            let dir = scratch();
            let path = dir.path("notifications.json");
            let mut store = Store::open(path.clone());
            assert!(store.report_problem(ProblemPart::Audio, 1).unwrap());
            assert!(store.clear_all().unwrap());
            drop(store);
            let mut run2 = Store::open(path.clone());
            assert!(recover(&mut run2).unwrap(), "the recovery is a change");
            drop(run2);
            let mut run3 = Store::open(path);
            assert!(run3.report_problem(ProblemPart::Audio, 3).unwrap());
            assert_eq!(run3.list().unwrap().len(), 1);
        }
    }

    #[test]
    fn a_reported_part_or_removed_update_of_a_newer_build_does_not_spoil_the_file() {
        let bytes = br#"{ "$schema": 1, "nextId": 1, "items": [
            { "id": 0, "at": 1, "read": false, "notice": { "kind": "gamesFound", "count": 2 } }
        ], "reportedProblems": ["audio", "camera"], "dismissedUpdate": { "version": "9" } }"#;
        let mut n = Notifications::parse(bytes).unwrap();
        assert_eq!(n.list().len(), 1);
        assert!(
            !n.report_problem(ProblemPart::Audio, 2),
            "the known part is read"
        );
        assert!(
            n.offer_update("9.0.0", 3),
            "an unreadable dismissal removes nothing"
        );
        let written = String::from_utf8(n.to_bytes()).unwrap();
        assert!(written.contains("\"camera\""), "{written}");
        assert!(Notifications::parse(written.as_bytes()).is_ok());
    }

    #[test]
    fn what_was_removed_or_reported_survives_a_restart() {
        let dir = scratch();
        let path = dir.path("notifications.json");
        let mut store = Store::open(path.clone());
        store.offer_update("0.0.17", 1).unwrap();
        assert!(store.report_problem(ProblemPart::Video, 2).unwrap());
        assert!(store.clear_all().unwrap());
        drop(store);
        let mut again = Store::open(path);
        assert!(!again.offer_update("0.0.17", 3).unwrap());
        assert!(!again.report_problem(ProblemPart::Video, 4).unwrap());
        assert!(again.list().unwrap().is_empty());
    }

    #[test]
    fn clear_all_removes_every_known_one_open_matters_too_and_keeps_unknown_kinds() {
        let bytes = br#"{ "$schema": 1, "nextId": 3, "items": [
            { "id": 2, "at": 5, "read": false, "notice": { "kind": "fromTheFuture" } },
            { "id": 1, "at": 4, "read": false, "notice": { "kind": "problem", "part": "audio" } },
            { "id": 0, "at": 3, "read": true, "notice": { "kind": "controllerConnected", "name": "Pad" } }
        ] }"#;
        let mut n = Notifications::parse(bytes).unwrap();
        assert!(n.clear_all());
        assert!(!n.clear_all());
        assert!(n.list().is_empty());
        assert!(String::from_utf8(n.to_bytes())
            .unwrap()
            .contains("fromTheFuture"));
    }

    #[test]
    fn the_same_controller_connected_again_replaces_its_unread_notice() {
        let mut n = Notifications::default();
        n.put(pad("Xbox"), 1);
        n.put(pad("8BitDo"), 2);
        n.put(pad("Xbox"), 3);
        assert_eq!(notices(&n), vec![pad("Xbox"), pad("8BitDo")]);
        assert_eq!(n.list()[0].at, 3);
        // A read one stays; the next connection is a new notice.
        n.mark_all_read();
        n.put(pad("Xbox"), 4);
        assert_eq!(notices(&n), vec![pad("Xbox"), pad("Xbox"), pad("8BitDo")]);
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

    fn moved(game: &str, uploaded: u32, downloaded: u32) -> Notice {
        Notice::SavesSynced {
            game: GameKey::parse(game).unwrap(),
            title: "Game".into(),
            uploaded,
            downloaded,
        }
    }

    #[test]
    fn a_line_of_the_history_is_born_read_and_the_bells_removals_leave_it() {
        let mut n = Notifications::default();
        n.put(moved("gba:01", 2, 0), 1);
        n.put(pad("Xbox"), 2);
        n.put(
            Notice::SettingsSynced {
                uploaded: 1,
                downloaded: 0,
            },
            3,
        );
        assert_eq!(
            n.list().iter().map(|n| n.read).collect::<Vec<_>>(),
            vec![true, false, true]
        );
        n.mark_all_read();
        assert!(n.clear_read());
        assert_eq!(n.list().len(), 2);
        assert!(!n.clear_all(), "nothing of the bell's left");
        assert_eq!(n.list().len(), 2);
    }

    #[test]
    fn the_history_is_capped_apart_and_pushes_no_notification_out() {
        let mut n = Notifications::default();
        n.put(pad("Xbox"), 0);
        for at in 0..(MAX_LOGGED as u64 + 5) {
            n.put(moved(&format!("gba:{at:02x}"), 1, 0), at);
        }
        let list = n.list();
        assert_eq!(list.len(), MAX_LOGGED + 1);
        assert_eq!(list.last().map(|n| n.notice.clone()), Some(pad("Xbox")));
        assert_eq!(list[0].at, MAX_LOGGED as u64 + 4);
    }

    #[test]
    fn the_same_games_pushes_make_one_line_for_a_while() {
        let mut n = Notifications::default();
        let first = n.put(moved("gba:01", 1, 0), 10);
        n.put(pad("Xbox"), 11);
        assert_eq!(n.put(moved("gba:01", 2, 0), 20), first);
        assert_eq!(notices(&n), vec![moved("gba:01", 2, 0), pad("Xbox")]);
        assert_eq!(n.list()[0].at, 20);
        // Down is another line, another game too, and so is the same push much later.
        assert_ne!(n.put(moved("gba:01", 0, 1), 30), first);
        assert_ne!(n.put(moved("gba:02", 0, 1), 31), first);
        n.put(moved("gba:02", 0, 1), 32 + MERGE_WITHIN_MS);
        assert_eq!(n.list().len(), 5);
    }

    #[test]
    fn an_outage_makes_one_line_until_a_sync_goes_through() {
        let dir = scratch();
        let path = dir.path("notifications.json");
        let offline = SyncProblem::Unreachable;
        let mut store = Store::open(path.clone());
        assert!(store.report_sync_failure(offline, 1).unwrap());
        assert!(!store.report_sync_failure(offline, 2).unwrap());
        drop(store);
        // The app started again, still offline.
        let mut again = Store::open(path);
        assert!(!again.report_sync_failure(offline, 3).unwrap());
        assert_eq!(again.list().unwrap().len(), 1);
        // Another reason is another line; after a sync went through, so is the same one.
        assert!(again
            .report_sync_failure(SyncProblem::DriveFull, 4)
            .unwrap());
        assert!(again.sync_worked().unwrap());
        assert!(!again.sync_worked().unwrap());
        assert!(again
            .report_sync_failure(SyncProblem::DriveFull, 5)
            .unwrap());
        assert_eq!(again.list().unwrap().len(), 3);
    }

    #[test]
    fn a_reason_of_a_newer_build_does_not_spoil_the_file() {
        let bytes = br#"{ "$schema": 1, "nextId": 2, "items": [
            { "id": 1, "at": 2, "read": true, "notice": { "kind": "syncFailed", "reason": "newer" } },
            { "id": 0, "at": 1, "read": false, "notice": { "kind": "syncDone", "uploaded": 1, "downloaded": 0 } }
        ], "reportedSync": "newer" }"#;
        let mut n = Notifications::parse(bytes).unwrap();
        assert_eq!(n.list().len(), 1);
        assert!(n.report_sync_failure(SyncProblem::Unreachable, 3));
        assert!(String::from_utf8(n.to_bytes())
            .unwrap()
            .contains("\"newer\""));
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
