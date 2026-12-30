//! The sync as the app runs it (Trello #31): one [`CloudService`] per run, over a [`DriveApi`],
//! doing what the Cloud screens and the game flow ask, and telling the interface through a
//! [`Notify`] closure. No Tauri here: the app (`app/src-tauri/src/cloud.rs`) hands in the
//! paths, the settings ([`Prefs`]), the library's games and the closure; the tests hand in
//! [`crate::drive::fake::FakeDrive`].
//!
//! - **Before a game starts** ([`CloudService::pull_game`]): Drive's newer saves come down,
//!   one file at a time; «Gioca senza aspettare» ([`CloudService::skip_pull`]) stops the pull
//!   at once: a Drive request under way is abandoned ([`crate::drive::stoppable`]), a file
//!   being written locally is finished first, so nothing is half written and nothing of the
//!   pull runs once the game opens.
//!   Conflicts are listed, never touched: the game starts with this device's files.
//! - **While it runs**: [`CloudService::claim`] writes this device's «in use» marker, again
//!   every [`crate::marker::HEARTBEAT`]. When the app goes to the background (Android) and the
//!   session flushed its exit writes, [`CloudService::push_running`] sends its changes and
//!   leaves the marker and the pending entry as they are (the push after exit still runs).
//! - **After it ended** (its exit writes done): [`CloudService::mark_pending`] records the game
//!   in `sync/state.json` first, then [`CloudService::push_after_exit`] turns its marker to
//!   «closing» (with the push's progress), sends its changes and takes the marker off; only a
//!   push that went through takes the game off the list, so a push cut off (the app quitting, no
//!   network) is done at the next start ([`CloudService::push_pending`]). A push that failed, or
//!   that the settings leave for later, turns the marker to «not uploaded» instead (#195,
//!   [`crate::marker`]); the push's start and end are told on `cloud://push` for the bar at the
//!   bottom of the shell, and its «Riprova» is [`CloudService::push_again`].
//! - **EmuDome's folder** ([`crate::root`]): found by its tag wherever it is. After a sign-in
//!   with no folder remembered, [`CloudService::ask_folder`] raises `chooseFolder` and the app
//!   holds the sync at start until the user picks a folder found ([`CloudService::choose_folder`]),
//!   makes one with a name ([`CloudService::create_folder`]) or leaves it to EmuDome
//!   ([`CloudService::skip_folder`]: the oldest found, else «EmuDome»). Nothing is pulled or
//!   pushed while the question is open, and a listing never answers it (`root::Want::Look`); a
//!   start where it was never answered asks it again ([`CloudService::ask_folder_at_start`]).
//!   The Cloud section renames it ([`CloudService::rename_folder`]). The folders inside it are
//!   named by console and game title ([`crate::layout`]).
//! - **On request**: «Sincronizza ora» ([`CloudService::sync_all`]: the settings, every game's
//!   saves both ways, the library list), the games on Drive ([`CloudService::games`],
//!   upload / download / remove of a game file), the conflicts and their answers.
//! - **Which moments move saves by themselves** ([`Prefs`], [`Moment`]): before a game opens,
//!   after it closes, every few minutes while it runs, when the app goes to the background, at
//!   start; each a setting, all waiting for Wi-Fi on a phone with «Solo con Wi-Fi». What the
//!   user asks for (`Moment::OnRequest`) always runs.
//! - **Stopping** ([`CloudService::cancel`]): «Sincronizza ora», a game file going up or down
//!   stop before their next file or chunk; nothing is left half written on either side (a
//!   resumable upload not finished is no file on Drive; a download not finished is a temporary
//!   file, deleted), and the index records only the files that went through.
//!
//! Data (engineering rule 1): a sync never deletes a local file; a conflict keeps both sides;
//! every file is written with `write_atomic` (a downloaded game through a temporary file,
//! checked against Drive's MD5, then renamed); `sync/state.json` and the index are never
//! written over while they cannot be read. One identity: every game is its [`GameKey`].

use std::any::Any;
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use emudome_core::library::{DevicePlays, GameRecord, OtherDevices, PlayedGame};
use emudome_core::settings::ConsoleId;
use emudome_core::{ErrorCode, GameKey, IoCause};
use futures_util::stream::{self, StreamExt};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value as Json};
use ts_rs::TS;

use crate::activity::{self, Activity};
use crate::drive::stoppable::Stoppable;
use crate::drive::{
    upload_target, DriveApi, GameSource, PendingUpload, Properties, Quota, RemoteFile, Resume,
    UploadKeeper,
};
use crate::index::{RootFolder, SyncIndex};
use crate::layout;
use crate::marker::{self, InUse, Marker, HEARTBEAT};
use crate::retry::{self, Due, Schedule, Stuck, Wait};
use crate::root::{self, Want};
use crate::sync::{
    is_game_save, library_snapshot, Area, Conflict, Device, Direction, Keep, LibraryGame, Outcome,
    QuickSync, Syncer, GAMES_FOLDER, LIBRARY_FOLDER,
};
use crate::time::now_ms;
use crate::SyncError;

/// The layout version written in `sync/state.json`.
const STATE_SCHEMA: u64 = 1;
/// The names of the parts of the sync that are not a game (a game's is its key, which holds a
/// `:`, so no game can have either).
const SETTINGS_AREA: &str = "settings";
const LIBRARY_AREA: &str = "library";
/// How long a list the interface waits for (the games on Drive, the folders) may take: then it
/// fails with `cloudTimedOut` and the interface offers «Riprova», never a bar without an end.
pub const LIST_TIMEOUT: Duration = Duration::from_secs(60);

/// How many devices' library lists a list of the games on Drive reads at once.
const LIST_READS: usize = 4;

/// How long the G05 check before a game opens may take (#188): past it the game opens, and the
/// marker read once it runs still tells another device's (`cloud://in-use`).
pub const LAUNCH_CHECK_LIMIT: Duration = Duration::from_secs(5);

/// How often the retry looks whether something waiting can be tried ([`crate::retry`] says
/// when a try is due).
pub const RETRY_TICK: Duration = Duration::from_secs(5);

/// How long «Gioca senza aspettare» on the wait for another device's push holds for the game's
/// next pull ([`CloudService::skip_next_pull`]): the open that follows it at once.
const SKIP_NEXT_FOR: Duration = Duration::from_secs(60);

/// What a game file coming down needs on the disk besides its own size (#331): room for the
/// library's record, the saves and whatever else the device writes meanwhile.
pub const DOWNLOAD_MARGIN: u64 = 64 * 1024 * 1024;

/// How much room is left on the disk holding a path, in bytes; `None` when the system cannot say
/// (the shell passes `emudome_platform::disk_space`: this crate has no OS code).
pub type FreeSpace = Arc<dyn Fn(&Path) -> Option<u64> + Send + Sync>;

/// The room a download of `size` bytes still lacks when `free` bytes are left: `Some(needed)`
/// (the size and [`DOWNLOAD_MARGIN`]) when `free` is under it, `None` when it fits.
fn missing_room(size: u64, free: u64) -> Option<u64> {
    let needed = size.saturating_add(DOWNLOAD_MARGIN);
    (free < needed).then_some(needed)
}

// ---- What the interface sees ----

/// Who is signed in. TypeScript: `CloudAccount`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudAccount")]
pub struct AccountDto {
    pub name: Option<String>,
    pub email: Option<String>,
}

/// The Cloud section's whole state, sent again on `cloud://status` at every change.
/// TypeScript: `CloudStatus`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudStatus")]
pub struct CloudStatus {
    /// This build has the Google OAuth client (otherwise sync does not exist in it).
    pub configured: bool,
    /// This system can sign in (the desktop; Android in Phase 4).
    pub supported: bool,
    /// A sign-in is kept on this device.
    pub signed_in: bool,
    /// The account, once Drive answered since the sign-in or the start.
    pub account: Option<AccountDto>,
    /// The account's Drive space, as last measured.
    pub quota: Option<Quota>,
    /// Bytes of EmuDome's own files on Drive (saves, settings, games, lists), as last measured:
    /// the «EmuDome» part of the space bar (the rest of `quota.usage` is «altri file»).
    pub emudome_bytes: Option<u64>,
    /// A sync, a pull, a push, an upload or a download is running.
    pub syncing: bool,
    /// The end of the last sync that went through (Unix ms).
    pub last_sync: Option<u64>,
    /// How many games have saves synced from this device (the index's, no Drive call): the
    /// Cloud section's «{n} giochi».
    pub synced_games: u32,
    /// The games with two versions of a save (G04), as the last sync of each found them.
    pub conflicts: Vec<GameKey>,
    /// The games whose changes have not reached Drive yet (pushed at the next sync or start).
    pub pending: Vec<GameKey>,
    /// The last failure (offline E07, access expired E08, Drive full E09, …), cleared by the
    /// next sync that goes through.
    pub error: Option<ErrorCode>,
    /// EmuDome's folder on Drive as last found (its name from Drive); `None` before the first.
    pub folder: Option<FolderRef>,
    /// Just signed in with no folder remembered: the interface asks which folder to use (the
    /// sync at start waits for the answer).
    pub choose_folder: bool,
    /// This system opens the folder on the Drive website (the desktop; not Android).
    pub opens_links: bool,
}

/// EmuDome's folder on Drive, for the Cloud section's row. TypeScript: `CloudFolderRef`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudFolderRef")]
pub struct FolderRef {
    pub id: String,
    pub name: String,
    /// The folder on the Drive website («Apri in Google Drive»).
    pub url: String,
}

impl FolderRef {
    fn of(id: &str, name: &str) -> Self {
        Self {
            id: id.to_owned(),
            name: name.to_owned(),
            url: root::folder_url(id),
        }
    }
}

/// A folder of EmuDome found on Drive, for the folder question. TypeScript: `CloudFolder`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudFolder")]
pub struct FolderDto {
    pub id: String,
    pub name: String,
    /// Drive's `modifiedTime` of the folder (Unix ms).
    pub modified: u64,
    /// The devices whose library list is in it (their names).
    pub devices: Vec<String>,
    /// The folder this device uses now.
    pub current: bool,
}

/// The folder question's data. TypeScript: `CloudFolders`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudFolders")]
pub struct FoldersDto {
    /// EmuDome's folders found on Drive, oldest first.
    pub folders: Vec<FolderDto>,
    /// The name EmuDome proposes for a new folder («EmuDome»).
    pub default_name: String,
}

/// Where a game is, for the list «Giochi su Google Drive». TypeScript: `CloudGameState`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudGameState")]
pub enum GameState {
    /// The game file is here and on Drive («Su entrambi»).
    Both,
    /// Only on Drive («Solo su Drive»): «Scarica».
    DriveOnly,
    /// Only here («Solo qui»): «Carica».
    LocalOnly,
    /// A save of it has two versions («Due versioni»): G04.
    Conflict,
}

/// One game of «Giochi su Google Drive». TypeScript: `CloudGame`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudGame")]
pub struct CloudGame {
    pub id: GameKey,
    pub title: String,
    pub console: ConsoleId,
    /// The game file's size in bytes (this device's, else Drive's): shown before a download.
    pub size: u64,
    pub state: GameState,
    /// The game file is in this device's library.
    pub here: bool,
    /// The game file is on Drive (`EmuDome/games/`).
    pub on_drive: bool,
    /// Its saves folder on Drive has files.
    pub saves_on_drive: bool,
    /// The other devices whose library list has it (their names).
    pub devices: Vec<String>,
}

/// One device of «Dispositivi», from its library list on Drive. TypeScript: `CloudDevice`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudDevice")]
pub struct CloudDevice {
    pub name: String,
    /// When it last wrote its list (Unix ms); `None`: the list does not say, or this device has
    /// none on Drive yet.
    pub updated: Option<u64>,
    pub this_device: bool,
}

/// What an action did to a game's file, so its row is answered without reading Drive again
/// ([`CloudService::game_row`]).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RowChange {
    /// «Carica» went through: the file is on Drive.
    Uploaded,
    /// «Scarica» went through: the file is here.
    Downloaded,
    /// «Rimuovi da Drive» went through: the file is off Drive.
    Removed,
    /// Stopped by its X: nothing moved.
    Unchanged,
}

/// Where a game is, from its conflict and its two places.
fn row_state(conflict: bool, here: bool, on_drive: bool) -> GameState {
    if conflict {
        GameState::Conflict
    } else if here && on_drive {
        GameState::Both
    } else if here {
        GameState::LocalOnly
    } else {
        GameState::DriveOnly
    }
}

/// One side of a game's two versions (G04). TypeScript: `CloudVersion`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudVersion")]
pub struct Version {
    /// The device's name (this one's, or the one that last wrote Drive's copy, if it said).
    pub device: Option<String>,
    /// The newest of its files in conflict (Unix ms).
    pub modified: u64,
    /// The game's play time on that device then, seconds, if known.
    pub play_time: Option<u64>,
    /// Bytes of its files in conflict.
    pub size: u64,
    /// A picture of it: none yet (an in-game save has no thumbnail; reserved for the quick
    /// save's `.png` when one is in conflict).
    pub thumb: Option<String>,
}

/// A game's two versions, for G04. TypeScript: `CloudGameConflict`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudGameConflict")]
pub struct GameConflict {
    pub id: GameKey,
    pub title: String,
    /// Every file of the game changed on both sides.
    pub files: Vec<Conflict>,
    pub local: Version,
    pub remote: Version,
}

/// The answer to G04. TypeScript: `CloudChoice`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudChoice")]
pub enum Choice {
    /// Go on with this device's version; Drive's stays as a copy under `conflicts/`, on Drive and
    /// here, so the game's backups list it.
    Local,
    /// Go on with Drive's version; this device's stays as a copy under `conflicts/` here.
    Remote,
    /// «Tieni entrambe»: this device's goes on, and Drive's is kept on both sides.
    Both,
}

/// What a transfer is doing. TypeScript: `CloudPhase`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudPhase")]
pub enum Phase {
    /// Before a game starts (G03).
    Pulling,
    /// After a game closed (G14).
    Pushing,
    /// «Sincronizza ora», or the sync at start.
    Syncing,
    /// A game file going up.
    Uploading,
    /// A game file coming down.
    Downloading,
    /// The transfer ended (whatever its result: `cloud://status` says if it failed).
    Done,
}

/// `cloud://progress`. TypeScript: `CloudProgress`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudProgress")]
pub struct Progress {
    pub phase: Phase,
    pub game: Option<GameKey>,
    /// The game's title as the library shows it (Drive's for a game only there), so the
    /// interface always says what moves; `None` for no game.
    pub title: Option<String>,
    /// The user can stop it ([`CloudService::cancel`]): «Sincronizza ora» and the sync at start,
    /// a game file going up or down. A pull has G03's «Gioca senza aspettare»; a push of saves
    /// is never stopped.
    pub cancellable: bool,
    /// Bytes moved so far (saves after each file, one above the multipart limit a piece at a
    /// time as it goes up; a game file as it streams down, or a piece at a time going up).
    pub done: u64,
    /// Bytes to move in all (0: nothing to move).
    pub total: u64,
    /// In a sync of several games: this game's place among them, from 1 («2 di 3 giochi»).
    pub step: Option<u32>,
    /// In a sync of several games: how many it moves.
    pub steps: Option<u32>,
}

/// `cloud://in-use`: a game being opened is open on another device (G05). TypeScript:
/// `CloudInUseEvent`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudInUseEvent")]
pub struct InUseEvent {
    pub id: GameKey,
    pub in_use: InUse,
}

/// `cloud://push`: the push after a game closed, or its «Riprova» ([`CloudService::push_again`]),
/// from its start to its end: the bar at the bottom of the shell (#195). Its progress is the
/// `pushing` phase of `cloud://progress`. TypeScript: `CloudPushEvent`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudPushEvent")]
pub struct PushEvent {
    pub id: GameKey,
    /// The game's title as the library shows it.
    pub title: String,
    pub state: PushState,
}

/// Where a push of [`PushEvent`] is. TypeScript: `CloudPushState`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudPushState")]
pub enum PushState {
    /// It started (its progress follows on `cloud://progress`).
    Started,
    /// Every change went up: the game can go on on another device.
    Done,
    /// It failed: the game stays pending, its marker says its saves did not go up.
    Failed { error: ErrorCode },
}

/// What the service tells the interface (the app turns each into its event).
#[derive(Clone, Debug)]
pub enum Notice {
    /// The status changed: send `cloud://status` again.
    Status,
    Progress(Progress),
    /// A game needs G04 (`cloud://conflict`).
    Conflict(GameConflict),
    InUse(InUseEvent),
    Push(PushEvent),
    /// The other devices' library lists were read (#185): their play time, for the library.
    OtherDevices(OtherDevices),
}

/// The closure the notices go to.
pub type Notify = Arc<dyn Fn(Notice) + Send + Sync>;

/// Whether a game is being opened or is open: its files belong to the core, and no sync of
/// them runs beside it ([`CloudService::leave_game`]).
pub type InPlay = Arc<dyn Fn(&GameKey) -> bool + Send + Sync>;

/// Where the saves are now, asked at each run once it holds its area («Cartella dei salvataggi»
/// moves them); `None` while they cannot be used (their folder not there, the file that says
/// where they are unreadable, a move under way): no run touches them then, and what waits to go
/// up stays pending.
pub type SavesRoot = Arc<dyn Fn() -> Option<PathBuf> + Send + Sync>;

/// A run at work on one game's files; [`CloudService::leave_game`] sets its flag.
struct OnGame<'a> {
    runs: &'a Mutex<HashMap<GameKey, Arc<AtomicBool>>>,
    key: GameKey,
    stop: Arc<AtomicBool>,
}

impl OnGame<'_> {
    fn stopped(&self) -> bool {
        self.stop.load(Ordering::SeqCst)
    }
}

impl Drop for OnGame<'_> {
    fn drop(&mut self) {
        let mut runs = self.runs.lock();
        if runs
            .get(&self.key)
            .is_some_and(|f| Arc::ptr_eq(f, &self.stop))
        {
            runs.remove(&self.key);
        }
    }
}

/// What a sync run found besides what it moved.
#[derive(Default)]
struct RunNotes {
    /// A game opening or open was left alone: the sync stays owed.
    left: bool,
    /// Everything was worked through: an error left is one game's own, and the sync is done.
    through: bool,
}

/// What the automatic retry needs from the app, asked at each try.
pub struct RetryContext<'a> {
    /// The settings a run follows, at a console's level (`None`: the global one).
    pub prefs: &'a (dyn Fn(Option<ConsoleId>) -> Prefs + Sync),
    pub library: &'a (dyn Fn() -> Vec<GameRecord> + Sync),
    /// The game opening or open now: its files are in use, and its own push follows its exit.
    pub open: &'a (dyn Fn() -> Option<GameKey> + Sync),
    /// Held while one pending push goes up: what a quit waits for.
    pub hold: &'a (dyn Fn() -> Box<dyn Any + Send> + Sync),
}

// ---- What the app hands in ----

/// A moment the saves may move at by themselves, each its own setting.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Moment {
    /// Before a game opens (`cloud.spull`).
    BeforeLaunch,
    /// After a game closed (`cloud.spush`).
    AfterExit,
    /// Every few minutes while a game runs (`cloud.speriod`).
    WhilePlaying,
    /// The app went to the background with a game open (`cloud.sbg`).
    Background,
    /// The app started, or a sign-in (`cloud.sstart`).
    AtStart,
    /// The user asked: «Sincronizza ora», a conflict's answer. Always allowed.
    OnRequest,
}

/// The `cloud.*` settings a run follows.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Prefs {
    /// `cloud.ssaves`: the games' saves sync.
    pub saves: bool,
    /// `cloud.squick`: which quick saves.
    pub quick: QuickSync,
    /// `cloud.ssettings`: the portable settings sync.
    pub settings: bool,
    /// `cloud.spull`: newer saves come down before a game opens.
    pub pull: bool,
    /// `cloud.spush`: a game's saves go up once it closed (off: it stays pending).
    pub push: bool,
    /// `cloud.speriod`: how often the open game's saves go up while it runs; `None`: never.
    pub every: Option<Duration>,
    /// `cloud.sbg`: the open game's saves go up when the app goes to the background.
    pub background: bool,
    /// `cloud.sstart`: the pending pushes, the settings and the library list at start.
    pub start: bool,
    /// What the network allows now (the app asks the system and `cloud.swifi`: [`reach`]).
    pub reach: Reach,
}

/// The device's network as the sync sees it (the app maps the platform's answer to it).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Connection {
    /// No usable network (airplane mode, Wi-Fi off and no mobile data).
    Offline,
    /// Wi-Fi or wired: costs nothing to use.
    Unmetered,
    /// Mobile data or a metered hotspot.
    Metered,
}

/// What the network allows the automatic moments to do now.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reach {
    /// Go ahead.
    Open,
    /// A network that is paid for by the amount, with «Solo con Wi-Fi» (`cloud.swifi`) on: the
    /// automatic moments wait.
    Held,
    /// No network at all: what would ask Drive before a game opens (the in-use check, the pull,
    /// the marker's claim) is skipped at once, whatever `cloud.swifi` says.
    Offline,
}

/// The decision: `connection` and `wifi_only` (`cloud.swifi`) to what the sync does. No network
/// is [`Reach::Offline`] whatever the setting; a metered one is held only when `wifi_only`.
pub fn reach(connection: Connection, wifi_only: bool) -> Reach {
    match connection {
        Connection::Offline => Reach::Offline,
        Connection::Metered if wifi_only => Reach::Held,
        Connection::Metered | Connection::Unmetered => Reach::Open,
    }
}

impl Prefs {
    /// There is no network at all now: nothing asks Drive before a game opens.
    pub fn offline(&self) -> bool {
        self.reach == Reach::Offline
    }

    /// Whether the in-use check before a game opens (G05) is worth asking Drive: its saves move by
    /// themselves ([`Prefs::games_sync_by_themselves`]) and there is a network.
    pub fn launch_check_needed(&self) -> bool {
        self.games_sync_by_themselves() && !self.offline()
    }

    /// Whether the saves may move by themselves at `moment` (what the user asks always may).
    /// With no network ([`Reach::Offline`]) the moments are still allowed: a push after exit is
    /// tried and fails, the game staying pending; what is skipped is what a game waits for
    /// before it opens ([`Prefs::offline`]).
    pub fn allows(&self, moment: Moment) -> bool {
        if moment == Moment::OnRequest {
            return true;
        }
        if self.reach == Reach::Held {
            return false;
        }
        match moment {
            Moment::BeforeLaunch => self.pull,
            Moment::AfterExit => self.push,
            Moment::WhilePlaying => self.every.is_some(),
            Moment::Background => self.background,
            Moment::AtStart => self.start,
            Moment::OnRequest => true,
        }
    }

    /// Whether a game's saves move by themselves at any moment while it is played: its «in use»
    /// marker is kept (G05) only then.
    pub fn games_sync_by_themselves(&self) -> bool {
        self.saves && (self.pull || self.push || self.every.is_some() || self.background)
    }
}

impl Default for Prefs {
    fn default() -> Self {
        Self {
            saves: true,
            quick: QuickSync::All,
            settings: true,
            pull: true,
            push: true,
            every: Some(Duration::from_secs(10 * 60)),
            background: true,
            start: true,
            reach: Reach::Open,
        }
    }
}

/// The folders the service works in.
#[derive(Clone, Debug)]
pub struct Paths {
    /// `<app data>/saves`: one folder per game (`<console>/<hex>/`).
    pub saves_root: PathBuf,
    /// `<app data>/settings`: the portable settings (never `local-settings/`).
    pub settings: PathBuf,
    /// `<app data>/sync`: the index and `state.json`.
    pub sync: PathBuf,
    /// Where a downloaded game file goes (`<app local data>/games`, one folder per console).
    pub games: PathBuf,
}

/// A game as the interface names it, for the texts of a notice.
#[derive(Clone, Debug)]
pub struct GameRef {
    pub key: GameKey,
    pub title: String,
    /// This device's play time, seconds.
    pub play_time: Option<u64>,
}

// ---- What is kept: sync/state.json ----

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StateData {
    #[serde(rename = "$schema", default)]
    schema: u64,
    #[serde(default)]
    pending: BTreeSet<GameKey>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    last_sync: Option<u64>,
    #[serde(default)]
    conflicts: BTreeMap<GameKey, Vec<Conflict>>,
    /// When each game's saves last went up, or were found equal on Drive, through a run that
    /// went through (Unix ms): the game details' «Inviati …» (#190). Older files have none.
    #[serde(default)]
    pushed: BTreeMap<GameKey, u64>,
    /// The resumable uploads (a game file going up) an exit or a failure interrupted, by target
    /// (`crate::drive::upload_target`): the session Drive holds, to go on from after a restart
    /// (#332). One per target, replaced; the ones older than [`UPLOAD_LIFE`] dropped. Older
    /// files have none; none is not written.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    uploads: BTreeMap<String, PendingUpload>,
    /// A whole sync that did not go through, run again by the retry. Older files have none.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    owed: Option<Owed>,
    #[serde(flatten)]
    other: Map<String, Json>,
}

/// Which whole sync is owed; the full one covers the light one.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Owed {
    /// The one at start: the settings and this device's library list.
    Light,
    /// «Sincronizza ora», or the one after a sign-in: every game's saves too.
    All,
}

/// `sync/state.json`: the pending pushes, the last sync, the conflicts found. Same rules as the
/// index: not valid JSON → moved aside and started empty (a pending push then waits for the
/// next «Sincronizza ora», which pushes every change all the same); there but unreadable, or
/// made unreadable after it was read (checked before each write) → never written over, every
/// change refused.
struct StateFile {
    path: PathBuf,
    data: StateData,
    unreadable: Option<(IoCause, String)>,
}

impl StateFile {
    fn open(dir: &Path) -> Self {
        let path = dir.join("state.json");
        let (data, unreadable) = Self::read(&path);
        Self {
            path,
            data,
            unreadable,
        }
    }

    fn read(path: &Path) -> (StateData, Option<(IoCause, String)>) {
        let failed = |e: &std::io::Error| Some((IoCause::of(e), e.to_string()));
        match std::fs::read(path) {
            Ok(bytes) => match serde_json::from_slice::<StateData>(&bytes) {
                Ok(data) => (data, None),
                Err(e) => {
                    log::warn!("cloud: {} is not valid ({e}): set aside", path.display());
                    let aside = path.with_extension("json.unreadable");
                    if let Err(e) = std::fs::rename(path, &aside) {
                        return (StateData::default(), failed(&e));
                    }
                    (StateData::default(), None)
                }
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => (StateData::default(), None),
            Err(e) => (StateData::default(), failed(&e)),
        }
    }

    fn change(&mut self, f: impl FnOnce(&mut StateData)) -> Result<(), SyncError> {
        if self.unreadable.is_some() {
            let (data, unreadable) = Self::read(&self.path);
            if let Some((cause, e)) = unreadable {
                self.unreadable = Some((cause, e.clone()));
                return Err(SyncError::IndexReadFailed(
                    cause,
                    format!("{}: {e}", self.path.display()),
                ));
            }
            self.data = data;
            self.unreadable = None;
        }
        // Read once and written from memory: a file made unreadable since (a permission taken
        // away, a lock held elsewhere) is never written over; it is read again at the next change.
        if let Err(e) = emudome_core::check_readable(&self.path) {
            log::warn!(
                "cloud: {} cannot be read ({e}): not written",
                self.path.display()
            );
            let cause = IoCause::of(&e);
            self.unreadable = Some((cause, e.to_string()));
            return Err(SyncError::IndexReadFailed(
                cause,
                format!("{}: {e}", self.path.display()),
            ));
        }
        f(&mut self.data);
        self.data.schema = STATE_SCHEMA;
        let mut bytes = serde_json::to_vec_pretty(&self.data).map_err(SyncError::local_other)?;
        bytes.push(b'\n');
        emudome_core::write_atomic(&self.path, &bytes).map_err(|e| SyncError::local(&self.path, &e))
    }
}

/// How long a kept upload session is worth asking Drive about: Drive forgets a session after a
/// week, so a day's margin.
const UPLOAD_LIFE: Duration = Duration::from_secs(6 * 24 * 60 * 60);

/// The resumable uploads' keeper: `sync/state.json`, written through [`StateFile::change`] (the
/// atomic write, never over a file that cannot be read). A failed write is logged, never fatal:
/// the upload then begins from its first byte next time.
struct StateKeeper(Arc<Mutex<StateFile>>);

impl StateKeeper {
    fn young(pending: &PendingUpload, now: u64) -> bool {
        u128::from(now.saturating_sub(pending.opened)) < UPLOAD_LIFE.as_millis()
    }

    fn log_failure(what: &str, result: Result<(), SyncError>) {
        if let Err(e) = result {
            log::warn!("cloud: the upload session could not be {what}: {e:?}");
        }
    }
}

impl UploadKeeper for StateKeeper {
    fn recall(&self, target: &str) -> Option<PendingUpload> {
        let now = now_ms();
        let state = self.0.lock();
        state
            .data
            .uploads
            .get(target)
            .filter(|p| Self::young(p, now))
            .cloned()
    }

    fn keep(&self, target: &str, pending: &PendingUpload) {
        let now = now_ms();
        let result = self.0.lock().change(|d| {
            d.uploads.retain(|_, p| Self::young(p, now));
            d.uploads.insert(target.to_owned(), pending.clone());
        });
        Self::log_failure("kept", result);
    }

    fn forget(&self, target: &str) {
        let mut state = self.0.lock();
        if !state.data.uploads.contains_key(target) {
            return;
        }
        let result = state.change(|d| {
            d.uploads.remove(target);
        });
        Self::log_failure("forgotten", result);
    }
}

/// What lives only for the run.
#[derive(Default)]
struct Live {
    account: Option<AccountDto>,
    quota: Option<Quota>,
    emudome_bytes: Option<u64>,
    /// Runs in progress.
    busy: u32,
    error: Option<ErrorCode>,
    /// The index's folder, copied when it may have changed.
    folder: Option<RootFolder>,
    /// The folder question is waiting for the user.
    choose_folder: bool,
    /// The index's games with saves synced, copied with the folder.
    synced_games: u32,
    /// How long what waits holds back ([`crate::retry`]).
    retry: Schedule,
    /// The games failing by themselves, each with its own wait ([`Stuck`]).
    stuck: HashMap<GameKey, Stuck>,
    /// The games whose push was told as failed: a retry that sends them says so.
    told_failed: BTreeSet<GameKey>,
}

/// Lowers `busy` when a run ends, however it ends, and tells the interface: the status a run's
/// `finish` sent still counted it (`syncing`), and nothing else would send it again (a failed
/// «Carica» left «Sincronizza ora» disabled and the card «in corso» until the next run).
struct Busy<'a> {
    live: &'a Mutex<Live>,
    notify: &'a Notify,
}

impl Drop for Busy<'_> {
    fn drop(&mut self) {
        {
            let mut live = self.live.lock();
            live.busy = live.busy.saturating_sub(1);
        }
        (self.notify)(Notice::Status);
    }
}

/// One part of the sync a run works on (a game's saves, the settings, the library list): its
/// lock, and what the run holding it is (for the log of whoever waits).
struct AreaSlot {
    lock: Arc<tokio::sync::Mutex<()>>,
    holder: Mutex<&'static str>,
}

impl Default for AreaSlot {
    fn default() -> Self {
        Self {
            lock: Arc::new(tokio::sync::Mutex::new(())),
            holder: Mutex::new("run"),
        }
    }
}

/// What a run holds while it works on one part of the sync ([`CloudService::lock_area`]).
struct AreaGuard<'a> {
    _gate: tokio::sync::RwLockReadGuard<'a, ()>,
    _held: tokio::sync::OwnedMutexGuard<()>,
}

/// The sync service of this run.
pub struct CloudService<D> {
    drive: D,
    paths: Paths,
    /// Where the saves are now: `paths.saves_root`, or what the app says
    /// ([`CloudService::with_saves_root`]).
    saves_root: SavesRoot,
    device_name: String,
    notify: Notify,
    /// The index, shared by every run: each call to it is short, never across a Drive call
    /// (`crate::index`).
    index: SyncIndex,
    /// What keeps two runs off the same files: one lock per game (and `settings`, `library`),
    /// held while a run works on that part ([`CloudService::lock_area`]).
    areas: Mutex<HashMap<String, Arc<AreaSlot>>>,
    /// Shared by every run on a part of the sync, exclusive for a change of EmuDome's folder
    /// (the entries describe the old one).
    folder_gate: tokio::sync::RwLock<()>,
    state: Arc<Mutex<StateFile>>,
    live: Mutex<Live>,
    /// The pulls before launch that «Gioca senza aspettare» can stop, by game.
    skips: Mutex<HashMap<GameKey, Arc<AtomicBool>>>,
    /// The games whose next pull is skipped, and since when ([`CloudService::skip_next_pull`]).
    skip_next: Mutex<HashMap<GameKey, Instant>>,
    /// The games' titles as the library shows them, learnt from what the app hands in: the
    /// names of their folders on Drive (`crate::layout`).
    titles: Mutex<BTreeMap<GameKey, String>>,
    /// The same titles as shown (not cleaned for a file name), for the progress notices.
    shown: Mutex<BTreeMap<GameKey, String>>,
    /// The transfers the user can stop, by game (`None`: «Sincronizza ora» / the sync at start).
    cancels: Mutex<HashMap<Option<GameKey>, Arc<AtomicBool>>>,
    /// The rows of the last list of the games on Drive, each changed by the actions since: an
    /// action answers its row from here, never by reading Drive again (#187).
    rows: Mutex<BTreeMap<GameKey, CloudGame>>,
    /// The devices of the last list of the games on Drive.
    devices: Mutex<Vec<CloudDevice>>,
    /// The room left on a disk, asked before a download begins (none: never checked).
    free_space: Option<FreeSpace>,
    /// Which games are opening or open, as the app knows it.
    in_play: Option<InPlay>,
    /// Where what «Attività» records goes (none: nothing is told).
    activity: Option<activity::Record>,
    /// The games a run is at work on now.
    runs: Mutex<HashMap<GameKey, Arc<AtomicBool>>>,
}

/// The account flags only the app knows (build, system, credential store).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Flags {
    pub configured: bool,
    pub supported: bool,
    pub signed_in: bool,
    /// This system opens a link in the browser («Apri in Google Drive»: the desktop).
    pub opens_links: bool,
}

impl<D: DriveApi> CloudService<D> {
    pub fn new(drive: D, paths: Paths, device_name: String, notify: Notify) -> Self {
        let index = SyncIndex::open(&paths.sync);
        let live = Live {
            folder: index.root(),
            synced_games: index.synced_games(),
            ..Live::default()
        };
        Self {
            index,
            areas: Mutex::new(HashMap::new()),
            folder_gate: tokio::sync::RwLock::new(()),
            state: Arc::new(Mutex::new(StateFile::open(&paths.sync))),
            drive,
            saves_root: {
                let root = paths.saves_root.clone();
                Arc::new(move || Some(root.clone()))
            },
            paths,
            device_name,
            notify,
            live: Mutex::new(live),
            skips: Mutex::new(HashMap::new()),
            skip_next: Mutex::new(HashMap::new()),
            titles: Mutex::new(BTreeMap::new()),
            shown: Mutex::new(BTreeMap::new()),
            cancels: Mutex::new(HashMap::new()),
            rows: Mutex::new(BTreeMap::new()),
            devices: Mutex::new(Vec::new()),
            free_space: None,
            in_play: None,
            activity: None,
            runs: Mutex::new(HashMap::new()),
        }
    }

    /// The saves are where `saves_root` says at each run ([`SavesRoot`]), not at a path fixed
    /// when the service was made.
    #[must_use]
    pub fn with_saves_root(mut self, saves_root: SavesRoot) -> Self {
        self.saves_root = saves_root;
        self
    }

    #[must_use]
    pub fn with_in_play(mut self, in_play: InPlay) -> Self {
        self.in_play = Some(in_play);
        self
    }

    /// What moved and whether the sync went through is told to `record` ([`Activity`]).
    #[must_use]
    pub fn with_activity(mut self, record: activity::Record) -> Self {
        self.activity = Some(record);
        self
    }

    fn log_activity(&self, activity: Activity) {
        if let Some(record) = &self.activity {
            record(activity);
        }
    }

    /// `game`'s saves moved as `out` says; nothing when none did.
    fn log_saves(&self, game: &GameKey, title: &str, out: &Outcome) {
        if out.pushed.is_empty() && out.pulled.is_empty() {
            return;
        }
        self.log_activity(Activity::Saves {
            game: game.clone(),
            title: title.to_owned(),
            uploaded: count(out.pushed.len()),
            downloaded: count(out.pulled.len()),
        });
    }

    /// A sync did not go through with `e` (not one the user stopped).
    fn log_failure(&self, e: &SyncError) {
        if let Some(problem) = activity::problem_of(e) {
            self.log_activity(Activity::Failed(problem));
        }
    }

    /// `game`'s files for a run that holds its area, unless it is opening or open. Registered
    /// before that is asked, so a game opened meanwhile is seen either here or by
    /// [`CloudService::leave_game`].
    fn take_closed(&self, game: &GameKey) -> Option<OnGame<'_>> {
        let stop = Arc::new(AtomicBool::new(false));
        self.runs.lock().insert(game.clone(), stop.clone());
        let on = OnGame {
            runs: &self.runs,
            key: game.clone(),
            stop,
        };
        let in_play = self.in_play.as_ref().is_some_and(|f| f(game));
        (!in_play).then_some(on)
    }

    /// `game` is opening (the app says so first, [`InPlay`]): a run at work on its saves
    /// stops, a Drive call under way abandoned and a file being written finished, and this
    /// returns once nothing of that run touches the game. At once when none is.
    pub async fn leave_game(&self, game: &GameKey) {
        let running = self.runs.lock().get(game).cloned();
        let Some(stop) = running else {
            return;
        };
        stop.store(true, Ordering::SeqCst);
        drop(self.lock_area(game.as_str(), "open", None).await);
    }

    /// The service checks the disk's room with `free_space` before a game file comes down.
    #[must_use]
    pub fn with_free_space(mut self, free_space: FreeSpace) -> Self {
        self.free_space = Some(free_space);
        self
    }

    /// Keeps the titles of `library`'s games for their folders on Drive.
    fn learn_titles(&self, library: &[GameRecord]) {
        let mut titles = self.titles.lock();
        let mut shown = self.shown.lock();
        for g in library {
            if let Some(t) = layout::clean_title(g.shown_title()) {
                titles.insert(g.id.clone(), t);
                shown.insert(g.id.clone(), g.shown_title().to_owned());
            }
        }
    }

    /// Keeps `game`'s title (a key shown for want of a title is none).
    fn learn_title(&self, game: &GameRef) {
        if let Some(t) = layout::clean_title(&game.title) {
            self.titles.lock().insert(game.key.clone(), t);
            self.shown
                .lock()
                .insert(game.key.clone(), game.title.clone());
        }
    }

    /// A transfer the user can stop starts: its flag, cleared (`game` `None`: a whole sync).
    fn cancel_flag(&self, game: Option<&GameKey>) -> Arc<AtomicBool> {
        let flag = Arc::new(AtomicBool::new(false));
        self.cancels.lock().insert(game.cloned(), flag.clone());
        flag
    }

    /// The transfer of `flag` ended: it can no longer be stopped.
    fn drop_cancel(&self, game: Option<&GameKey>, flag: &Arc<AtomicBool>) {
        let key = game.cloned();
        let mut cancels = self.cancels.lock();
        if cancels.get(&key).is_some_and(|f| Arc::ptr_eq(f, flag)) {
            cancels.remove(&key);
        }
    }

    /// The X of a transfer: «Sincronizza ora» or the sync at start (`game` `None`), or the game
    /// file of `game` going up or down, stops before its next file or chunk (the one moving
    /// finishes, or is thrown away whole). False: nothing of it is running.
    pub fn cancel(&self, game: Option<&GameKey>) -> bool {
        match self.cancels.lock().get(&game.cloned()) {
            Some(flag) => {
                flag.store(true, Ordering::SeqCst);
                true
            }
            None => false,
        }
    }

    /// The titles learnt so far, for one syncer.
    fn titles(&self) -> BTreeMap<GameKey, String> {
        self.titles.lock().clone()
    }

    /// The folder question is waiting for the user: nothing is pulled into this device or
    /// written into a folder on Drive until it is answered (the answer may be another folder).
    fn folder_pending(&self) -> bool {
        let pending = self.live.lock().choose_folder;
        if pending {
            log::info!("cloud: the folder question is open: nothing moves until it is answered");
        }
        pending
    }

    pub fn drive(&self) -> &D {
        &self.drive
    }

    /// The status, with the account flags the app knows. The folder is read from the index again.
    pub fn status(&self, flags: Flags) -> CloudStatus {
        self.copy_folder();
        let live = self.live.lock();
        let state = self.state.lock();
        let signed = flags.configured && flags.supported && flags.signed_in;
        CloudStatus {
            configured: flags.configured,
            supported: flags.supported,
            signed_in: signed,
            account: live.account.clone().filter(|_| signed),
            quota: live.quota.filter(|_| signed),
            emudome_bytes: live.emudome_bytes.filter(|_| signed),
            syncing: live.busy > 0,
            last_sync: state.data.last_sync,
            synced_games: live.synced_games,
            conflicts: state.data.conflicts.keys().cloned().collect(),
            pending: state.data.pending.iter().cloned().collect(),
            error: live.error.clone(),
            folder: live
                .folder
                .as_ref()
                .filter(|_| signed)
                .map(|f| FolderRef::of(&f.id, &f.name)),
            choose_folder: live.choose_folder && signed,
            opens_links: flags.opens_links,
        }
    }

    /// Forgets what belonged to the account (signed out): its name, space and last failure.
    /// The files and the index stay: signing in again goes on from them.
    pub fn signed_out(&self) {
        let mut live = self.live.lock();
        live.account = None;
        live.quota = None;
        live.emudome_bytes = None;
        live.error = None;
        live.choose_folder = false;
        live.retry = Schedule::default();
        live.stuck.clear();
        live.told_failed.clear();
        drop(live);
        self.set_owed(|_| None);
        self.rows.lock().clear();
        (self.notify)(Notice::Status);
    }

    /// Copies the index's folder and game count for the status (the index is read for a moment,
    /// whatever runs are going).
    fn copy_folder(&self) {
        let folder = self.index.root();
        let synced = self.index.synced_games();
        let mut live = self.live.lock();
        live.folder = folder;
        live.synced_games = synced;
    }

    fn begin(&self) -> Busy<'_> {
        self.live.lock().busy += 1;
        (self.notify)(Notice::Status);
        Busy {
            live: &self.live,
            notify: &self.notify,
        }
    }

    /// Records the end of a run: its failure (kept for the status), or a success (clears the last
    /// failure). A transfer the user stopped is neither: the last failure stays as it was.
    fn finish<T>(
        &self,
        game: Option<&GameKey>,
        result: Result<T, SyncError>,
    ) -> Result<T, SyncError> {
        let result = result.map_err(|e| self.with_room_left(e));
        self.copy_folder();
        match &result {
            Ok(_) => {
                let mut live = self.live.lock();
                live.error = None;
                live.retry.worked();
                drop(live);
                self.log_activity(Activity::Worked);
            }
            // Neither is something wrong with Drive: the status keeps no error.
            Err(e @ (SyncError::Cancelled | SyncError::GameOpen)) => {
                log::info!("cloud: {e} ({game:?})");
            }
            Err(e) => {
                let code = ErrorCode::from(e.clone());
                log::warn!("cloud: {e}");
                self.live.lock().error = Some(code);
            }
        }
        (self.notify)(Notice::Status);
        result
    }

    /// A write that found the disk full ([`SyncError::local_write`]) says how much room is left
    /// by the saves, when the system tells.
    fn with_room_left(&self, e: SyncError) -> SyncError {
        if let SyncError::NoRoom { needed, free: 0 } = e {
            let ask = self.free_space.as_ref();
            let free = ask
                .and_then(|ask| self.saves_root().ok().and_then(|root| ask(&root)))
                .unwrap_or(0);
            return SyncError::NoRoom { needed, free };
        }
        e
    }

    fn progress(&self, phase: Phase, game: Option<&GameKey>, done: u64, total: u64) {
        let title = game.and_then(|g| self.shown.lock().get(g).cloned());
        (self.notify)(Notice::Progress(progress_notice(
            phase, game, title, done, total,
        )));
    }

    /// A sync's progress on `game`, the `step`-th of `steps` games («2 di 3 giochi»).
    fn sync_progress(&self, game: &GameKey, (step, steps): (u32, u32), done: u64, total: u64) {
        let title = self.shown.lock().get(game).cloned();
        (self.notify)(Notice::Progress(Progress {
            step: Some(step),
            steps: Some(steps),
            ..progress_notice(Phase::Syncing, Some(game), title, done, total)
        }));
    }

    /// The right to work on `area` (a game's key, `settings`, `library`): waited for while
    /// another run works on the same part, and while EmuDome's folder is being changed; a run on
    /// another game is never waited for, and the index is not held (it is only read and written
    /// for a moment, [`crate::index`]). `what` names the run for the log and for whoever waits
    /// for it. `None` once `cancel` is set while waiting. A wait is logged once, with what it
    /// waits for, and how long it lasted when it ends.
    async fn lock_area(
        &self,
        area: &str,
        what: &'static str,
        cancel: Option<&AtomicBool>,
    ) -> Option<AreaGuard<'_>> {
        let started = Instant::now();
        let slot = self
            .areas
            .lock()
            .entry(area.to_owned())
            .or_default()
            .clone();
        let mut told = false;
        let gate = loop {
            if cancel.is_some_and(|c| c.load(Ordering::SeqCst)) {
                return None;
            }
            match tokio::time::timeout(Duration::from_millis(50), self.folder_gate.read()).await {
                Ok(gate) => break gate,
                Err(_) => {
                    if !told {
                        log::info!(
                            "cloud: {what} of {area} waits for the change of EmuDome's folder"
                        );
                        told = true;
                    }
                }
            }
        };
        let held = loop {
            if cancel.is_some_and(|c| c.load(Ordering::SeqCst)) {
                return None;
            }
            match tokio::time::timeout(Duration::from_millis(50), slot.lock.clone().lock_owned())
                .await
            {
                Ok(held) => break held,
                Err(_) => {
                    if !told {
                        log::info!(
                            "cloud: {what} of {area} waits for the {} of it under way",
                            *slot.holder.lock()
                        );
                        told = true;
                    }
                }
            }
        };
        *slot.holder.lock() = what;
        if told {
            log::info!(
                "cloud: {what} of {area} waited {} ms",
                started.elapsed().as_millis()
            );
        }
        Some(AreaGuard {
            _gate: gate,
            _held: held,
        })
    }

    /// Where the saves are now ([`SavesRoot`]); a local error while they cannot be used, which
    /// leaves what waits to go up pending.
    fn saves_root(&self) -> Result<PathBuf, SyncError> {
        (self.saves_root)().ok_or_else(|| {
            log::info!("cloud: the saves cannot be used now, they are left alone");
            SyncError::Local(
                IoCause::NotFound,
                "the saves' folder cannot be used now".to_owned(),
            )
        })
    }

    /// Holds every run off the saves while they move to another folder («Cartella dei
    /// salvataggi», `emudome_core::saves_move`): `None` while a run is under way, even between two
    /// games of a sync (the move is refused, it never waits for one). Runs that start while the
    /// guard is held wait for it, then build their area from where the saves are by then: the
    /// index and `sync/` name each game's files relative to its folder, never by a path.
    pub fn hold_runs(&self) -> Option<tokio::sync::RwLockWriteGuard<'_, ()>> {
        if self.live.lock().busy > 0 {
            return None;
        }
        self.folder_gate.try_write().ok()
    }

    /// The saves are taken from another folder as they are (`saves_relocate`): the base of every
    /// game is forgotten, so a side that differs from Drive is a conflict, never a push of older
    /// saves over newer ones ([`SyncIndex::forget_games`]). Called with [`Self::hold_runs`]
    /// held. A move (a verified copy) keeps the base: the bytes are the same.
    pub fn forget_game_bases(&self) -> Result<usize, SyncError> {
        self.index.forget_games()
    }

    /// EmuDome's folder is about to change (chosen, made, renamed, remembered at the first
    /// write): waits for the runs under way, and holds the new ones back until it is done.
    async fn lock_folder_change(&self) -> tokio::sync::RwLockWriteGuard<'_, ()> {
        let Ok(guard) = self.folder_gate.try_write() else {
            log::info!("cloud: the change of EmuDome's folder waits for the runs under way");
            return self.folder_gate.write().await;
        };
        guard
    }

    fn device(&self, index: &SyncIndex) -> Result<Device, SyncError> {
        let id = index.device_id()?;
        Ok(Device {
            id,
            name: self.device_name.clone(),
        })
    }

    /// `game`'s area, from where the saves are now: built once the run holds its area, so a move
    /// of the saves that ended meanwhile is seen.
    fn game_area(
        &self,
        game: &GameRef,
        prefs: &Prefs,
        play_time: Option<u64>,
    ) -> Result<Area, SyncError> {
        let mut props = Properties::new();
        if let Some(t) = play_time {
            props.insert("playTime".into(), t.to_string());
        }
        Ok(Area::game(&self.saves_root()?, &game.key, props)
            .with_title(Some(&game.title))
            .with_quick(prefs.quick))
    }

    /// Keeps what a run found about `game`'s conflicts, and tells the interface of new ones.
    fn record_conflicts(&self, game: &GameRef, conflicts: Vec<Conflict>) -> Result<(), SyncError> {
        let before = self.state.lock().data.conflicts.get(&game.key).cloned();
        if before.as_ref() == Some(&conflicts) || (before.is_none() && conflicts.is_empty()) {
            return Ok(());
        }
        let found = !conflicts.is_empty();
        let listed = conflicts.clone();
        self.state.lock().change(|d| {
            if conflicts.is_empty() {
                d.conflicts.remove(&game.key);
            } else {
                d.conflicts.insert(game.key.clone(), conflicts);
            }
        })?;
        if found {
            (self.notify)(Notice::Conflict(game_conflict(
                game,
                listed,
                &self.device_name,
            )));
        }
        Ok(())
    }

    // ---- The account ----

    /// Asks Drive for the account and its space (after a sign-in, at start, at a sync).
    pub async fn refresh_account(&self) -> Result<(), SyncError> {
        let account = self.drive.account().await;
        let account = self.finish(None, account)?;
        let quota = self.drive.quota().await;
        let quota = self.finish(None, quota)?;
        let mut live = self.live.lock();
        live.account = Some(AccountDto {
            name: account.name,
            email: account.email,
        });
        live.quota = Some(quota);
        drop(live);
        (self.notify)(Notice::Status);
        Ok(())
    }

    /// Every file under EmuDome's folder (found, never made, never remembered: a listing does
    /// not answer the folder question, [`Want::Look`]).
    async fn tree(&self) -> Result<DriveTree, SyncError> {
        let (root, _) = self.listing_base().await?;
        DriveTree::read(&self.drive, root.as_deref()).await
    }

    /// EmuDome's folder and this device's id for a listing. A list the user waits for (the games
    /// on Drive) never waits for a «Sincronizza ora» or a push: the index is only read for a
    /// moment (the cause of a list loading for minutes, when a run held it whole).
    async fn listing_base(&self) -> Result<(Option<String>, String), SyncError> {
        let root = root::resolve(&self.drive, &self.index, Want::Look).await?;
        let id = self.index.device_id()?;
        Ok((root.map(|f| f.id), id))
    }

    // ---- EmuDome's folder ----

    /// Right after a sign-in: with no folder remembered, the interface is to ask which one to
    /// use (`chooseFolder`), and the caller holds the sync at start. False: a folder is known.
    pub async fn ask_folder(&self) -> bool {
        let known = self.index.root().is_some();
        if !known {
            self.raise_folder_question();
        }
        !known
    }

    /// At a start with a sign-in kept: the question is asked again when it was never answered
    /// (no folder remembered, nothing ever synced: the app closed while it was open). A device
    /// that synced before folders were remembered adopts its old folder instead, as before.
    pub async fn ask_folder_at_start(&self) -> bool {
        let ask = self.index.root().is_none() && !self.index.has_entries();
        if ask {
            self.raise_folder_question();
        }
        ask
    }

    fn raise_folder_question(&self) {
        self.live.lock().choose_folder = true;
        (self.notify)(Notice::Status);
    }

    /// The folder question put off: EmuDome uses the oldest folder found, else makes «EmuDome»,
    /// remembered now (else, offline, at the first write).
    pub async fn skip_folder(&self) {
        self.live.lock().choose_folder = false;
        let change = self.lock_folder_change().await;
        let result = root::resolve(&self.drive, &self.index, Want::Write).await;
        drop(change);
        if let Err(e) = result {
            log::info!("cloud: the folder is remembered at the first write ({e})");
        }
        self.copy_folder();
        (self.notify)(Notice::Status);
    }

    /// The folders of EmuDome on Drive (tagged anywhere, or the older versions' `EmuDome` in
    /// «My Drive»), oldest first, with the devices that published their list in each.
    pub async fn folders(&self) -> Result<FoldersDto, SyncError> {
        let result = within(LIST_TIMEOUT, "the folders", async {
            let found = root::candidates(&self.drive).await?.all();
            let current = self.index.root().map(|r| r.id);
            let mut out = Vec::with_capacity(found.len());
            for f in found {
                let devices = self.devices_in(&f.id).await?;
                out.push(FolderDto {
                    current: current.as_deref() == Some(f.id.as_str()),
                    id: f.id,
                    name: f.name,
                    modified: f.modified,
                    devices,
                });
            }
            Ok(FoldersDto {
                folders: out,
                default_name: root::DEFAULT_NAME.to_owned(),
            })
        })
        .await;
        match result {
            Ok(rows) => Ok(rows),
            Err(e) => self.finish(None, Err(e)),
        }
    }

    /// The names of the devices whose library list is in `folder`'s `library/`.
    async fn devices_in(&self, folder: &str) -> Result<Vec<String>, SyncError> {
        let Some(lists) = self
            .drive
            .find(folder, LIBRARY_FOLDER)
            .await?
            .filter(|f| f.folder)
        else {
            return Ok(Vec::new());
        };
        let mut names: Vec<String> = self
            .drive
            .list(&lists.id)
            .await?
            .into_iter()
            .filter(|f| !f.folder)
            .filter_map(|f| f.app_properties.get("deviceName").cloned())
            .collect();
        names.sort();
        names.dedup();
        Ok(names)
    }

    /// «Usa questa cartella»: the folder `id` (one of [`CloudService::folders`]) becomes
    /// EmuDome's on this device. Another folder than before: the conflicts found in the old one
    /// are dropped (the next sync looks again, with no base).
    pub async fn choose_folder(&self, id: &str) -> Result<FolderRef, SyncError> {
        let result = async {
            let change = self.lock_folder_change().await;
            let before = self.index.root().map(|r| r.id);
            let folder = root::choose(&self.drive, &self.index, id).await?;
            drop(change);
            self.folder_changed(before.as_deref(), &folder.id)?;
            Ok(folder)
        }
        .await;
        self.folder_answered(result)
    }

    /// «Crea la cartella»: a new folder named `name` (trimmed, not empty) in «My Drive»,
    /// EmuDome's from now on.
    pub async fn create_folder(&self, name: &str) -> Result<FolderRef, SyncError> {
        let result = async {
            let change = self.lock_folder_change().await;
            let before = self.index.root().map(|r| r.id);
            let folder = root::create(&self.drive, &self.index, name).await?;
            drop(change);
            self.folder_changed(before.as_deref(), &folder.id)?;
            Ok(folder)
        }
        .await;
        self.folder_answered(result)
    }

    /// «Rinomina la cartella»: EmuDome's folder gets the name `name` (trimmed, not empty) on
    /// Drive.
    pub async fn rename_folder(&self, name: &str) -> Result<FolderRef, SyncError> {
        let result = async { root::rename(&self.drive, &self.index, name).await }.await;
        let folder = self.finish(None, result)?;
        Ok(FolderRef::of(&folder.id, &folder.name))
    }

    /// The conflicts found in another folder say nothing about this one.
    fn folder_changed(&self, before: Option<&str>, now: &str) -> Result<(), SyncError> {
        if before.is_some_and(|b| b != now) {
            self.state.lock().change(|d| d.conflicts.clear())?;
        }
        Ok(())
    }

    fn folder_answered(
        &self,
        result: Result<RemoteFile, SyncError>,
    ) -> Result<FolderRef, SyncError> {
        if result.is_ok() {
            self.live.lock().choose_folder = false;
        }
        let folder = self.finish(None, result)?;
        Ok(FolderRef::of(&folder.id, &folder.name))
    }

    // ---- The game flow ----

    /// The flag «Gioca senza aspettare» sets for `game`'s next pull.
    fn skip_flag(&self, game: &GameKey) -> Arc<AtomicBool> {
        let flag = Arc::new(AtomicBool::new(false));
        self.skips.lock().insert(game.clone(), flag.clone());
        flag
    }

    /// «Gioca senza aspettare»: the pull before `game` starts stops at once, a Drive request
    /// under way abandoned (a file being written locally is finished first). False: no pull of
    /// it is running.
    pub fn skip_pull(&self, game: &GameKey) -> bool {
        match self.skips.lock().get(game) {
            Some(flag) => {
                flag.store(true, Ordering::SeqCst);
                true
            }
            None => false,
        }
    }

    /// «Gioca senza aspettare» while the game waits for another device's push (#195): the game
    /// opens now with this device's saves, so its next pull, if it comes within
    /// [`SKIP_NEXT_FOR`], moves nothing (Drive's saves are half way there).
    pub fn skip_next_pull(&self, game: &GameKey) {
        self.skip_next.lock().insert(game.clone(), Instant::now());
    }

    /// Whether `game` is open on another device (G05): asked before it opens, while the loading
    /// scene shows. One request (#188): the game's folder found by its tag carries the marker;
    /// EmuDome's folder and this device's id are the ones known, so a run (a sync at start,
    /// the last game's push) is never waited for. Past [`LAUNCH_CHECK_LIMIT`]
    /// the game opens: the marker read at its start ([`CloudService::claim`]) still tells.
    pub async fn launch_check(&self, game: &GameKey) -> Result<InUse, SyncError> {
        self.launch_check_within(game, LAUNCH_CHECK_LIMIT).await
    }

    /// [`CloudService::launch_check`] with its time limit.
    pub async fn launch_check_within(
        &self,
        game: &GameKey,
        limit: Duration,
    ) -> Result<InUse, SyncError> {
        match within(limit, "the in-use check", self.in_use_now(game)).await {
            Err(SyncError::TimedOut(what)) => {
                log::info!("cloud: {game} opens without {what}: it took too long");
                Ok(InUse::Free)
            }
            result => self.finish(Some(game), result),
        }
    }

    async fn in_use_now(&self, game: &GameKey) -> Result<InUse, SyncError> {
        let (root, device) = self.launch_base().await?;
        let Some(root) = root else {
            return Ok(InUse::Free);
        };
        let folder = layout::find_game(&self.drive, &root, game).await?;
        let held = folder
            .as_ref()
            .and_then(|f| Marker::read(&f.app_properties));
        Ok(marker::in_use(held.as_ref(), &device, now_ms()))
    }

    /// EmuDome's folder and this device's id for the launch check: the remembered folder, with
    /// no Drive call; else as a listing finds them.
    async fn launch_base(&self) -> Result<(Option<String>, String), SyncError> {
        if let Some(root) = self.index.root().map(|r| r.id) {
            let id = self.index.device_id()?;
            return Ok((Some(root), id));
        }
        self.listing_base().await
    }

    /// Before `game` starts: Drive's newer saves come here (G03, progress on
    /// `cloud://progress`), unless the settings say otherwise. Conflicts are kept for G04 and
    /// the game starts with this device's files.
    pub async fn pull_game(&self, prefs: &Prefs, game: &GameRef) -> Result<Outcome, SyncError> {
        if !(prefs.saves && prefs.allows(Moment::BeforeLaunch)) || self.folder_pending() {
            return Ok(Outcome::default());
        }
        if prefs.offline() {
            log::info!(
                "cloud: no network, {} opens without its pull and the in-use check",
                game.key
            );
            return Ok(Outcome::default());
        }
        let skipped = self.skip_next.lock().remove(&game.key);
        if skipped.is_some_and(|at| at.elapsed() < SKIP_NEXT_FOR) {
            log::info!(
                "cloud: {} opens without its pull: asked not to wait",
                game.key
            );
            return Ok(Outcome::default());
        }
        self.learn_title(game);
        let skip = self.skip_flag(&game.key);
        let _busy = self.begin();
        self.progress(Phase::Pulling, Some(&game.key), 0, 0);
        let result = match self.pull_inner(prefs, game, &skip).await {
            // «Gioca senza aspettare» cut a Drive call under way: the game opens now with this
            // device's files, the pull left for the next time. Not a failure.
            Err(SyncError::Cancelled) if skip.load(Ordering::SeqCst) => {
                log::info!(
                    "cloud: {} opens without its pull: asked not to wait",
                    game.key
                );
                Ok(Outcome::default())
            }
            result => result,
        };
        self.skips.lock().remove(&game.key);
        self.progress(Phase::Done, Some(&game.key), 0, 0);
        if let Err(e) = &result {
            self.log_failure(e);
        }
        self.finish(Some(&game.key), result)
    }

    /// The pull's work. «Gioca senza aspettare» (`skip`) stops it at once: while it waits for
    /// another run's index, between two files, and in the middle of a Drive call (the call is
    /// abandoned: [`Stoppable`]). It never stops it in the middle of writing a local file: a
    /// file is written after its download returned and before the next call, and the pull ends
    /// only once that write is done, so nothing of the pull runs once the game opens.
    async fn pull_inner(
        &self,
        prefs: &Prefs,
        game: &GameRef,
        skip: &AtomicBool,
    ) -> Result<Outcome, SyncError> {
        let Some(held) = self.lock_area(game.key.as_str(), "pull", Some(skip)).await else {
            return Ok(Outcome::default());
        };
        let device = self.device(&self.index)?;
        let area = self.game_area(game, prefs, None)?;
        let key = game.key.clone();
        let progress =
            move |done: u64, total: u64| self.progress(Phase::Pulling, Some(&key), done, total);
        let titles = self.titles();
        let drive = Stoppable::new(&self.drive, skip);
        let out = Syncer::new(&drive, &self.index, device)
            .with_titles(&titles)
            .with_cancel(skip)
            .with_progress(&progress)
            .pull_before_launch(&area)
            .await?;
        drop(held);
        self.log_saves(&game.key, &game.title, &out);
        self.record_conflicts(game, out.conflicts.clone())?;
        Ok(out)
    }

    /// While `game` runs: this device's «in use» marker, written at the start and again every
    /// heartbeat. At the start (`first`), a marker of another device is told on `cloud://in-use`
    /// (the game was opened without the G05 question: startup, «Open with»).
    pub async fn claim(&self, prefs: &Prefs, game: &GameKey, first: bool) -> Result<(), SyncError> {
        self.claim_unless(prefs, game, first, None).await
    }

    /// [`CloudService::claim`], nothing once `stop` is set: a beat that waited for the push of
    /// the closed game must not mark it open again.
    async fn claim_unless(
        &self,
        prefs: &Prefs,
        game: &GameKey,
        first: bool,
        stop: Option<&AtomicBool>,
    ) -> Result<(), SyncError> {
        if !prefs.games_sync_by_themselves() || self.folder_pending() {
            return Ok(());
        }
        if prefs.offline() {
            log::info!("cloud: no network, {game}'s «in use» marker is not claimed now");
            return Ok(());
        }
        let Some(_held) = self.lock_area(game.as_str(), "heartbeat", stop).await else {
            return Ok(());
        };
        if stop.is_some_and(|s| s.load(Ordering::SeqCst)) {
            return Ok(());
        }
        let device = self.device(&self.index)?;
        let area = Area::game(&self.saves_root()?, game, Properties::new());
        let now = now_ms();
        let titles = self.titles();
        let mut syncer = Syncer::new(&self.drive, &self.index, device).with_titles(&titles);
        if first {
            match syncer.in_use(&area, now).await? {
                InUse::Free | InUse::Here => {}
                in_use @ (InUse::Elsewhere { .. }
                | InUse::Closing { .. }
                | InUse::NotUploaded { .. }) => {
                    (self.notify)(Notice::InUse(InUseEvent {
                        id: game.clone(),
                        in_use,
                    }));
                }
            }
        }
        syncer.claim(&area, now).await
    }

    /// While `game` runs: claims its marker now, then again every [`HEARTBEAT`], until `stop` is
    /// set (looked at every second). A failed beat is logged and tried at the next one. `prefs`
    /// is read at every beat, so a game opened with no network claims its marker (and tells
    /// another device's, `first`) at the first beat that finds one.
    pub async fn heartbeat(
        &self,
        prefs: impl Fn() -> Prefs + Sync,
        game: &GameKey,
        stop: &AtomicBool,
    ) {
        let mut first = true;
        while !stop.load(Ordering::SeqCst) {
            let now = prefs();
            if now.offline() {
                log::info!("cloud: no network, heartbeat of {game} waits");
            } else {
                if let Err(e) = self.claim_unless(&now, game, first, Some(stop)).await {
                    log::info!("cloud: heartbeat of {game}: {e}");
                }
                first = false;
            }
            let mut waited = 0;
            while waited < HEARTBEAT && !stop.load(Ordering::SeqCst) {
                tokio::time::sleep(Duration::from_secs(1)).await;
                waited += 1000;
            }
        }
    }

    /// After `game`'s thread ended (its exit writes done), before its push: the game joins the
    /// pending list, so a push that cannot finish is done at the next start. Writes one small
    /// file; no network.
    pub fn mark_pending(&self, game: &GameKey) -> Result<(), SyncError> {
        let result = self.state.lock().change(|d| {
            d.pending.insert(game.clone());
        });
        (self.notify)(Notice::Status);
        result
    }

    /// After `game` closed, as the settings say (`cloud.spush`, «Solo con Wi-Fi»): its push
    /// ([`CloudService::push_game`], told on `cloud://push`), or nothing: it stays pending for
    /// the next start or «Sincronizza ora», and its marker says its saves did not go up. With its
    /// saves not synced it leaves the pending list either way.
    pub async fn push_after_exit(
        &self,
        prefs: &Prefs,
        game: &GameRef,
    ) -> Result<Outcome, SyncError> {
        if prefs.saves && !prefs.allows(Moment::AfterExit) {
            log::info!("cloud: {} stays pending (no push after exit)", game.key);
            // The marker was kept while it ran only when its saves move by themselves.
            if prefs.games_sync_by_themselves() && !self.folder_pending() {
                if let Err(e) = self.mark_not_uploaded(game).await {
                    log::info!("cloud: {} still marked open: {e}", game.key);
                }
            }
            return Ok(Outcome::default());
        }
        // Not asked whether the game is in use: this is its own exit's push, run while the
        // session that ended may still hold its files.
        self.push_with(prefs, game, true, false).await
    }

    /// «Riprova» on the bar of a push after exit that failed (#195): `game`'s push again,
    /// whatever the moment settings say (the user asked), told on `cloud://push`. Not for the
    /// open game (the app refuses it).
    pub async fn push_again(&self, prefs: &Prefs, game: &GameRef) -> Result<Outcome, SyncError> {
        self.push_with(prefs, game, true, true).await
    }

    /// `game`'s «in use» marker of this device says its saves did not go up (the push after
    /// exit will not run now).
    async fn mark_not_uploaded(&self, game: &GameRef) -> Result<(), SyncError> {
        let Some(_held) = self.lock_area(game.key.as_str(), "marker", None).await else {
            return Ok(());
        };
        let device = self.device(&self.index)?;
        let area = Area::game(&self.saves_root()?, &game.key, Properties::new());
        let titles = self.titles();
        Syncer::new(&self.drive, &self.index, device)
            .with_titles(&titles)
            .mark_not_uploaded(&area, now_ms())
            .await
    }

    /// `game`'s changes go up (G14) and its marker goes, whatever the moment settings say (a
    /// pending push at start, or after exit through [`CloudService::push_after_exit`]). Only a
    /// push that went through takes it off the pending list.
    pub async fn push_game(&self, prefs: &Prefs, game: &GameRef) -> Result<Outcome, SyncError> {
        self.push_with(prefs, game, false, true).await
    }

    /// [`CloudService::push_game`]; `tell`: its start and end on `cloud://push` too (the end
    /// before the status, so the interface tells a failure once, on its bar). `closed_only`: a
    /// pending push, which leaves a game that is opening or open as it is.
    async fn push_with(
        &self,
        prefs: &Prefs,
        game: &GameRef,
        tell: bool,
        closed_only: bool,
    ) -> Result<Outcome, SyncError> {
        if !prefs.saves {
            // Nothing of it syncs: it waits for nothing either.
            let result = self.state.lock().change(|d| {
                d.pending.remove(&game.key);
            });
            (self.notify)(Notice::Status);
            return result.map(|()| Outcome::default());
        }
        if self.folder_pending() {
            // Stays pending: pushed once the question is answered.
            return Ok(Outcome::default());
        }
        self.learn_title(game);
        let _busy = self.begin();
        if tell {
            self.tell_push(game, PushState::Started);
        }
        self.progress(Phase::Pushing, Some(&game.key), 0, 0);
        let result = self.push_inner(prefs, game, closed_only).await;
        self.progress(Phase::Done, Some(&game.key), 0, 0);
        // Before anyone is told: the status that follows lists the game as waiting.
        if let Err(e) = &result {
            self.keep_waiting(&game.key, e);
        }
        if tell {
            let state = match &result {
                Ok(Some(_)) => Some(PushState::Done),
                // Left alone, the game opening: the push after its exit tells.
                Ok(None) => None,
                Err(e) => Some(PushState::Failed {
                    error: ErrorCode::from(e.clone()),
                }),
            };
            if let Some(state) = state {
                self.tell_push(game, state);
            }
        }
        self.finish(Some(&game.key), result.map(Option::unwrap_or_default))
    }

    fn tell_push(&self, game: &GameRef, state: PushState) {
        {
            let mut live = self.live.lock();
            match state {
                PushState::Failed { .. } => {
                    live.told_failed.insert(game.key.clone());
                }
                PushState::Started | PushState::Done => {
                    live.told_failed.remove(&game.key);
                }
            }
        }
        (self.notify)(Notice::Push(PushEvent {
            id: game.key.clone(),
            title: game.title.clone(),
            state,
        }));
    }

    /// The push's work; `None`: nothing was done, the marker and the pending entry as they
    /// were (`closed_only` and the game opening or open, or opened while it ran).
    async fn push_inner(
        &self,
        prefs: &Prefs,
        game: &GameRef,
        closed_only: bool,
    ) -> Result<Option<Outcome>, SyncError> {
        let waiting = std::time::Instant::now();
        // Another run on the same game (a heartbeat, a pull, a sync) delays the push's first
        // byte (the bar says «getting the files ready» meanwhile, #237); a run on another game
        // does not.
        // Held until what went is recorded: a game opening waits for that too.
        let Some(_held) = self.lock_area(game.key.as_str(), "push", None).await else {
            return Ok(None);
        };
        let on = if closed_only {
            let Some(on) = self.take_closed(&game.key) else {
                return Ok(None);
            };
            Some(on)
        } else {
            None
        };
        // Set only for a pending push, by a game opening.
        let stop = on.as_ref().map(|o| o.stop.clone()).unwrap_or_default();
        log::info!(
            "cloud: push of {} starts after {} ms waiting for its game",
            game.key,
            waiting.elapsed().as_millis()
        );
        let device = self.device(&self.index)?;
        let area = self.game_area(game, prefs, game.play_time)?;
        let key = game.key.clone();
        let progress =
            move |done: u64, total: u64| self.progress(Phase::Pushing, Some(&key), done, total);
        let titles = self.titles();
        let drive = Stoppable::new(&self.drive, &stop);
        let pushed = Syncer::new(&drive, &self.index, device)
            .with_titles(&titles)
            .with_progress(&progress)
            .push_after_exit(&area, now_ms())
            .await;
        let out = match pushed {
            Ok(out) if !stop.load(Ordering::SeqCst) => out,
            Err(e) if !stop.load(Ordering::SeqCst) => return Err(e),
            Ok(_) | Err(_) => {
                log::info!("cloud: {} stays pending, it is opening", game.key);
                return Ok(None);
            }
        };
        self.log_saves(&game.key, &game.title, &out);
        self.record_conflicts(game, out.conflicts.clone())?;
        if out.unsent {
            return Err(SyncError::ChangedWhileSending);
        }
        self.state.lock().change(|d| {
            d.pending.remove(&game.key);
            d.pushed.insert(game.key.clone(), now_ms());
            if !out.pushed.is_empty() {
                d.last_sync = Some(now_ms());
            }
        })?;
        self.live.lock().stuck.remove(&game.key);
        Ok(Some(out))
    }

    /// While `game` runs, at `moment` (Android going to the background once the session flushed
    /// its exit writes, where the process may be killed without another word, or every few
    /// minutes): its changes go up (G14's progress), its «in use» marker stays, and it stays
    /// pending: the push after its exit still runs and sends what changed since. Nothing when
    /// the settings leave that moment out.
    pub async fn push_running(
        &self,
        prefs: &Prefs,
        game: &GameRef,
        moment: Moment,
    ) -> Result<Outcome, SyncError> {
        if !(prefs.saves && prefs.allows(moment)) || self.folder_pending() {
            return Ok(Outcome::default());
        }
        self.learn_title(game);
        let _busy = self.begin();
        self.progress(Phase::Pushing, Some(&game.key), 0, 0);
        let result = self.push_running_inner(prefs, game).await;
        self.progress(Phase::Done, Some(&game.key), 0, 0);
        if let Err(e) = &result {
            self.log_failure(e);
        }
        self.finish(Some(&game.key), result)
    }

    async fn push_running_inner(
        &self,
        prefs: &Prefs,
        game: &GameRef,
    ) -> Result<Outcome, SyncError> {
        let Some(held) = self.lock_area(game.key.as_str(), "push", None).await else {
            return Ok(Outcome::default());
        };
        let device = self.device(&self.index)?;
        let area = self.game_area(game, prefs, game.play_time)?;
        let key = game.key.clone();
        let progress =
            move |done: u64, total: u64| self.progress(Phase::Pushing, Some(&key), done, total);
        let titles = self.titles();
        let out = Syncer::new(&self.drive, &self.index, device)
            .with_titles(&titles)
            .with_progress(&progress)
            .push_while_running(&area)
            .await?;
        drop(held);
        self.log_saves(&game.key, &game.title, &out);
        self.record_conflicts(game, out.conflicts.clone())?;
        self.state.lock().change(|d| {
            if !out.unsent {
                d.pushed.insert(game.key.clone(), now_ms());
            }
            if !out.pushed.is_empty() {
                d.last_sync = Some(now_ms());
            }
        })?;
        Ok(out)
    }

    /// At start: the pushes a previous run could not finish. `games` names them (the library;
    /// a game it does not know is pushed under its key). `open`: the game running now, left for
    /// its own push.
    pub async fn push_pending(
        &self,
        prefs: &Prefs,
        games: &[GameRef],
        open: Option<&GameKey>,
    ) -> Result<usize, SyncError> {
        let pending: Vec<GameKey> = self.state.lock().data.pending.iter().cloned().collect();
        let mut done = 0;
        for key in pending.into_iter().filter(|k| Some(k) != open) {
            let game = games
                .iter()
                .find(|g| g.key == key)
                .cloned()
                .unwrap_or_else(|| GameRef {
                    title: key.to_string(),
                    key,
                    play_time: None,
                });
            match self.push_game(prefs, &game).await {
                Ok(_) => done += 1,
                // Its own failure: it waits, the others go.
                Err(e) if retry::of_one_game(&e) => {
                    log::info!("cloud: {} still waits: {e}", game.key);
                }
                Err(e) => return Err(e),
            }
        }
        Ok(done)
    }

    // ---- What waits, and its retry ----

    /// `key`'s saves did not go: it waits on the pending list, whatever took it off meanwhile,
    /// and the retry holds back as `e` says, only this game when the failure is its own.
    fn keep_waiting(&self, key: &GameKey, e: &SyncError) {
        let kept = self.state.lock().change(|d| {
            d.pending.insert(key.clone());
        });
        if let Err(s) = kept {
            log::warn!("cloud: {key} not kept as pending: {s}");
        }
        if retry::of_one_game(e) {
            let mut live = self.live.lock();
            live.stuck
                .entry(key.clone())
                .or_default()
                .failed(Instant::now());
        } else {
            self.hold_back(e);
        }
    }

    fn hold_back(&self, e: &SyncError) {
        self.live
            .lock()
            .retry
            .failed(retry::wait_after(e), Instant::now());
    }

    /// Changes which whole sync is owed; written only when it changes.
    fn set_owed(&self, f: impl Fn(Option<Owed>) -> Option<Owed>) {
        let mut state = self.state.lock();
        if state.unreadable.is_none() && f(state.data.owed) == state.data.owed {
            return;
        }
        // Worked out inside: a file that could not be read is read again first.
        if let Err(e) = state.change(|d| d.owed = f(d.owed)) {
            log::warn!("cloud: the sync to run again not kept: {e}");
        }
    }

    /// How the whole sync `kind` ended: gone through, it is no longer owed (a light one does
    /// not pay an owed full one), unless it `left` a game that was opening or open; failed, it
    /// is owed; stopped by the user, nothing is.
    fn note_sync(&self, kind: Owed, error: Option<&SyncError>, left: bool) {
        match error {
            None if left => self.set_owed(|owed| owed.max(Some(kind))),
            None => self.set_owed(|owed| owed.filter(|o| *o > kind)),
            // Stopped: what this kind covers is dropped, not a full sync owed behind a light one.
            Some(e) if retry::wait_after(e) == Wait::No => {
                self.set_owed(|owed| owed.filter(|o| *o > kind));
            }
            Some(_) => self.set_owed(|owed| owed.max(Some(kind))),
        }
    }

    /// The sync at start could not begin (`why`: Drive not reached): the retry runs it.
    pub fn owe_sync(&self, all_games: bool, why: &SyncError) {
        let kind = if all_games { Owed::All } else { Owed::Light };
        self.set_owed(|owed| owed.max(Some(kind)));
        self.log_failure(why);
    }

    /// The last failure says Drive cannot be reached.
    fn unreachable_now(&self) -> bool {
        matches!(
            self.live.lock().error,
            Some(ErrorCode::CloudOffline | ErrorCode::CloudTimedOut)
        )
    }

    /// Whether anything may be waiting: no I/O, no call.
    pub fn waiting(&self) -> bool {
        let unreachable = self.unreachable_now();
        let state = self.state.lock();
        unreachable || !state.data.pending.is_empty() || state.data.owed.is_some()
    }

    /// Looks every [`RETRY_TICK`] whether what waits can be tried
    /// ([`CloudService::retry_waiting`]); never returns. `active`: sync can run (signed in).
    /// `done`: what a try moved.
    pub async fn keep_retrying(
        &self,
        active: &(dyn Fn() -> bool + Sync),
        context: &RetryContext<'_>,
        done: &(dyn Fn(Moved) + Sync),
    ) {
        loop {
            tokio::time::sleep(RETRY_TICK).await;
            if !active() {
                continue;
            }
            if let Some(moved) = self.retry_waiting(context, Instant::now()).await {
                done(moved);
            }
        }
    }

    /// One try of what waits, at `now`, when it is due: the pending pushes (never the open
    /// game's, and only while the settings and the network allow a push after exit), then the
    /// whole sync that did not go through. Drive is asked first (its account; its space while it
    /// is full), so a try with no connection shows nothing moving. `None`: nothing went further
    /// than that.
    pub async fn retry_waiting(&self, context: &RetryContext<'_>, now: Instant) -> Option<Moved> {
        if !self.waiting() {
            return None;
        }
        {
            let live = self.live.lock();
            // A run under way does the work, or its end says what is left; and its X stays
            // the one that stops it.
            if live.choose_folder || live.busy > 0 {
                return None;
            }
        }
        let general = (context.prefs)(None);
        let due = self.live.lock().retry.due(!general.offline(), now);
        if due == Due::No {
            return None;
        }
        let open = (context.open)();
        let pending: Vec<GameKey> = self.state.lock().data.pending.iter().cloned().collect();
        let games: Vec<(GameKey, Prefs)> = pending
            .into_iter()
            .filter(|k| Some(k) != open.as_ref())
            .filter(|k| self.live.lock().stuck.get(k).is_none_or(|s| s.due(now)))
            .map(|k| {
                let prefs = (context.prefs)(Some(k.console()));
                (k, prefs)
            })
            .filter(|(_, prefs)| prefs.saves && prefs.allows(Moment::AfterExit))
            .collect();
        // The owed sync waits for the open game to close: it is one of the games it syncs.
        let owed = self.state.lock().data.owed.filter(|owed| {
            open.is_none()
                && match owed {
                    Owed::All => general.reach != Reach::Held,
                    Owed::Light => general.allows(Moment::AtStart),
                }
        });
        if games.is_empty() && owed.is_none() && !self.unreachable_now() {
            // Held back by the settings, say: not asked about at every tick.
            self.live.lock().retry.idle(now);
            return None;
        }
        let reached = match due {
            Due::No => return None,
            Due::Try => self.drive.account().await.map(|_| ()),
            Due::Room(needed) => match self.room_for(needed).await {
                Ok(true) => {
                    self.live.lock().retry.room_made();
                    Ok(())
                }
                Ok(false) => {
                    self.live.lock().retry.failed(Wait::Room { needed }, now);
                    return None;
                }
                Err(e) => Err(e),
            },
        };
        if let Err(e) = reached {
            self.live.lock().retry.failed(retry::wait_after(&e), now);
            let _ = self.finish::<()>(None, Err(e));
            return None;
        }
        let library = (context.library)();
        self.learn_titles(&library);
        // What holds everything back, and what one game failed with by itself.
        let mut failed: Option<SyncError> = None;
        let mut of_a_game: Option<SyncError> = None;
        for (key, prefs) in games {
            let record = library.iter().find(|g| g.id == key);
            let game = GameRef {
                title: record.map_or_else(|| key.to_string(), |g| g.shown_title().to_owned()),
                play_time: record.map(|g| g.play_time_secs),
                key,
            };
            let _held = (context.hold)();
            if let Err(e) = self.retry_push(&prefs, &game).await {
                log::info!("cloud: {} still waits: {e}", game.key);
                if retry::of_one_game(&e) {
                    self.keep_waiting(&game.key, &e);
                    of_a_game = Some(e);
                    continue;
                }
                let wait = retry::wait_after(&e);
                let stop = retry::unreachable(&e) || wait == Wait::SignIn;
                if stop || failed.as_ref().is_none_or(|f| wait > retry::wait_after(f)) {
                    failed = Some(e);
                }
                if stop {
                    break;
                }
            }
        }
        let mut moved = Moved::default();
        if let Some(owed) = owed.filter(|_| failed.is_none()) {
            let open = (context.open)();
            let all_games = owed == Owed::All;
            match self
                .sync_run(&general, &library, open.as_ref(), all_games)
                .await
            {
                Ok(out) => moved = out,
                Err(e) if retry::of_one_game(&e) => of_a_game = Some(e),
                Err(e) => failed = Some(e),
            }
        }
        match failed {
            Some(e) => {
                self.live.lock().retry.failed(retry::wait_after(&e), now);
                let _ = self.finish::<()>(None, Err(e));
            }
            None => {
                let unknown = self.live.lock().account.is_none();
                if unknown {
                    if let Err(e) = self.refresh_account().await {
                        log::debug!("cloud: account not read after the retry: {e}");
                    }
                }
                // Last: the status keeps what a game failed with.
                let _ = self.finish(None, of_a_game.map_or(Ok(()), Err));
                self.live.lock().retry.rest(now);
            }
        }
        Some(moved)
    }

    /// Whether Drive has `needed` bytes free now; its space is kept for the status.
    async fn room_for(&self, needed: u64) -> Result<bool, SyncError> {
        let quota = self.drive.quota().await?;
        self.live.lock().quota = Some(quota);
        // A refusal that named no size still needs some room.
        Ok(quota.fits(needed.max(1)))
    }

    /// One pending push of the retry: its progress shown, its failure left to the caller. One
    /// whose bar said it failed says it went.
    async fn retry_push(&self, prefs: &Prefs, game: &GameRef) -> Result<(), SyncError> {
        self.learn_title(game);
        let _busy = self.begin();
        self.progress(Phase::Pushing, Some(&game.key), 0, 0);
        let result = self.push_inner(prefs, game, true).await;
        self.progress(Phase::Done, Some(&game.key), 0, 0);
        if result?.is_none() {
            return Ok(());
        }
        let told = self.live.lock().told_failed.contains(&game.key);
        if told {
            self.tell_push(game, PushState::Done);
        }
        Ok(())
    }

    // ---- «Sincronizza ora» ----

    /// The settings, every game's saves both ways (the open one left out: its files are in
    /// use), this device's library list, the account and its space.
    pub async fn sync_all(
        &self,
        prefs: &Prefs,
        library: &[GameRecord],
        open: Option<&GameKey>,
    ) -> Result<Moved, SyncError> {
        // The user asked: no game is left waiting out its failures.
        self.live.lock().stuck.clear();
        let result = self.sync_run(prefs, library, open, true).await;
        if let Err(e) = &result {
            self.hold_back(e);
        }
        result
    }

    /// At start (and after a sign-in): the pushes a previous run left pending, then the
    /// settings and this device's library list. The other games' saves wait for their own
    /// launch or for «Sincronizza ora». Nothing with `cloud.sstart` off (or waiting for Wi-Fi).
    pub async fn sync_start(
        &self,
        prefs: &Prefs,
        library: &[GameRecord],
        open: Option<&GameKey>,
    ) -> Result<Moved, SyncError> {
        if !prefs.allows(Moment::AtStart) {
            return Ok(Moved::default());
        }
        let games: Vec<GameRef> = library
            .iter()
            .map(|g| GameRef {
                key: g.id.clone(),
                title: g.shown_title().to_owned(),
                play_time: Some(g.play_time_secs),
            })
            .collect();
        self.learn_titles(library);
        if let Err(e) = self.push_pending(prefs, &games, open).await {
            // The settings and the library list were not reached either.
            self.note_sync(Owed::Light, Some(&e), false);
            self.log_failure(&e);
            return Err(e);
        }
        let result = self.sync_run(prefs, library, open, false).await;
        if let Err(e) = &result {
            self.hold_back(e);
        }
        result
    }

    async fn sync_run(
        &self,
        prefs: &Prefs,
        library: &[GameRecord],
        open: Option<&GameKey>,
        all_games: bool,
    ) -> Result<Moved, SyncError> {
        self.learn_titles(library);
        if self.folder_pending() {
            return Ok(Moved::default());
        }
        let _busy = self.begin();
        let cancel = self.cancel_flag(None);
        self.progress(Phase::Syncing, None, 0, 0);
        let mut notes = RunNotes::default();
        let result = self
            .sync_all_inner(prefs, library, open, all_games, &cancel, &mut notes)
            .await;
        self.drop_cancel(None, &cancel);
        self.progress(Phase::Done, None, 0, 0);
        let kind = if all_games { Owed::All } else { Owed::Light };
        // Worked through: the game that failed waits on the pending list, not the whole sync.
        let error = result.as_ref().err().filter(|_| !notes.through);
        self.note_sync(kind, error, notes.left);
        let result = self.finish(None, result);
        if let Err(e) = &result {
            self.log_failure(e);
        }
        if result.is_ok() {
            // The space bar and the account after what this sync moved. A failure is already
            // in the status and the activity (`finish`).
            if let Err(e) = self.refresh_account().await {
                log::debug!("cloud: account not refreshed after the sync: {e}");
            }
        }
        result
    }

    /// The sync's work; `cancel` (its X) stops it before the next file, and then before the
    /// next game: what went through is recorded, the rest stays as it was (a game whose files did
    /// not all move stays pending), and the last sync's time is not moved.
    async fn sync_all_inner(
        &self,
        prefs: &Prefs,
        library: &[GameRecord],
        open: Option<&GameKey>,
        all_games: bool,
        cancel: &AtomicBool,
        notes: &mut RunNotes,
    ) -> Result<Moved, SyncError> {
        let stopped = || cancel.load(Ordering::SeqCst);
        let mut moved = Moved::default();
        // The first failure of one game's own: told at the end.
        let mut failed: Option<SyncError> = None;
        let device = self.device(&self.index)?;
        let now = now_ms();
        let titles = self.titles();
        // Each part of the sync is held only while it is worked on: a game's pull or push is
        // never kept waiting for the games after it, nor the index for the whole run.
        if prefs.settings {
            let held = self
                .lock_area(SETTINGS_AREA, "sync", Some(cancel))
                .await
                .ok_or(SyncError::Cancelled)?;
            let mut syncer = Syncer::new(&self.drive, &self.index, device.clone())
                .with_titles(&titles)
                .with_cancel(cancel);
            let area = Area::settings(&self.paths.settings);
            let bases = self.paths.sync.join("base");
            let out = syncer.sync_settings(&area, &bases, now).await?;
            moved.add(&out);
            drop(held);
            if !(out.pushed.is_empty() && out.pulled.is_empty()) {
                self.log_activity(Activity::Settings {
                    uploaded: count(out.pushed.len()),
                    downloaded: count(out.pulled.len()),
                });
            }
        }
        if stopped() {
            return Err(SyncError::Cancelled);
        }
        if prefs.saves && all_games {
            let root = root::resolve(&self.drive, &self.index, Want::Look).await?;
            let tree = DriveTree::read(&self.drive, root.as_ref().map(|f| f.id.as_str())).await?;
            let mut games: BTreeSet<GameKey> = tree.save_folders().into_iter().collect();
            games.extend(library.iter().map(|g| g.id.clone()));
            // Nothing on either side: nothing to plan (a library game never played). Nothing at
            // all while the saves cannot be used: they are left alone, what waits stays pending,
            // and the sync ends with that failure (the settings and the library list still go).
            let here = match self.saves_root() {
                Ok(root) => Some(root),
                Err(e) => {
                    failed.get_or_insert(e);
                    None
                }
            };
            let games: Vec<GameKey> = games
                .into_iter()
                .filter(|k| Some(k) != open)
                .filter(|k| {
                    here.as_ref()
                        .is_some_and(|r| r.join(k.dir()).is_dir() || tree.has_saves(k))
                })
                .collect();
            let steps = u32::try_from(games.len()).unwrap_or(u32::MAX);
            for (n, key) in (1u32..).zip(games) {
                if stopped() {
                    return Err(SyncError::Cancelled);
                }
                let record = library.iter().find(|g| g.id == key);
                let game = GameRef {
                    title: record.map_or_else(|| key.to_string(), |g| g.shown_title().to_owned()),
                    play_time: record.map(|g| g.play_time_secs),
                    key: key.clone(),
                };
                if record.is_none() {
                    self.shown.lock().insert(key.clone(), game.title.clone());
                }
                self.sync_progress(&key, (n, steps), 0, 0);
                let shown = key.clone();
                let progress = move |done: u64, total: u64| {
                    self.sync_progress(&shown, (n, steps), done, total);
                };
                let _held = self
                    .lock_area(key.as_str(), "sync", Some(cancel))
                    .await
                    .ok_or(SyncError::Cancelled)?;
                // Asked for each game once its area is held: one can open at any time.
                let Some(on) = self.take_closed(&key) else {
                    notes.left = true;
                    continue;
                };
                // Built once the area is held: a move of the saves that ended meanwhile is seen.
                let area = match self.game_area(&game, prefs, game.play_time) {
                    Ok(area) => area,
                    // The saves went out of reach meanwhile: this game waits, the sync says so.
                    Err(e) => {
                        failed.get_or_insert(e);
                        continue;
                    }
                };
                let drive = Stoppable::new(&self.drive, &on.stop);
                let mut syncer = Syncer::new(&drive, &self.index, device.clone())
                    .with_titles(&titles)
                    .with_cancel(cancel)
                    .with_progress(&progress);
                let ran = syncer.run(&area, Direction::Both).await;
                let out = match ran {
                    Ok(out) => out,
                    // The game opened meanwhile and cut the run.
                    Err(e) if on.stopped() => {
                        log::info!("cloud: {key} left, it is opening: {e}");
                        notes.left = true;
                        continue;
                    }
                    Err(e) if retry::of_one_game(&e) => {
                        log::info!("cloud: {key} not synced: {e}");
                        drop(syncer);
                        self.keep_unsent(prefs, &game, &e).await;
                        failed.get_or_insert(e);
                        continue;
                    }
                    Err(e) => return Err(e),
                };
                moved.add(&out);
                // A game only on Drive is named by its folder there, not by its key.
                let folder = format!("{}/{}", key.console().id(), key.hex());
                let title = match (record, tree.files.get(&folder)) {
                    (None, Some(dir)) => dir.name.as_str(),
                    (Some(_) | None, _) => game.title.as_str(),
                };
                self.log_saves(&key, title, &out);
                if !stopped() && !out.unsent {
                    // Its saves went up after all: a marker of this device saying they did not
                    // goes, pending or not (#407). No call for a folder that held none.
                    if let Err(e) = syncer.release_found(&area).await {
                        log::info!("cloud: the marker of {key} stays: {e}");
                    }
                }
                drop(syncer);
                self.record_conflicts(&game, out.conflicts.clone())?;
                notes.left |= on.stopped();
                // Stopped halfway: some of its files may still be waiting.
                if out.unsent {
                    let e = SyncError::ChangedWhileSending;
                    self.keep_unsent(prefs, &game, &e).await;
                    failed.get_or_insert(e);
                } else if !stopped() && !on.stopped() {
                    self.state.lock().change(|d| {
                        d.pending.remove(&key);
                        d.pushed.insert(key.clone(), now_ms());
                    })?;
                    self.live.lock().stuck.remove(&key);
                }
            }
        }
        if stopped() {
            return Err(SyncError::Cancelled);
        }
        let snapshot = library_snapshot(&device, library.iter(), now);
        let held = self
            .lock_area(LIBRARY_AREA, "sync", Some(cancel))
            .await
            .ok_or(SyncError::Cancelled)?;
        Syncer::new(&self.drive, &self.index, device.clone())
            .with_titles(&titles)
            .publish(
                &[LIBRARY_FOLDER.to_owned()],
                &format!("{}.json", device.id),
                snapshot,
            )
            .await?;
        drop(held);
        let root = root::resolve(&self.drive, &self.index, Want::Look).await?;
        let tree = DriveTree::read(&self.drive, root.as_ref().map(|f| f.id.as_str())).await?;
        self.live.lock().emudome_bytes = Some(tree.bytes());
        notes.through = true;
        if let Some(e) = failed {
            return Err(e);
        }
        self.state.lock().change(|d| d.last_sync = Some(now_ms()))?;
        Ok(moved)
    }

    // ---- Games on Drive ----

    /// «Giochi su Google Drive»: every game of the library and every game file on Drive.
    pub async fn games(&self, library: &[GameRecord]) -> Result<Vec<CloudGame>, SyncError> {
        self.games_within(library, LIST_TIMEOUT).await
    }

    /// [`CloudService::games`] with its time limit.
    pub async fn games_within(
        &self,
        library: &[GameRecord],
        limit: Duration,
    ) -> Result<Vec<CloudGame>, SyncError> {
        let result = within(limit, "the games on Drive", self.games_inner(library)).await;
        match result {
            Ok(games) => Ok(games),
            Err(e) => self.finish(None, Err(e)),
        }
    }

    async fn games_inner(&self, library: &[GameRecord]) -> Result<Vec<CloudGame>, SyncError> {
        self.learn_titles(library);
        let (root, my_id) = self.listing_base().await?;
        let tree = DriveTree::read(&self.drive, root.as_deref()).await?;
        self.live.lock().emudome_bytes = Some(tree.bytes());
        let lists = self.device_lists(&tree).await;
        (self.notify)(Notice::OtherDevices(other_devices(&tree, &lists, &my_id)));
        *self.devices.lock() = devices_of(&lists, &my_id, &self.device_name);
        let conflicts: BTreeSet<GameKey> =
            self.state.lock().data.conflicts.keys().cloned().collect();
        let roms = tree.game_files();
        let mut keys: BTreeSet<GameKey> = library
            .iter()
            .filter(|g| g.listed)
            .map(|g| g.id.clone())
            .collect();
        keys.extend(roms.keys().cloned());
        let rows = keys
            .into_iter()
            .map(|key| {
                let record = library.iter().find(|g| g.id == key && g.listed);
                let rom = roms.get(&key);
                let title = record
                    .map(|g| g.shown_title().to_owned())
                    .or_else(|| rom.and_then(|f| f.app_properties.get("title").cloned()))
                    .unwrap_or_else(|| key.to_string());
                let devices = lists
                    .iter()
                    .filter(|(id, list)| *id != &my_id && list.games.iter().any(|g| g.id == key))
                    .map(|(_, list)| list.device_name.clone())
                    .collect();
                // A library game whose file is gone from this device («Togli dal telefono», or
                // a folder unreachable) is «Solo su Drive» when Drive has it: «Scarica» brings
                // it back. Without a copy on Drive it stays «Solo qui», as before.
                let here = record.is_some_and(|g| g.available || rom.is_none());
                let on_drive = rom.is_some();
                CloudGame {
                    console: key.console(),
                    size: record
                        .map(|g| g.size)
                        .or_else(|| rom.and_then(|f| f.size))
                        .unwrap_or(0),
                    state: row_state(conflicts.contains(&key), here, on_drive),
                    saves_on_drive: tree.has_saves(&key),
                    here,
                    on_drive,
                    devices,
                    title,
                    id: key,
                }
            })
            .collect::<Vec<CloudGame>>();
        *self.rows.lock() = rows.iter().map(|r| (r.id.clone(), r.clone())).collect();
        (self.notify)(Notice::Status);
        Ok(rows)
    }

    /// «Dispositivi»: this device and the others as the last [`CloudService::games`] read their
    /// lists, with no call to Drive.
    pub fn devices(&self) -> Vec<CloudDevice> {
        self.devices.lock().clone()
    }

    /// The row of `game` after an action (`change`), from the last list and the library, with no
    /// call to Drive: an action's button stops turning as soon as the action ended (#187).
    /// `None`: nothing of it is left to list (its file neither here nor on Drive).
    pub fn game_row(
        &self,
        library: &[GameRecord],
        game: &GameKey,
        change: RowChange,
    ) -> Option<CloudGame> {
        let record = library.iter().find(|g| &g.id == game && g.listed);
        let known = self.rows.lock().get(game).cloned();
        let base = known.or_else(|| {
            record.map(|g| CloudGame {
                id: g.id.clone(),
                title: g.shown_title().to_owned(),
                console: g.id.console(),
                size: g.size,
                state: GameState::LocalOnly,
                here: true,
                on_drive: false,
                saves_on_drive: false,
                devices: Vec::new(),
            })
        })?;
        let (here, on_drive) = match change {
            RowChange::Uploaded => (base.here, true),
            RowChange::Downloaded => (true, base.on_drive),
            RowChange::Removed => (base.here, false),
            RowChange::Unchanged => (base.here, base.on_drive),
        };
        if !here && !on_drive {
            self.rows.lock().remove(game);
            return None;
        }
        let conflict = self.state.lock().data.conflicts.contains_key(game);
        let row = CloudGame {
            title: record.map_or(base.title.clone(), |g| g.shown_title().to_owned()),
            state: row_state(conflict, here, on_drive),
            here,
            on_drive,
            ..base
        };
        self.rows.lock().insert(game.clone(), row.clone());
        Some(row)
    }

    /// «Carica»: the game file of `game` goes to `EmuDome/games/<console name>/<title>.<ext>`
    /// (its key in its `appProperties` only), streamed from `source` (the app opens it: a path on
    /// the desktop, a `content://` document on Android, which has no path to open here), after
    /// checking Drive has room for it (E09 otherwise). A file already there under the same key
    /// (the same content) is not sent again. A file that cannot be read is `romUnreadable`.
    pub async fn upload_game(
        &self,
        game: &GameRecord,
        source: GameSource,
    ) -> Result<(), SyncError> {
        if self.folder_pending() {
            return self.finish(
                Some(&game.id),
                Err(SyncError::NotFound(
                    "EmuDome's folder: the folder question is open".into(),
                )),
            );
        }
        let _busy = self.begin();
        let cancel = self.cancel_flag(Some(&game.id));
        let result = self.upload_inner(game, source, &cancel).await;
        self.drop_cancel(Some(&game.id), &cancel);
        self.progress(Phase::Done, Some(&game.id), 0, 0);
        self.finish(Some(&game.id), result)
    }

    /// The upload's work. `cancel` (its X) stops it at once, the chunk going up included: Drive
    /// makes a file only when its last byte arrived, so a stopped upload leaves nothing there.
    async fn upload_inner(
        &self,
        game: &GameRecord,
        source: GameSource,
        cancel: &Arc<AtomicBool>,
    ) -> Result<(), SyncError> {
        let size = source.size;
        self.learn_titles(std::slice::from_ref(game));
        self.progress(Phase::Uploading, Some(&game.id), 0, size);
        let device = self.device(&self.index)?;
        let titles = self.titles();
        let mut syncer = Syncer::new(&self.drive, &self.index, device.clone())
            .with_titles(&titles)
            .with_cancel(cancel);
        let folder = syncer.games_folder(game.id.console()).await?;
        drop(syncer);
        let there = self.drive.list(&folder).await?;
        if there.iter().any(|f| {
            !f.folder && layout::game_file_key(f, Some(game.id.console())) == Some(game.id.clone())
        }) {
            return Ok(());
        }
        let taken: BTreeSet<String> = there.into_iter().map(|f| f.name).collect();
        let ext = source.ext.clone();
        let title = layout::clean_title(game.shown_title());
        let name = layout::unique_name(title.as_deref().unwrap_or(layout::UNTITLED), &ext, &taken);
        let quota = self.drive.quota().await?;
        if !quota.fits(size) {
            return Err(SyncError::QuotaFull {
                needed: size,
                available: quota.available().unwrap_or(u64::MAX),
            });
        }
        let mut props = Properties::new();
        props.insert("game".into(), game.id.as_str().to_owned());
        props.insert("title".into(), game.shown_title().to_owned());
        props.insert("device".into(), device.id);
        props.insert("deviceName".into(), device.name);
        if cancel.load(Ordering::SeqCst) {
            return Err(SyncError::Cancelled);
        }
        let notify = self.notify.clone();
        let (key, title) = (game.id.clone(), game.shown_title().to_owned());
        // The session Drive opens is kept in `sync/state.json` (#332): an exit or a failure
        // leaves it there, and the next «Carica» of this file goes on from what Drive holds.
        let keeper = Arc::new(StateKeeper(self.state.clone()));
        let target = upload_target(None, Some((&folder, &name)));
        let source = source
            .watched(
                cancel.clone(),
                Arc::new(move |done| {
                    notify(Notice::Progress(progress_notice(
                        Phase::Uploading,
                        Some(&key),
                        Some(title.clone()),
                        done,
                        size,
                    )));
                }),
            )
            .resumable(Resume::new(keeper.clone()));
        // The X drops the request where it stands (#187: a large chunk going up kept the row's
        // button turning until it arrived): a file Drive has not received whole is no file. One
        // that arrived just as the X was pressed is found by its key at the next «Carica».
        let upload = self.drive.create(
            &folder,
            &name,
            &props,
            crate::drive::Content::Source(Arc::new(source)),
        );
        let uploaded = or_cancelled(upload, cancel)
            .await
            .unwrap_or(Err(SyncError::Cancelled));
        if matches!(uploaded, Err(SyncError::Cancelled)) {
            // Stopped by the user (the request was dropped where it stood): no session kept.
            keeper.forget(&target);
        }
        uploaded?;
        self.progress(Phase::Uploading, Some(&game.id), size, size);
        let mut live = self.live.lock();
        live.emudome_bytes = live.emudome_bytes.map(|b| b + size);
        Ok(())
    }

    /// «Scarica»: the game file of `game` comes from Drive into
    /// `<games>/<console>/<title>.<ext>` (a free name: nothing is written over), streamed to a
    /// temporary file, checked against Drive's MD5, then renamed. Returns the new file, for the
    /// library.
    pub async fn download_game(&self, game: &GameKey) -> Result<PathBuf, SyncError> {
        let _busy = self.begin();
        let cancel = self.cancel_flag(Some(game));
        let result = self.download_inner(game, &cancel).await;
        self.drop_cancel(Some(game), &cancel);
        self.progress(Phase::Done, Some(game), 0, 0);
        self.finish(Some(game), result)
    }

    /// The download's work. `cancel` (its X) drops the stream at once and deletes the temporary
    /// file: nothing reaches the games folder or the library.
    async fn download_inner(
        &self,
        game: &GameKey,
        cancel: &AtomicBool,
    ) -> Result<PathBuf, SyncError> {
        let tree = self.tree().await?;
        let rom = tree
            .game_files()
            .remove(game)
            .ok_or_else(|| SyncError::NotFound(format!("the game file of {game}")))?;
        if !self.shown.lock().contains_key(game) {
            if let Some(t) = rom.app_properties.get("title") {
                self.shown.lock().insert(game.clone(), t.clone());
            }
        }
        let total = rom.size.unwrap_or(0);
        self.progress(Phase::Downloading, Some(game), 0, total);
        let ext = rom.name.rsplit_once('.').map_or("", |(_, e)| e).to_owned();
        let title = rom
            .app_properties
            .get("title")
            .cloned()
            .unwrap_or_else(|| game.hex().to_owned());
        let dir = self.paths.games.join(game.console().id());
        tokio::fs::create_dir_all(&dir)
            .await
            .map_err(|e| SyncError::local(&dir, &e))?;
        // No room: refused before the first request, with nothing written (#331). A size Drive
        // did not tell, or a disk the system cannot read, goes on as before.
        if let (Some(size), Some(ask)) = (rom.size, &self.free_space) {
            match ask(&dir) {
                Some(free) => {
                    if let Some(needed) = missing_room(size, free) {
                        return Err(SyncError::NoRoom { needed, free });
                    }
                }
                None => log::warn!(
                    "cloud: the room left in {} is unknown, the download goes on",
                    dir.display()
                ),
            }
        }
        let target = free_name(&dir, &clean_name(&title), &ext);
        let temp = dir.join(format!(
            ".{}.{}-download.emudome-tmp",
            game.hex(),
            std::process::id()
        ));
        let key = game.clone();
        let progress = move |done: u64| self.progress(Phase::Downloading, Some(&key), done, total);
        let written = or_cancelled(self.drive.download_to(&rom.id, &temp, &progress), cancel)
            .await
            .unwrap_or(Err(SyncError::Cancelled))
            .and_then(|w| {
                // Stopped as the last bytes arrived: thrown away all the same.
                if cancel.load(Ordering::SeqCst) {
                    Err(SyncError::Cancelled)
                } else {
                    Ok(w)
                }
            });
        let written = match written {
            Ok(w) => w,
            Err(e) => {
                let _ = tokio::fs::remove_file(&temp).await;
                return Err(e);
            }
        };
        if rom.md5.as_deref() != Some(written.md5.as_str()) {
            let _ = tokio::fs::remove_file(&temp).await;
            return Err(SyncError::Request(format!(
                "{game}: the download does not match Drive's checksum"
            )));
        }
        tokio::fs::rename(&temp, &target)
            .await
            .map_err(|e| SyncError::local(&target, &e))?;
        Ok(target)
    }

    /// «Rimuovi da Drive»: the game file of `game` goes to Drive's trash. Never its saves,
    /// never anything on this device.
    pub async fn remove_game(&self, game: &GameKey) -> Result<(), SyncError> {
        let _busy = self.begin();
        let result = async {
            let tree = self.tree().await?;
            let rom = tree
                .game_files()
                .remove(game)
                .ok_or_else(|| SyncError::NotFound(format!("the game file of {game}")))?;
            self.drive.trash(&rom.id).await?;
            let mut live = self.live.lock();
            live.emudome_bytes = live
                .emudome_bytes
                .map(|b| b.saturating_sub(rom.size.unwrap_or(0)));
            Ok(())
        }
        .await;
        self.finish(Some(game), result)
    }

    // ---- Devices ----

    /// The library lists on Drive, by device id (an unreadable one left out, logged): one
    /// download per device, [`LIST_READS`] at a time.
    async fn device_lists(&self, tree: &DriveTree) -> BTreeMap<String, DeviceList> {
        // Owned files: a closure over borrowed ones makes the future not `Send` for every
        // lifetime, which a Tauri command needs.
        let files: Vec<RemoteFile> = tree.library_lists().into_iter().cloned().collect();
        let lists: Vec<Option<DeviceList>> = stream::iter(files)
            .map(|file| async move { self.device_list(&file).await })
            .buffer_unordered(LIST_READS)
            .collect()
            .await;
        lists
            .into_iter()
            .flatten()
            .map(|list| (list.device_id.clone(), list))
            .collect()
    }

    /// The other devices' library lists, read for their play time (#185, at start: the library
    /// shows the total) and told as [`Notice::OtherDevices`]. One listing of EmuDome's folder and
    /// one download per device; nothing while no folder is known.
    pub async fn read_other_devices(&self) -> Result<(), SyncError> {
        if self.folder_pending() {
            return Ok(());
        }
        let (root, my_id) = self.listing_base().await?;
        if root.is_none() {
            return Ok(());
        }
        let tree = DriveTree::read(&self.drive, root.as_deref()).await?;
        let lists = self.device_lists(&tree).await;
        (self.notify)(Notice::OtherDevices(other_devices(&tree, &lists, &my_id)));
        Ok(())
    }

    /// One device's library list; `None` (logged) when it cannot be read or understood.
    async fn device_list(&self, file: &RemoteFile) -> Option<DeviceList> {
        let bytes = self
            .drive
            .download(&file.id)
            .await
            .map_err(|e| log::warn!("cloud: library list {}: {e}", file.name))
            .ok()?;
        serde_json::from_slice::<DeviceList>(&bytes)
            .map_err(|e| log::warn!("cloud: library list {} not understood: {e}", file.name))
            .ok()
    }

    // ---- Conflicts ----

    /// G04's two versions of `game`, as the last sync found them; `None`: no conflict.
    pub fn conflict(&self, game: &GameRef) -> Option<GameConflict> {
        let files = self.state.lock().data.conflicts.get(&game.key).cloned()?;
        Some(game_conflict(game, files, &self.device_name))
    }

    /// The answer to G04 for every file of `game` in conflict. A file that changed since the
    /// question is left for the next sync (asked again then). A game opening or open meanwhile
    /// ends it with [`SyncError::GameOpen`]: not applied, the question stays.
    pub async fn resolve(
        &self,
        prefs: &Prefs,
        game: &GameRef,
        choice: Choice,
    ) -> Result<(), SyncError> {
        if self.folder_pending() {
            // Asked again at the next sync, in the folder the user answers.
            return Ok(());
        }
        let _busy = self.begin();
        let result = async {
            let files = self
                .state
                .lock()
                .data
                .conflicts
                .get(&game.key)
                .cloned()
                .unwrap_or_default();
            let Some(held) = self.lock_area(game.key.as_str(), "resolution", None).await else {
                return Ok(0);
            };
            // A game opening or open reads these files: the question stays for later.
            let Some(on) = self.take_closed(&game.key) else {
                return Err(SyncError::GameOpen);
            };
            let device = self.device(&self.index)?;
            let area = self.game_area(game, prefs, game.play_time)?;
            let prefix = area.prefix();
            let keep = match choice {
                Choice::Local => Keep::Local,
                Choice::Remote => Keep::Remote,
                Choice::Both => Keep::Both,
            };
            let now = now_ms();
            let titles = self.titles();
            let drive = Stoppable::new(&self.drive, &on.stop);
            let mut syncer = Syncer::new(&drive, &self.index, device).with_titles(&titles);
            let steps = match syncer.plan(&area).await {
                Err(_) if on.stopped() => return Err(SyncError::GameOpen),
                result => result?,
            };
            for file in &files {
                let rel = file.path.strip_prefix(&prefix).unwrap_or(&file.path);
                let Some(step) = steps.iter().find(|s| s.rel == rel) else {
                    continue;
                };
                match syncer.resolve_step(&area, step, keep, now).await {
                    // The game opened meanwhile and cut the answer: asked again.
                    Err(_) if on.stopped() => return Err(SyncError::GameOpen),
                    result => result?,
                };
            }
            // What is still in conflict now (changed since the question, or a new one). Cut here,
            // the answer is already applied: only this look for newer changes waits.
            let left: Vec<Conflict> = match syncer.run(&area, Direction::Pull).await {
                Err(_) if on.stopped() => return Ok(0),
                result => result?.conflicts,
            };
            drop(syncer);
            drop(held);
            self.state.lock().change(|d| {
                if left.is_empty() {
                    d.conflicts.remove(&game.key);
                    d.pushed.insert(game.key.clone(), now_ms());
                } else {
                    d.conflicts.insert(game.key.clone(), left);
                }
            })?;
            Ok(files.len())
        }
        .await;
        self.finish(Some(&game.key), result).map(|_| ())
    }
}

/// A progress notice: who can stop it follows from its phase.
fn progress_notice(
    phase: Phase,
    game: Option<&GameKey>,
    title: Option<String>,
    done: u64,
    total: u64,
) -> Progress {
    Progress {
        phase,
        game: game.cloned(),
        title,
        cancellable: matches!(
            phase,
            Phase::Syncing | Phase::Uploading | Phase::Downloading
        ),
        done,
        total,
        step: None,
        steps: None,
    }
}

/// `work`, or [`SyncError::TimedOut`] after `limit` (`work` dropped where it stands).
async fn within<T>(
    limit: Duration,
    what: &str,
    work: impl std::future::Future<Output = Result<T, SyncError>>,
) -> Result<T, SyncError> {
    tokio::time::timeout(limit, work)
        .await
        .unwrap_or_else(|_| Err(SyncError::TimedOut(what.to_owned())))
}

/// `work`, unless `cancel` is set first (looked at every 100 ms): then `None`, and `work` is
/// dropped where it stands (a download's stream closed).
async fn or_cancelled<F: std::future::Future>(work: F, cancel: &AtomicBool) -> Option<F::Output> {
    let mut work = std::pin::pin!(work);
    loop {
        if cancel.load(Ordering::SeqCst) {
            return None;
        }
        if let Ok(out) = tokio::time::timeout(Duration::from_millis(100), work.as_mut()).await {
            return Some(out);
        }
    }
}

/// G04's view of `files`.
fn game_conflict(game: &GameRef, files: Vec<Conflict>, device_name: &str) -> GameConflict {
    let local = Version {
        device: Some(device_name.to_owned()),
        modified: files.iter().map(|f| f.local_modified).max().unwrap_or(0),
        play_time: game.play_time,
        size: files.iter().map(|f| f.local_size).sum(),
        thumb: None,
    };
    let remote = Version {
        device: files.iter().find_map(|f| f.remote_device.clone()),
        modified: files.iter().map(|f| f.remote_modified).max().unwrap_or(0),
        play_time: files.iter().filter_map(|f| f.remote_play_time).max(),
        size: files.iter().map(|f| f.remote_size).sum(),
        thumb: None,
    };
    GameConflict {
        id: game.key.clone(),
        title: game.title.clone(),
        files,
        local,
        remote,
    }
}

/// A device's library list as `library_snapshot` writes it.
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DeviceList {
    device_id: String,
    #[serde(default)]
    device_name: String,
    #[serde(default)]
    games: Vec<LibraryGame>,
    #[serde(default)]
    updated: Option<u64>,
}

/// This device (`my_id`, its date from its own list when Drive has it), then every other one.
fn devices_of(
    lists: &BTreeMap<String, DeviceList>,
    my_id: &str,
    my_name: &str,
) -> Vec<CloudDevice> {
    let mine = CloudDevice {
        name: my_name.to_owned(),
        updated: lists.get(my_id).and_then(|list| list.updated),
        this_device: true,
    };
    std::iter::once(mine)
        .chain(
            lists
                .values()
                .filter(|list| list.device_id != my_id)
                .map(|list| CloudDevice {
                    name: list.device_name.clone(),
                    updated: list.updated,
                    this_device: false,
                }),
        )
        .collect()
}

/// The other devices' lists as the library takes them (#185): every list on Drive but this
/// device's (`my_id`), the ones read with their games.
fn other_devices(
    tree: &DriveTree,
    lists: &BTreeMap<String, DeviceList>,
    my_id: &str,
) -> OtherDevices {
    let present = tree
        .library_lists()
        .into_iter()
        .filter_map(|f| f.name.strip_suffix(".json").map(str::to_owned))
        .filter(|id| id != my_id)
        .collect();
    let read = lists
        .values()
        .filter(|list| list.device_id != my_id)
        .map(|list| DevicePlays {
            device_id: list.device_id.clone(),
            device: list.device_name.clone(),
            games: list
                .games
                .iter()
                .map(|g| PlayedGame {
                    id: g.id.clone(),
                    play_time_secs: g.play_time_secs,
                    last_played: g.last_played,
                })
                .collect(),
        })
        .collect();
    OtherDevices { read, present }
}

/// A title as a file name: the characters no system allows replaced, kept short.
fn clean_name(title: &str) -> String {
    let clean: String = title
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        .take(80)
        .collect();
    let clean = clean.trim().trim_end_matches('.').to_owned();
    if clean.is_empty() {
        "game".to_owned()
    } else {
        clean
    }
}

/// `<dir>/<stem>.<ext>`, or `<stem> (2).<ext>`, … : a name no file has.
fn free_name(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let name = |n: u32| {
        let stem = if n == 1 {
            stem.to_owned()
        } else {
            format!("{stem} ({n})")
        };
        if ext.is_empty() {
            dir.join(stem)
        } else {
            dir.join(format!("{stem}.{ext}"))
        }
    };
    (1..)
        .map(name)
        .find(|p| !p.exists())
        .unwrap_or_else(|| dir.join(stem))
}

/// Every file EmuDome has on Drive, read in one listing (`DriveApi::list_all`) and placed under
/// its `EmuDome/` folder by logical path: a game's folder, a console's and a console's game files
/// folder by their `appProperties` (`crate::layout`: `gba/<hex>/…`, `games/gba/…`) wherever
/// they are and whatever they are called, the rest by name. The older versions' layout
/// (`gba/<hex>/` by name) reads the same, before [`layout::migrate`] adopted it.
struct DriveTree {
    /// Logical `/`-joined path under `EmuDome/` → file (folders too), the first of two with one
    /// path.
    files: BTreeMap<String, RemoteFile>,
}

/// Where the folder `f` of the EmuDome folder `root` is in a [`DriveTree`]: its tag's place, else
/// `<prefix><name>`.
fn tree_place(f: &RemoteFile, root: &str, prefix: &str) -> String {
    let tag = |key: &str| {
        let ours = f.app_properties.get(layout::ROOT_KEY).map(String::as_str) == Some(root);
        f.app_properties.get(key).filter(|_| f.folder && ours)
    };
    if let Some(key) = tag(layout::GAME_KEY).and_then(|k| GameKey::parse(k).ok()) {
        return format!("{}/{}", key.console().id(), key.hex());
    }
    if let Some(console) = tag(layout::CONSOLE_KEY).and_then(|c| ConsoleId::from_id(c)) {
        return console.id().to_owned();
    }
    if let Some(console) = tag(layout::GAMES_CONSOLE_KEY).and_then(|c| ConsoleId::from_id(c)) {
        return format!("{GAMES_FOLDER}/{}", console.id());
    }
    format!("{prefix}{}", f.name)
}

impl DriveTree {
    /// The files under the folder `root` (none: no folder yet, nothing on Drive).
    async fn read(drive: &impl DriveApi, root: Option<&str>) -> Result<Self, SyncError> {
        let Some(root) = root else {
            return Ok(Self {
                files: BTreeMap::new(),
            });
        };
        let all = drive.list_all().await?;
        let mut children: HashMap<&str, Vec<&RemoteFile>> = HashMap::new();
        for f in &all {
            for p in &f.parents {
                children.entry(p.as_str()).or_default().push(f);
            }
        }
        let mut files = BTreeMap::new();
        let mut folders = vec![(root.to_owned(), String::new())];
        while let Some((id, prefix)) = folders.pop() {
            for f in children.get(id.as_str()).into_iter().flatten() {
                let rel = tree_place(f, root, &prefix);
                if f.folder {
                    folders.push((f.id.clone(), format!("{rel}/")));
                }
                files.entry(rel).or_insert_with(|| (*f).clone());
            }
        }
        Ok(Self { files })
    }

    /// Bytes of every file under `EmuDome/`.
    fn bytes(&self) -> u64 {
        self.files.values().filter_map(|f| f.size).sum()
    }

    /// The games with a saves folder holding at least one synced file.
    fn save_folders(&self) -> Vec<GameKey> {
        let mut out: BTreeSet<GameKey> = BTreeSet::new();
        for (rel, f) in &self.files {
            if f.folder {
                continue;
            }
            let mut parts = rel.splitn(3, '/');
            let (Some(console), Some(hex), Some(rest)) = (parts.next(), parts.next(), parts.next())
            else {
                continue;
            };
            if let Ok(key) = GameKey::parse(&format!("{console}:{hex}")) {
                if is_game_save(&key, rest) {
                    out.insert(key);
                }
            }
        }
        out.into_iter().collect()
    }

    /// Whether the game's folder holds a synced file: its core's device caches (older builds'
    /// copies not trashed yet) are not saves.
    fn has_saves(&self, game: &GameKey) -> bool {
        let prefix = format!("{}/{}/", game.console().id(), game.hex());
        self.files.iter().any(|(rel, f)| {
            !f.folder && rel.starts_with(&prefix) && is_game_save(game, &rel[prefix.len()..])
        })
    }

    /// The game files under `games/<console>/`, by key (their `game` property; an older
    /// version's file also by its name `<hex>.<ext>`).
    fn game_files(&self) -> BTreeMap<GameKey, RemoteFile> {
        let prefix = format!("{GAMES_FOLDER}/");
        let mut out = BTreeMap::new();
        for (rel, f) in &self.files {
            let Some(rest) = rel.strip_prefix(&prefix) else {
                continue;
            };
            let Some((console, name)) = rest.split_once('/') else {
                continue;
            };
            if f.folder || name.contains('/') {
                continue;
            }
            if let Some(key) = layout::game_file_key(f, ConsoleId::from_id(console)) {
                out.entry(key).or_insert_with(|| f.clone());
            }
        }
        out
    }

    /// The files of `library/`.
    fn library_lists(&self) -> Vec<&RemoteFile> {
        let prefix = format!("{LIBRARY_FOLDER}/");
        self.files
            .iter()
            .filter(|(rel, f)| !f.folder && rel.starts_with(&prefix) && rel.ends_with(".json"))
            .map(|(_, f)| f)
            .collect()
    }
}

#[cfg(test)]
mod tests;

// ---- One game's saves: the game details' Cloud row (#190) ----

/// What the game details' Cloud row says about one game's saves. TypeScript: `CloudSavesState`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudSavesState")]
pub enum SavesState {
    /// No row: this build or system has no sync, or `cloud.ssaves` is off.
    Hidden,
    /// Not signed in: «Mai inviati», and the way to Cloud.
    SignedOut,
    /// Signed in, never sent from this device and nothing waiting: «Mai inviati».
    Never,
    /// Sent (or found equal on Drive) at `at`, nothing waiting: «Sincronizza ora».
    Synced,
    /// Changed since the last push (sent at `at`, if ever): «Invia ora».
    Pending,
    /// Two versions (G04), the other one written by `device` if it said: «Scegli».
    Conflict,
}

/// One game's saves as this device knows them, from its own files only (`sync/state.json`, the
/// sync index): no Drive call. TypeScript: `CloudSaves`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudSaves")]
pub struct GameSaves {
    pub state: SavesState,
    /// The last push that went through (Unix ms), if any.
    pub at: Option<u64>,
    /// The device that wrote Drive's version of a conflict, if it said.
    pub device: Option<String>,
}

fn count(n: usize) -> u32 {
    u32::try_from(n).unwrap_or(u32::MAX)
}

/// What a sync run moved (#329): files that went up to Drive and came down. The pushes of a
/// game's own exit and the pending ones pushed at start are not in it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Moved {
    pub uploaded: u32,
    pub downloaded: u32,
}

impl Moved {
    /// Nothing went either way.
    pub fn is_empty(&self) -> bool {
        self.uploaded == 0 && self.downloaded == 0
    }

    fn add(&mut self, out: &Outcome) {
        self.uploaded = self.uploaded.saturating_add(count(out.pushed.len()));
        self.downloaded = self.downloaded.saturating_add(count(out.pulled.len()));
    }
}

/// The row for a game, from what is known on this device. Pure.
pub fn game_saves_row(
    flags: Flags,
    saves_on: bool,
    pending: bool,
    conflict: Option<&[Conflict]>,
    pushed: Option<u64>,
) -> GameSaves {
    let row = |state, device| GameSaves {
        state,
        at: pushed,
        device,
    };
    if !(flags.configured && flags.supported && saves_on) {
        return row(SavesState::Hidden, None);
    }
    if !flags.signed_in {
        return row(SavesState::SignedOut, None);
    }
    if let Some(files) = conflict {
        let device = files.iter().find_map(|f| f.remote_device.clone());
        return row(SavesState::Conflict, device);
    }
    if pending {
        return row(SavesState::Pending, None);
    }
    match pushed {
        Some(_) => row(SavesState::Synced, None),
        None => row(SavesState::Never, None),
    }
}

impl<D: DriveApi> CloudService<D> {
    /// `game`'s Cloud row, read from `sync/state.json` as this run holds it (no Drive call). A game
    /// with no push recorded (synced before the push times were kept, or whose saves only came
    /// down) is sent as of its newest file in the sync index.
    pub fn game_saves(&self, flags: Flags, saves_on: bool, game: &GameKey) -> GameSaves {
        let indexed = self.indexed_at(game);
        let state = self.state.lock();
        let d = &state.data;
        game_saves_row(
            flags,
            saves_on,
            d.pending.contains(game),
            d.conflicts.get(game).map(Vec::as_slice),
            d.pushed.get(game).copied().or(indexed),
        )
    }

    /// The newest Drive time of `game`'s files in the sync index (both sides had them then);
    /// `None` with none.
    fn indexed_at(&self, game: &GameKey) -> Option<u64> {
        let prefix = format!("{}/{}/", game.console().id(), game.hex());
        self.index
            .under(&prefix)
            .iter()
            .map(|(_, e)| e.modified)
            .max()
    }

    /// The game details' «Sincronizza ora» / «Invia ora»: `game`'s saves both ways, whatever the
    /// moment settings say (the user asked). Its X is the sync's (`cancel(None)`); stopped, the
    /// game stays pending. Not for the open game (its files are in use: the app refuses it).
    pub async fn sync_game(&self, prefs: &Prefs, game: &GameRef) -> Result<Outcome, SyncError> {
        if !prefs.saves || self.folder_pending() {
            return Ok(Outcome::default());
        }
        self.learn_title(game);
        let _busy = self.begin();
        let cancel = self.cancel_flag(None);
        self.progress(Phase::Syncing, Some(&game.key), 0, 0);
        let result = self.sync_game_inner(prefs, game, &cancel).await;
        self.drop_cancel(None, &cancel);
        self.progress(Phase::Done, Some(&game.key), 0, 0);
        if let Err(e) = &result {
            self.keep_unsent(prefs, game, e).await;
            self.log_failure(e);
        }
        self.finish(Some(&game.key), result)
    }

    /// After `game`'s sync failed with `e`: something here that Drive does not have waits for
    /// the retry.
    async fn keep_unsent(&self, prefs: &Prefs, game: &GameRef, e: &SyncError) {
        if retry::wait_after(e) != Wait::No && self.unsent(prefs, game).await {
            self.keep_waiting(&game.key, e);
        }
    }

    /// Whether `game` has a save here that Drive does not have; when that cannot be told, yes.
    async fn unsent(&self, prefs: &Prefs, game: &GameRef) -> bool {
        let Ok(device) = self.device(&self.index) else {
            return true;
        };
        let Ok(area) = self.game_area(game, prefs, None) else {
            return true;
        };
        Syncer::new(&self.drive, &self.index, device)
            .unsent(&area)
            .await
            .unwrap_or(true)
    }

    async fn sync_game_inner(
        &self,
        prefs: &Prefs,
        game: &GameRef,
        cancel: &AtomicBool,
    ) -> Result<Outcome, SyncError> {
        let _held = self
            .lock_area(game.key.as_str(), "sync", Some(cancel))
            .await
            .ok_or(SyncError::Cancelled)?;
        let Some(on) = self.take_closed(&game.key) else {
            return Ok(Outcome::default());
        };
        let device = self.device(&self.index)?;
        let area = self.game_area(game, prefs, game.play_time)?;
        let key = game.key.clone();
        let progress =
            move |done: u64, total: u64| self.progress(Phase::Syncing, Some(&key), done, total);
        let titles = self.titles();
        let drive = Stoppable::new(&self.drive, &on.stop);
        let mut syncer = Syncer::new(&drive, &self.index, device)
            .with_titles(&titles)
            .with_cancel(cancel)
            .with_progress(&progress);
        let out = match syncer.run(&area, Direction::Both).await {
            Ok(out) => out,
            Err(e) if on.stopped() => {
                log::info!("cloud: {} left, it is opening: {e}", game.key);
                return Ok(Outcome::default());
            }
            Err(e) => return Err(e),
        };
        self.log_saves(&game.key, &game.title, &out);
        if !cancel.load(Ordering::SeqCst) && !out.unsent {
            // Not open here (refused): a marker of this device saying its saves did not go up
            // goes with them.
            if let Err(e) = syncer.release(&area).await {
                log::info!("cloud: the marker of {} stays: {e}", game.key);
            }
        }
        drop(syncer);
        self.record_conflicts(game, out.conflicts.clone())?;
        // Stopped halfway: some of its files may still be waiting.
        if cancel.load(Ordering::SeqCst) {
            return Err(SyncError::Cancelled);
        }
        if on.stopped() {
            return Ok(out);
        }
        if out.unsent {
            return Err(SyncError::ChangedWhileSending);
        }
        self.state.lock().change(|d| {
            d.pending.remove(&game.key);
            d.pushed.insert(game.key.clone(), now_ms());
            if !out.pushed.is_empty() {
                d.last_sync = Some(now_ms());
            }
        })?;
        self.live.lock().stuck.remove(&game.key);
        Ok(out)
    }
}

#[cfg(test)]
mod game_saves_tests;
