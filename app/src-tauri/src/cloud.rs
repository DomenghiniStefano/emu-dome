//! Tauri side of Google Drive (Trello #20, #31): the account (whether sync exists in this build,
//! whether this device is signed in, signing in and out), the Cloud screens' commands, and the
//! game flow's hooks. The sync itself is `emudome_sync::service::CloudService` (no Tauri there,
//! tested on `FakeDrive`); this module hands it the folders, the `cloud.*` settings and the
//! library, and turns its notices into events:
//!
//! - `cloud://status` (`CloudStatus`): the whole status, at every change;
//! - `cloud://progress` (`CloudProgress`): a pull before launch (G03), a push after exit (G14),
//!   a sync, a game file going up or down, each with its game's title and whether its X can stop
//!   it (`cloud_cancel`: a sync, a game file);
//! - `cloud://conflict` (`CloudGameConflict`): a game whose save changed on both sides (G04);
//! - `cloud://in-use` (`CloudInUseEvent`): a game opened while another device has it open (or
//!   closed there with its saves still going up, or not uploaded), opened without the G05
//!   question (startup, «Open with»);
//! - `cloud://push` (`CloudPushEvent`): the push after a game closed, or its «Riprova»
//!   (`cloud_game_push`), from its start to its end (#195: the bar at the bottom of the shell).
//!
//! The game flow, while signed in with `cloud.ssaves` on, each moment as its setting says
//! (`emudome_sync::service::Moment`; all of them wait for Wi-Fi with `cloud.swifi` on a phone
//! on metered data, and what a game waits for before it opens (the in-use check, the pull, the
//! marker's claim) is skipped at once with no network at all, [`prefs`]):
//! - the interface asks `cloud_launch_check` before opening a library game (G05; again every few
//!   seconds while it waits for another device to close it or to finish its push, #195), and
//!   the «in use» marker is kept while it runs ([`heartbeat_hooks`]), whenever any moment moves
//!   a game's saves by itself; «Gioca senza aspettare» on that wait is `cloud_skip_next_pull`;
//! - opening it pulls its saves first with `cloud.spull` ([`before_launch`], in the open's
//!   blocking thread; G03's «Gioca senza aspettare» is `cloud_skip_pull`) and marks it pending;
//! - once its thread ended (the exit writes done), its push starts in the background with
//!   `cloud.spush` ([`after_exit`]), its marker saying «closing» while it runs; the close never
//!   waits for it. Without it, or with a push that failed, the marker says «not uploaded» and
//!   the game stays pending until a push goes through: at the next start with `cloud.sstart`
//!   ([`startup`]), «Sincronizza ora», or the bar's «Riprova». Quitting while such a push runs
//!   lets it finish with the window already hidden, for at most `PUSH_GRACE`
//!   ([`pushes_running`], `closing.rs`); one cut off there stays pending.
//! - what waits (a push that failed, a whole sync that did not go through) is tried again by
//!   itself while the app runs ([`start_retrying`]; when, in `emudome_sync::retry`).
//! - when the app goes to the background with the game open (Android), once the session's
//!   flush wrote its saves, they are pushed too with `cloud.sbg` ([`push_running`]), and every
//!   `cloud.speriod` while it runs ([`start_periodic_push`]): the marker stays and the game stays
//!   pending, so the push after its exit still runs.
//!
//! EmuDome's folder on Drive (`emudome_sync::root`): found by its tag wherever the user put it.
//! A sign-in with no folder remembered on this device (or a start where that question was never
//! answered) raises `chooseFolder` in the status and holds every sync until the user answers: `cloud_folder_choose` (a folder found by
//! `cloud_folders`), `cloud_folder_create` (a new one with a name) or `cloud_folder_skip` (the
//! oldest found, else «EmuDome»); each answer starts the sync at start. The Cloud section renames
//! it (`cloud_folder_rename`) and opens it on the Drive website (`cloud_folder_open`, the system
//! browser: the desktop only, `opensLinks` in the status).
//!
//! The sign-in follows the system's flow (`emudome_platform::cloud::SIGN_IN_FLOW`):
//! - **Loopback** (the desktop): the system browser and a loopback redirect; the refresh token
//!   lives in the system's credential store, under the service `it.domehub.emudome` and the
//!   account [`emudome_sync::auth::REFRESH_TOKEN_ACCOUNT`]; never in a file or a log. Needs the
//!   build's OAuth client (`configured`).
//! - **System** (Android): Google Play Services hands out the access tokens
//!   ([`PlayAuthorizer`]); only whether a grant was given is kept ([`GrantStore`]); no client id
//!   in the app, so always `configured`.
//!
//! The HTTP client trusts the roots the system hands over (Android's own store) or, without
//! them, the ones `emudome_sync::http::client` reads itself (the desktop).

use std::any::Any;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;

use emudome_core::settings::keys::{self, Reader};
use emudome_core::settings::{ConsoleId, Scope};
use emudome_core::{ErrorCode, GameKey, SignInProblem, CLOSE_TIMEOUT};
use emudome_platform::cloud as system;
use emudome_sync::activity::Activity;
use emudome_sync::auth::{
    Auth, SecretStore, SystemAuthorizer, GRANT_MARKER, REFRESH_TOKEN_ACCOUNT, SIGN_IN_TIMEOUT,
};
use emudome_sync::drive::rest::RestDrive;
use emudome_sync::drive::GameSource;
use emudome_sync::loopback::{page, Pages};
use emudome_sync::marker::InUse;
use emudome_sync::oauth::{Endpoints, OAuthClient, Secret};
use emudome_sync::service::{
    game_saves_row, Choice, CloudDevice, CloudGame, CloudService, CloudStatus, Connection, Flags,
    FoldersDto, GameConflict, GameRef, GameSaves as CloudSaves, Moment, Moved, Notice, Paths,
    Prefs, PushEvent, PushState, Reach, RetryContext, RowChange,
};
use emudome_sync::sync::QuickSync;
use emudome_sync::SyncError;
use parking_lot::Mutex;
use tauri::{AppHandle, Emitter, Manager};

use crate::game_session::{AfterEnd, Hooks};
use crate::{events, library, settings, AppState};

type Service = CloudService<RestDrive<Arc<Auth>>>;

/// The refresh token in the system's credential store.
struct SystemStore;

fn store_error(e: system::CloudError) -> SyncError {
    match e {
        system::CloudError::Unsupported => SyncError::SignInUnsupported,
        system::CloudError::Failed(detail) => SyncError::Credentials(detail),
    }
}

impl SecretStore for SystemStore {
    fn load(&self) -> Result<Option<Secret>, SyncError> {
        system::credential_get(REFRESH_TOKEN_ACCOUNT)
            .map(|t| t.map(Secret::new))
            .map_err(store_error)
    }

    fn save(&self, token: &Secret) -> Result<(), SyncError> {
        system::credential_set(REFRESH_TOKEN_ACCOUNT, token.expose()).map_err(store_error)
    }

    fn delete(&self) -> Result<(), SyncError> {
        system::credential_delete(REFRESH_TOKEN_ACCOUNT).map_err(store_error)
    }
}

/// [`system::SignInFlow::System`]: Google Play Services' authorization hands out the tokens.
struct PlayAuthorizer;

/// What a failed authorization means for the sync. `Failed` (network, Google refused) fails the
/// sign-in when the user asked for it, and is a failed request otherwise (the grant may still
/// be there: the next sync tries again).
fn authorize_error(e: system::AuthorizeError, interactive: bool) -> SyncError {
    match e {
        system::AuthorizeError::Cancelled => {
            SyncError::SignInFailed(SignInProblem::NotGranted, "cancelled".into())
        }
        system::AuthorizeError::NeedsConsent => SyncError::AccessExpired,
        system::AuthorizeError::Unavailable(detail) => {
            log::warn!("cloud: the system cannot sign in: {detail}");
            SyncError::SignInUnsupported
        }
        system::AuthorizeError::Failed(detail) if interactive => {
            SyncError::SignInFailed(SignInProblem::Other, detail)
        }
        system::AuthorizeError::Failed(detail) => {
            SyncError::Request(format!("authorize: {detail}"))
        }
    }
}

impl SystemAuthorizer for PlayAuthorizer {
    fn authorize(&self, interactive: bool) -> Result<Secret, SyncError> {
        system::authorize(interactive)
            .map(Secret::new)
            .map_err(|e| authorize_error(e, interactive))
    }

    fn clear(&self, token: &Secret) {
        system::clear_token(token.expose());
    }
}

/// [`system::SignInFlow::System`]: whether a grant was given, a flag in the app's private
/// preferences (never a token).
struct GrantStore;

impl SecretStore for GrantStore {
    fn load(&self) -> Result<Option<Secret>, SyncError> {
        system::grant_kept()
            .map(|kept| kept.then(|| Secret::new(GRANT_MARKER.to_owned())))
            .map_err(store_error)
    }

    fn save(&self, _marker: &Secret) -> Result<(), SyncError> {
        system::keep_grant(true).map_err(store_error)
    }

    fn delete(&self) -> Result<(), SyncError> {
        system::keep_grant(false).map_err(store_error)
    }
}

/// The account and the sync of this run, made at their first use (the HTTP client reads the
/// system's certificates once).
#[derive(Default)]
pub struct Cloud {
    auth: Mutex<Option<Arc<Auth>>>,
    service: Mutex<Option<Arc<Service>>>,
    /// The last answer of the credential store: a sign-in is kept on this device.
    signed_in: AtomicBool,
    /// The heartbeat of the open game: set to stop it.
    heartbeat: Mutex<Option<Arc<AtomicBool>>>,
    /// The pushes of a closed game running now (after its exit, or its «Riprova»): quitting
    /// lets them finish first ([`pushes_running`]).
    pushes: Arc<AtomicUsize>,
}

/// One push of a closed game counted in [`Cloud::pushes`] while it lives.
struct PushGuard(Arc<AtomicUsize>);

impl PushGuard {
    fn new(pushes: &Arc<AtomicUsize>) -> Self {
        pushes.fetch_add(1, Ordering::SeqCst);
        Self(pushes.clone())
    }
}

impl Drop for PushGuard {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::SeqCst);
    }
}

/// The sync service if this run made it already, never made for the asking: a move of the saves
/// holds its runs off (`saves_folder.rs`). One made during the move asks where the saves are at
/// each run ([`AppState::saves_ready`]: none while they move), so it never works in the old folder.
pub fn existing_service(app: &AppHandle) -> Option<Arc<Service>> {
    app.try_state::<Cloud>().and_then(|c| c.existing())
}

/// The saves are about to be taken from another folder as they are (`saves_folder.rs`): the sync
/// forgets every game's base, so a difference with Drive is a conflict the user answers, never a
/// push of older saves over newer ones. Works whether or not this run made the service.
pub fn forget_game_bases(app: &AppHandle) -> Result<(), ErrorCode> {
    app.state::<Cloud>().forget_game_bases(app)
}

/// Whether a push of a closed game is running now: quitting waits for it (`closing.rs`).
pub fn pushes_running(app: &AppHandle) -> bool {
    app.try_state::<Cloud>()
        .is_some_and(|c| c.pushes.load(Ordering::SeqCst) > 0)
}

/// EmuDome's own games folder, `<app local data>/games/`: where «Scarica» puts a game from
/// Drive. The only folder «Togli dal telefono» deletes a game file from (`storage.rs`).
pub fn games_dir<R: tauri::Runtime, M: Manager<R>>(app: &M) -> tauri::Result<PathBuf> {
    Ok(crate::dirs::local(app)?.join("games"))
}

/// Whether the game file of `id` is on Drive now (asked of Drive: `cloudNotSignedIn` and the
/// other sign-in codes when sync cannot run).
pub async fn on_drive(app: &AppHandle, id: &GameKey) -> Result<bool, ErrorCode> {
    let service = app.state::<Cloud>().signed_service(app)?;
    Ok(service
        .games(&library::records(app))
        .await?
        .iter()
        .any(|g| &g.id == id && g.on_drive))
}

/// Whether sync can sign in in this build: the loopback flow needs the build's OAuth client, the
/// system flow none.
fn configured() -> bool {
    match system::SIGN_IN_FLOW {
        system::SignInFlow::Loopback => OAuthClient::from_build().is_some(),
        system::SignInFlow::System => true,
    }
}

impl Cloud {
    fn auth(&self) -> Result<Arc<Auth>, ErrorCode> {
        let mut auth = self.auth.lock();
        if let Some(a) = auth.as_ref() {
            return Ok(a.clone());
        }
        // The roots the system hands over (Android), else the ones the client reads itself.
        let http = match system::root_certificates() {
            Some(roots) => {
                emudome_sync::http::client_with_roots(roots.into_iter().map(Into::into))?
            }
            None => emudome_sync::http::client()?,
        };
        let made = Arc::new(match system::SIGN_IN_FLOW {
            system::SignInFlow::Loopback => Auth::new(
                http,
                Endpoints::google(),
                OAuthClient::from_build(),
                Arc::new(SystemStore),
            ),
            system::SignInFlow::System => Auth::with_system(
                http,
                Endpoints::google(),
                Arc::new(PlayAuthorizer),
                Arc::new(GrantStore),
            ),
        });
        *auth = Some(made.clone());
        Ok(made)
    }

    /// The sync service, made at its first use with the app's folders. Made under the slot's lock,
    /// so its index is read after any change made on the file meanwhile
    /// ([`Self::forget_game_bases`]) and a run never has two indexes writing one file.
    fn service(&self, app: &AppHandle) -> Result<Arc<Service>, ErrorCode> {
        let mut slot = self.service.lock();
        if let Some(s) = slot.as_ref() {
            return Ok(s.clone());
        }
        let auth = self.auth()?;
        let folder = |e: tauri::Error| {
            log::warn!("cloud: no data folder: {e}");
            ErrorCode::SaveFileFailed {
                cause: emudome_core::IoCause::NotFound,
            }
        };
        let data = crate::dirs::data(app).map_err(folder)?;
        // This device's saves' folder (`saves.savedir`) is asked at each run, once it holds its
        // area: a move changes it, and while the saves cannot be used (their folder not there,
        // a move under way) no run touches them (`AppState::saves_ready`, `saves_folder.rs`).
        let saves_app = app.clone();
        let saves_root: emudome_sync::service::SavesRoot = Arc::new(move || {
            saves_app
                .try_state::<AppState>()
                .and_then(|s| s.saves_ready().ok())
        });
        let paths = Paths {
            saves_root: data.join("saves"),
            settings: data.join("settings"),
            sync: data.join("sync"),
            games: games_dir(app).map_err(folder)?,
        };
        let notify_app = app.clone();
        // The chunks of a game file going up: the same roots, no read timeout.
        let upload_http = match system::root_certificates() {
            Some(roots) => {
                emudome_sync::http::upload_client_with_roots(roots.into_iter().map(Into::into))?
            }
            None => emudome_sync::http::upload_client()?,
        };
        // The room on the disk a download comes to (#331): the system's, or none when it cannot
        // say (logged by the service; the download then goes on).
        let free_space: emudome_sync::service::FreeSpace = Arc::new(|dir| {
            emudome_platform::disk_space(dir)
                .map(|space| space.free)
                .map_err(|e| log::warn!("cloud: disk space of {}: {e}", dir.display()))
                .ok()
        });
        // Which games are opening or open: their saves are not synced by a run beside them.
        let games_app = app.clone();
        let in_play: emudome_sync::service::InPlay = Arc::new(move |game: &GameKey| {
            games_app
                .try_state::<AppState>()
                .is_some_and(|s| s.games.holds(game))
        });
        let made = Arc::new(
            CloudService::new(
                RestDrive::new(auth.http().clone(), upload_http, auth),
                paths,
                system::device_name(),
                Arc::new(move |notice| notify(&notify_app, notice)),
            )
            .with_free_space(free_space)
            .with_saves_root(saves_root)
            .with_in_play(in_play)
            .with_activity({
                let app = app.clone();
                Arc::new(move |activity| record_activity(&app, activity))
            }),
        );
        *slot = Some(made.clone());
        drop(slot);
        start_retrying(app, made.clone());
        Ok(made)
    }

    /// Forgets every game's base in the sync index (`saves_relocate`): through the service when
    /// this run made it, else on the index file itself, under the lock that makes the service so
    /// that no service reads the file meanwhile. Refused (the relocation with it) when the index
    /// cannot be read or written.
    fn forget_game_bases(&self, app: &AppHandle) -> Result<(), ErrorCode> {
        let slot = self.service.lock();
        let forgotten = match slot.as_ref() {
            Some(service) => service.forget_game_bases(),
            None => {
                let data = crate::dirs::data(app).map_err(|e| {
                    log::warn!("cloud: no data folder: {e}");
                    ErrorCode::SaveFileFailed {
                        cause: emudome_core::IoCause::NotFound,
                    }
                })?;
                emudome_sync::index::SyncIndex::open(&data.join("sync")).forget_games()
            }
        }?;
        log::info!("cloud: the saves were taken from another folder: {forgotten} bases forgotten");
        Ok(())
    }

    fn existing(&self) -> Option<Arc<Service>> {
        self.service.lock().clone()
    }

    fn flags(&self) -> Flags {
        Flags {
            configured: configured(),
            supported: system::SIGN_IN_SUPPORTED,
            signed_in: self.signed_in.load(Ordering::SeqCst),
            opens_links: opens_links(),
        }
    }

    /// Sync can run: this build has the client, this system signs in, and a sign-in is kept.
    fn active(&self) -> bool {
        let f = self.flags();
        f.configured && f.supported && f.signed_in
    }

    fn status_now(&self) -> CloudStatus {
        match self.existing() {
            Some(s) => s.status(self.flags()),
            None => empty_status(self.flags()),
        }
    }

    /// Asks the credential store again whether a sign-in is kept.
    async fn refresh_signed_in(&self) -> Result<bool, ErrorCode> {
        let signed = if configured() && system::SIGN_IN_SUPPORTED {
            self.auth()?.signed_in().await?
        } else {
            false
        };
        self.signed_in.store(signed, Ordering::SeqCst);
        Ok(signed)
    }

    /// The service, or `cloudNotConfigured` / `cloudSignInUnsupported` / `cloudNotSignedIn`.
    fn signed_service(&self, app: &AppHandle) -> Result<Arc<Service>, ErrorCode> {
        if !configured() {
            return Err(ErrorCode::CloudNotConfigured);
        }
        if !system::SIGN_IN_SUPPORTED {
            return Err(ErrorCode::CloudSignInUnsupported);
        }
        if !self.signed_in.load(Ordering::SeqCst) {
            return Err(ErrorCode::CloudNotSignedIn);
        }
        self.service(app)
    }
}

/// Whether this system opens a link («Apri in Google Drive», `system::open_url`).
fn opens_links() -> bool {
    system::OPENS_LINKS
}

/// The status before the service exists (nothing measured yet).
fn empty_status(flags: Flags) -> CloudStatus {
    CloudStatus {
        configured: flags.configured,
        supported: flags.supported,
        signed_in: flags.configured && flags.supported && flags.signed_in,
        account: None,
        quota: None,
        emudome_bytes: None,
        syncing: false,
        last_sync: None,
        synced_games: 0,
        conflicts: Vec::new(),
        pending: Vec::new(),
        error: None,
        folder: None,
        choose_folder: false,
        opens_links: flags.opens_links,
    }
}

/// A notice of the service, as its event.
fn notify(app: &AppHandle, notice: Notice) {
    // The system notifications of the saves going up (#195) hear the same notices.
    if let Some(notices) = crate::push_notices::of(app) {
        notices.notice(&notice);
    }
    record_notice(app, &notice);
    let sent = match notice {
        Notice::Status => {
            let Some(cloud) = app.try_state::<Cloud>() else {
                return;
            };
            let status = cloud.status_now();
            settle_notices(app, &status);
            app.emit(events::CLOUD_STATUS, status)
        }
        Notice::Progress(p) => app.emit(events::CLOUD_PROGRESS, p),
        Notice::Conflict(c) => app.emit(events::CLOUD_CONFLICT, c),
        Notice::InUse(u) => app.emit(events::CLOUD_IN_USE, u),
        Notice::Push(p) => app.emit(events::CLOUD_PUSH, p),
        // Not an event: the library keeps it and sends the rows whose total changed (#185).
        Notice::OtherDevices(others) => {
            library::apply_other_devices(app, &others);
            Ok(())
        }
    };
    if let Err(e) = sent {
        log::warn!("cloud event not sent to the interface: {e}");
    }
}

/// The notification centre's part of a notice (#386): a push that failed and a conflict are
/// open matters, settled by the status that no longer lists them ([`settle_notices`]).
fn record_notice(app: &AppHandle, notice: &Notice) {
    use emudome_core::notifications::Notice as Centre;
    match notice {
        Notice::Push(PushEvent {
            id,
            title,
            state: PushState::Failed { .. },
        }) => crate::notifications::record(
            app,
            Centre::SavesNotUploaded {
                game: id.clone(),
                title: title.clone(),
            },
        ),
        Notice::Conflict(c) => crate::notifications::record(
            app,
            Centre::SavesConflict {
                game: c.id.clone(),
                title: c.title.clone(),
            },
        ),
        Notice::Push(PushEvent {
            state: PushState::Started | PushState::Done,
            ..
        })
        | Notice::Status
        | Notice::Progress(_)
        | Notice::InUse(_)
        | Notice::OtherDevices(_) => {}
    }
}

/// The notification centre's lines of «Attività»: what moved, and a sync that did not go through
/// (one line an outage).
fn record_activity(app: &AppHandle, activity: Activity) {
    use emudome_core::notifications::Notice as Centre;
    match activity {
        Activity::Saves {
            game,
            title,
            uploaded,
            downloaded,
        } => crate::notifications::record(
            app,
            Centre::SavesSynced {
                game,
                title,
                uploaded,
                downloaded,
            },
        ),
        Activity::Settings {
            uploaded,
            downloaded,
        } => crate::notifications::record(
            app,
            Centre::SettingsSynced {
                uploaded,
                downloaded,
            },
        ),
        Activity::Failed(problem) => crate::notifications::sync_failed(app, problem),
        Activity::Worked => crate::notifications::sync_worked(app),
    }
}

/// The games still pending or in conflict keep their notification; the others' go.
fn settle_notices(app: &AppHandle, status: &CloudStatus) {
    use emudome_core::notifications::Matter;
    let pending = status.pending.clone();
    let conflicts = status.conflicts.clone();
    crate::notifications::settle(app, move |m| match m {
        Matter::SavesNotUploaded(game) => pending.contains(game),
        Matter::SavesConflict(game) => conflicts.contains(game),
        Matter::Problem(_) => true,
    });
}

/// The `cloud.*` settings a run follows, at the console's level when it is about one game
/// (`cloud.squick` can be set per console). The system is asked for the network
/// ([`system::network`]; the desktop is never held back or offline) and `cloud.swifi` decides
/// what a metered one means ([`emudome_sync::service::reach`]).
fn prefs(app: &AppHandle, console: Option<ConsoleId>) -> Prefs {
    let scope = console.map_or(Scope::Global, |console| Scope::Console { console });
    let read = Reader::new(settings::resolver(app, &scope));
    let reach =
        emudome_sync::service::reach(connection(system::network()), read.bool(keys::CLOUD_WIFI));
    if reach == Reach::Held {
        // Debug: asked again at every look of the retry while something waits.
        log::debug!("cloud: on metered data with «Solo con Wi-Fi»: the automatic moments wait");
    }
    Prefs {
        saves: read.bool(keys::CLOUD_SAVES),
        quick: QuickSync::from_id(&read.text(keys::CLOUD_QUICK)),
        settings: read.bool(keys::CLOUD_SETTINGS),
        pull: read.bool(keys::CLOUD_PULL),
        push: read.bool(keys::CLOUD_PUSH),
        every: period(&read.text(keys::CLOUD_PERIOD)),
        background: read.bool(keys::CLOUD_BACKGROUND),
        start: read.bool(keys::CLOUD_START),
        reach,
    }
}

/// The platform's network as the sync's.
fn connection(network: system::Network) -> Connection {
    match network {
        system::Network::None => Connection::Offline,
        system::Network::Unmetered => Connection::Unmetered,
        system::Network::Metered => Connection::Metered,
    }
}

/// `cloud.speriod`'s option as an interval (`off`, or one nobody knows: none).
fn period(id: &str) -> Option<std::time::Duration> {
    let minutes = match id {
        "5min" => 5,
        "10min" => 10,
        "30min" => 30,
        other => {
            if other != "off" {
                log::warn!("cloud: unknown cloud.speriod {other}: no periodic push");
            }
            return None;
        }
    };
    Some(std::time::Duration::from_secs(minutes * 60))
}

/// The interval of the open game's periodic push now (read at every tick of its thread, so a
/// change applies without reopening the game). Not the whole [`prefs`]: no system call.
fn periodic_interval(app: &AppHandle, console: ConsoleId) -> Option<std::time::Duration> {
    let scope = Scope::Console { console };
    let read = Reader::new(settings::resolver(app, &scope));
    if !read.bool(keys::CLOUD_SAVES) {
        return None;
    }
    period(&read.text(keys::CLOUD_PERIOD))
}

/// The game `id` as the notices name it (the library's title and play time).
fn game_ref(app: &AppHandle, id: &GameKey) -> GameRef {
    let record = library::records(app).into_iter().find(|g| &g.id == id);
    GameRef {
        key: id.clone(),
        title: record
            .as_ref()
            .map_or_else(|| id.to_string(), |g| g.shown_title().to_owned()),
        play_time: record.map(|g| g.play_time_secs),
    }
}

fn open_game(app: &AppHandle) -> Option<GameKey> {
    app.try_state::<AppState>().and_then(|s| s.games.in_use())
}

/// `saveGameOpen` while `id` is opening or open.
fn refuse_held(app: &AppHandle, id: &GameKey) -> Result<(), ErrorCode> {
    app.try_state::<AppState>()
        .map_or(Ok(()), |s| s.games.refuse_held(id))
}

/// The row of `id` after an action, from the last list and the library: never a new read of
/// Drive, so the row's button stops turning as soon as the action ended (#187). `None`: nothing
/// of it is left to list.
fn game_row(
    service: &Service,
    app: &AppHandle,
    id: &GameKey,
    change: RowChange,
) -> Option<CloudGame> {
    service.game_row(&library::records(app), id, change)
}

/// What an action's result did to its game's file: stopped by its X, nothing.
fn row_change(result: Result<(), SyncError>, done: RowChange) -> Result<RowChange, ErrorCode> {
    match result {
        Ok(()) => Ok(done),
        Err(SyncError::Cancelled) => Ok(RowChange::Unchanged),
        Err(e) => Err(e.into()),
    }
}

// ---- The retry ----

/// The one task of the run that tries again what waits (`CloudService::keep_retrying`), with
/// the settings, the library and the open game as they are at each try. No bar and no notice of
/// its own but a sync's: the status says what still waits.
fn start_retrying(app: &AppHandle, service: Arc<Service>) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let active = || app.state::<Cloud>().active();
        let settings_of = |console: Option<ConsoleId>| prefs(&app, console);
        let records = || library::records(&app);
        let open = || app.try_state::<AppState>().and_then(|s| s.games.held());
        let done = |moved: Moved| {
            settings::outside_changed(&app);
            record_sync_done(&app, moved);
        };
        // A retry's push counts as a closed game's: a quit waits for it (`PUSH_GRACE`).
        let pushes = app.state::<Cloud>().pushes.clone();
        let hold = || -> Box<dyn Any + Send> { Box::new(PushGuard::new(&pushes)) };
        let context = RetryContext {
            prefs: &settings_of,
            library: &records,
            open: &open,
            hold: &hold,
        };
        service.keep_retrying(&active, &context, &done).await;
    });
}

// ---- The game flow ----

/// At start, off the event loop: whether a sign-in is kept, the account, the pushes a previous run
/// could not finish, the settings and this device's library list.
pub fn startup(app: &AppHandle) {
    start(app, false);
}

/// The same after a sign-in (`signed_in`): with no folder remembered on this device, the sync
/// waits for the folder question's answer (`chooseFolder`, then [`sync_at_start`]).
fn start(app: &AppHandle, signed_in: bool) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let cloud = app.state::<Cloud>();
        match cloud.refresh_signed_in().await {
            Ok(true) => {}
            Ok(false) => return,
            Err(e) => {
                log::warn!("cloud: sign-in state unknown at start: {e:?}");
                return;
            }
        }
        let service = match cloud.service(&app) {
            Ok(s) => s,
            Err(e) => {
                log::warn!("cloud: sync unavailable: {e:?}");
                return;
            }
        };
        notify(&app, Notice::Status);
        // Failures are in the status (`cloud://status`).
        let account = service.refresh_account().await;
        // After a sign-in the folder question is asked even offline (it offers a new folder);
        // at a start, again if it was never answered (the app closed while it was open).
        let ask = if signed_in {
            service.ask_folder().await
        } else {
            service.ask_folder_at_start().await
        };
        if ask {
            return;
        }
        if let Err(e) = &account {
            // The retry runs the sync once Drive answers.
            if prefs(&app, None).allows(Moment::AtStart) {
                service.owe_sync(signed_in, e);
            }
            return;
        }
        run_sync_at_start(&app, &service, signed_in).await;
    });
}

/// The sync after a sign-in, in the background (the folder question answered).
fn sync_at_start(app: &AppHandle, service: Arc<Service>) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        run_sync_at_start(&app, &service, true).await;
    });
}

/// The sync at start: the light one (pending pushes, settings, library list), or after a
/// sign-in (`full`) every game's saves both ways, so what was played while signed out, or on
/// a device whose data is new, goes up or comes down without waiting for each game to open.
async fn run_sync_at_start(app: &AppHandle, service: &Service, full: bool) {
    let prefs = prefs(app, None);
    if !prefs.allows(Moment::AtStart) {
        log::info!("cloud: no sync at start (cloud.sstart, or waiting for Wi-Fi)");
        return;
    }
    let records = library::records(app);
    let open = open_game(app);
    let result = if full {
        service.sync_all(&prefs, &records, open.as_ref()).await
    } else {
        service.sync_start(&prefs, &records, open.as_ref()).await
    };
    // Settings pulled before a failure or a stop count too.
    settings::outside_changed(app);
    match result {
        Ok(moved) => record_sync_done(app, moved),
        Err(e) => log::info!("cloud: the sync at start did not finish: {e}"),
    }
    // The other devices' play time, so the library shows every device's total (#185).
    if let Err(e) = service.read_other_devices().await {
        log::info!("cloud: the other devices' play time not read: {e}");
    }
}

/// Before `game` opens (in the open's blocking thread, after the previous game closed): its
/// newer saves come from Drive (G03), then it is pending until the push after its exit goes
/// through. A failure never stops the game: it opens with this device's files, the failure in
/// the status (`cloud://status`).
pub fn before_launch(app: &AppHandle, game: &GameKey) {
    let cloud = app.state::<Cloud>();
    // A sync at work on this game stops and ends before anything reads its saves.
    if let Some(service) = cloud.existing() {
        tauri::async_runtime::block_on(service.leave_game(game));
    }
    if !cloud.active() {
        return;
    }
    let prefs = prefs(app, Some(game.console()));
    if !prefs.saves {
        return;
    }
    let Ok(service) = cloud.service(app) else {
        return;
    };
    let game = game_ref(app, game);
    // `cloud.spull` off, waiting for Wi-Fi, or no network at all (logged there): `pull_game`
    // moves nothing, and at once.
    if let Err(e) = tauri::async_runtime::block_on(service.pull_game(&prefs, &game)) {
        log::info!("cloud: {} opens without its pull: {e}", game.key);
    }
    if let Err(e) = service.mark_pending(&game.key) {
        log::warn!("cloud: {} not marked pending: {e}", game.key);
    }
}

/// Once `game`'s thread ended (its exit writes done): its push, in the background, counted in
/// [`pushes_running`] from before it is spawned (so a quit that follows the close sees it). The
/// close flow never waits for it; quitting does, for a while (`closing.rs`). `None` while sync
/// is off.
pub fn after_exit(app: &AppHandle, game: &GameKey) -> Option<AfterEnd> {
    if !app.state::<Cloud>().active() {
        return None;
    }
    let (app, game) = (app.clone(), game.clone());
    Some(Box::new(move || {
        let cloud = app.state::<Cloud>();
        let prefs = prefs(&app, Some(game.console()));
        let Ok(service) = cloud.service(&app) else {
            return;
        };
        let game = game_ref(&app, &game);
        let guard = PushGuard::new(&cloud.pushes);
        tauri::async_runtime::spawn(async move {
            let _guard = guard;
            // `cloud.spush` off (or waiting for Wi-Fi): it stays pending for the next start or
            // «Sincronizza ora», its marker saying its saves did not go up.
            if let Err(e) = service.push_after_exit(&prefs, &game).await {
                log::info!("cloud: {} not pushed yet: {e}", game.key);
            }
        });
    }))
}

/// The app went to the background with `game` open (Android) and asked its session for a flush:
/// once `flushed` says the writes are on the disk (at most [`CLOSE_TIMEOUT`]), its saves are
/// pushed in the background, leaving its marker and its pending entry (the push after its exit
/// still runs). Nothing while sync is off or `cloud.sbg` is; never waited for.
///
/// The ongoing notification, Android's foreground service that holds the process (#195, #319),
/// starts here, before the flush is waited for: Android lets a foreground service start only while
/// the app is in front or just leaving it (this runs at `onPause`), and the flush can take a
/// while. When the push then does not run (no flush, the settings leave it out) the notification
/// is taken back; when the system refuses the service the push goes on without it, and a process
/// ended meanwhile leaves the game on the pending list for the next start.
pub fn push_running(app: &AppHandle, game: GameKey, flushed: std::sync::mpsc::Receiver<()>) {
    if !app.state::<Cloud>().active() {
        return;
    }
    // The settings are read here, so a push that will not run starts nothing.
    let prefs = prefs(app, Some(game.console()));
    if !(prefs.saves && prefs.allows(Moment::Background)) {
        return;
    }
    let game = game_ref(app, &game);
    let notices = crate::push_notices::of(app);
    if let Some(n) = &notices {
        n.background_started(&game.key, &game.title);
    }
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let notices = crate::push_notices::of(&app);
        let cancel = |why: &str| {
            log::info!("cloud: {} not pushed in the background: {why}", game.key);
            if let Some(n) = &notices {
                n.background_cancelled(&game.key);
            }
        };
        if let Err(e) = flushed.recv_timeout(CLOSE_TIMEOUT) {
            // Timed out, or the session ended first (its push after exit takes over).
            cancel(&format!("no flush ({e})"));
            return;
        }
        let Ok(service) = app.state::<Cloud>().service(&app) else {
            cancel("no sync service");
            return;
        };
        // Failures are in the status (`cloud://status`).
        let pushed = service.push_running(&prefs, &game, Moment::Background);
        let result = tauri::async_runtime::block_on(pushed);
        if let Err(e) = &result {
            log::info!("cloud: {} not pushed in the background: {e}", game.key);
        }
        if let Some(n) = &notices {
            n.background_ended(&game.key, result.map(|_| ()).map_err(ErrorCode::from));
        }
    });
}

/// The «in use» marker while a game runs: claimed when it opens, again every heartbeat, until
/// it closes (its push after exit takes the marker off).
pub fn heartbeat_hooks(app: &AppHandle) -> Hooks {
    let (a, b) = (app.clone(), app.clone());
    Hooks::new(
        move |g| start_heartbeat(&a, &g.key),
        move || {
            if let Some(cloud) = b.try_state::<Cloud>() {
                if let Some(stop) = cloud.heartbeat.lock().take() {
                    stop.store(true, Ordering::SeqCst);
                }
            }
        },
    )
}

fn start_heartbeat(app: &AppHandle, game: &GameKey) {
    let Some(cloud) = app.try_state::<Cloud>() else {
        return;
    };
    if !cloud.active() {
        return;
    }
    if !prefs(app, Some(game.console())).games_sync_by_themselves() {
        return;
    }
    let Ok(service) = cloud.service(app) else {
        return;
    };
    let stop = Arc::new(AtomicBool::new(false));
    if let Some(old) = cloud.heartbeat.lock().replace(stop.clone()) {
        old.store(true, Ordering::SeqCst);
    }
    let game = game.clone();
    start_periodic_push(app, service.clone(), game.clone(), stop.clone());
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        // Read again at every beat: a game opened with no network claims its marker once one is
        // back, and a change of the settings applies.
        let beat = || prefs(&app, Some(game.console()));
        service.heartbeat(beat, &game, &stop).await;
    });
}

/// While `game` runs, every `cloud.speriod` (read again at every tick, so a change applies at
/// once; off: nothing), until `stop` (the heartbeat's: set when the game closes): its saves are
/// pushed as by the app going to the background ([`push_running`]), keeping its marker and its
/// pending entry. Only the files that changed go up: a session the system ends without warning
/// (a phone switched off, a crash) loses at most one interval on Drive. What is pushed is what
/// the session last wrote (its periodic auto quick save and in-game save flush), so nothing is
/// asked of the emulation thread.
fn start_periodic_push(
    app: &AppHandle,
    service: Arc<Service>,
    game: GameKey,
    stop: Arc<AtomicBool>,
) {
    let app = app.clone();
    let named = game.to_string();
    let spawned = std::thread::Builder::new()
        .name("emudome-cloud-periodic".into())
        .spawn(move || {
            let mut waited = 0u64;
            loop {
                // Checked every second, so the thread ends with the game.
                std::thread::sleep(std::time::Duration::from_secs(1));
                if stop.load(Ordering::SeqCst) {
                    return;
                }
                waited += 1;
                // The setting, every 15 s (a settings read is a file stat or two).
                if !waited.is_multiple_of(15) {
                    continue;
                }
                let Some(every) = periodic_interval(&app, game.console()) else {
                    waited = 0;
                    continue;
                };
                if waited < every.as_secs() {
                    continue;
                }
                waited = 0;
                let prefs = prefs(&app, Some(game.console()));
                let game_ref = game_ref(&app, &game);
                // Failures are in the status (`cloud://status`); the game stays pending, so its
                // push after exit sends everything anyway. Waiting for Wi-Fi: nothing.
                let pushed = service.push_running(&prefs, &game_ref, Moment::WhilePlaying);
                if let Err(e) = tauri::async_runtime::block_on(pushed) {
                    log::info!("cloud: {game} not pushed by the periodic push: {e}");
                }
            }
        });
    if let Err(e) = spawned {
        log::warn!("cloud: no periodic push for {named}: {e}");
    }
}

// ---- Commands ----

/// The whole Cloud status (asks the credential store again; the account and the space are
/// fetched in the background when not known yet, then sent on `cloud://status`).
#[tauri::command]
pub async fn cloud_status(app: AppHandle) -> Result<CloudStatus, ErrorCode> {
    let cloud = app.state::<Cloud>();
    if cloud.refresh_signed_in().await? {
        let service = cloud.service(&app)?;
        if service.status(cloud.flags()).account.is_none() {
            tauri::async_runtime::spawn(async move {
                // A failure is in the status (`cloud://status`).
                if let Err(e) = service.refresh_account().await {
                    log::info!("cloud: account not read: {e}");
                }
            });
        }
    }
    Ok(cloud.status_now())
}

/// Signs in to Google Drive. Desktop: the system browser opens Google's page, the user signs in
/// there and the browser comes back to a local page showing `done` (or `failed`), the
/// interface's texts. Android: Google Play Services shows its own account choice and consent
/// (`done` / `failed` are not shown). Waits up to five minutes. Then the account, the space and
/// the sync at start follow in the background (`cloud://status`).
#[tauri::command]
pub async fn cloud_sign_in(
    app: AppHandle,
    done: String,
    failed: String,
) -> Result<CloudStatus, ErrorCode> {
    if !configured() {
        return Err(ErrorCode::CloudNotConfigured);
    }
    if !system::SIGN_IN_SUPPORTED {
        return Err(ErrorCode::CloudSignInUnsupported);
    }
    let cloud = app.state::<Cloud>();
    let pages = Pages {
        done: page(&done),
        failed: page(&failed),
    };
    cloud
        .auth()?
        .sign_in(
            |url| system::open_url(url).map_err(|e| e.to_string()),
            &pages,
            SIGN_IN_TIMEOUT,
        )
        .await?;
    cloud.signed_in.store(true, Ordering::SeqCst);
    start(&app, true);
    Ok(cloud.status_now())
}

/// Signs this device out (the grant is revoked at Google when it can be reached). The files on
/// both sides stay as they are.
#[tauri::command]
pub async fn cloud_sign_out(app: AppHandle) -> Result<CloudStatus, ErrorCode> {
    let cloud = app.state::<Cloud>();
    if configured() && system::SIGN_IN_SUPPORTED {
        cloud.auth()?.sign_out().await?;
    }
    cloud.signed_in.store(false, Ordering::SeqCst);
    if let Some(s) = cloud.existing() {
        s.signed_out();
    }
    Ok(cloud.status_now())
}

/// «Sincronizza ora»: the settings, every game's saves both ways (not the open game's), this
/// device's library list, the account and its space, whatever the moment settings and the
/// network say (the user asked). Answers the status after it, stopped by its X too
/// (`cloud_cancel`).
#[tauri::command]
pub async fn cloud_sync_now(app: AppHandle) -> Result<CloudStatus, ErrorCode> {
    let cloud = app.state::<Cloud>();
    let service = cloud.signed_service(&app)?;
    let records = library::records(&app);
    let synced = service
        .sync_all(&prefs(&app, None), &records, open_game(&app).as_ref())
        .await;
    settings::outside_changed(&app);
    record_sync_done(&app, unless_stopped(synced)?);
    Ok(cloud.status_now())
}

/// The notification centre's «sync done» (#329), for a sync that moved files; a sync that
/// moved none (or was stopped by its X) says nothing. The pushes after a game's exit have
/// their own bars and notices, never this one.
fn record_sync_done(app: &AppHandle, moved: Moved) {
    if moved.is_empty() {
        return;
    }
    crate::notifications::record(
        app,
        emudome_core::notifications::Notice::SyncDone {
            uploaded: moved.uploaded,
            downloaded: moved.downloaded,
        },
    );
}

/// A transfer's result as the command answers it: stopped by its X is done, not a failure.
fn unless_stopped<T: Default>(result: Result<T, SyncError>) -> Result<T, ErrorCode> {
    match result {
        Err(SyncError::Cancelled) => Ok(T::default()),
        other => Ok(other?),
    }
}

/// The X of a transfer: «Sincronizza ora» or the sync at start (`id` null), or the game file of
/// `id` going up or down, stops before its next file or chunk; nothing is left half copied. The
/// command that started it answers as usual (its row, the status). False: nothing of it runs.
#[tauri::command]
pub fn cloud_cancel(app: AppHandle, id: Option<GameKey>) -> bool {
    app.state::<Cloud>()
        .existing()
        .is_some_and(|s| s.cancel(id.as_ref()))
}

/// «Giochi su Google Drive»: every library game and every game file on Drive.
#[tauri::command]
pub async fn cloud_games(app: AppHandle) -> Result<Vec<CloudGame>, ErrorCode> {
    let service = app.state::<Cloud>().signed_service(&app)?;
    Ok(service.games(&library::records(&app)).await?)
}

/// «Dispositivi»: the devices of the last list of the games on Drive, with no call to Drive.
#[tauri::command]
pub fn cloud_devices(app: AppHandle) -> Vec<CloudDevice> {
    app.state::<Cloud>()
        .existing()
        .map(|s| s.devices())
        .unwrap_or_default()
}

/// «Carica»: the game file goes to Drive (streamed; E09 `cloudQuotaFull` first when it does not
/// fit). Answers its row (as it was when stopped by its X).
#[tauri::command]
pub async fn cloud_game_upload(
    app: AppHandle,
    id: GameKey,
) -> Result<Option<CloudGame>, ErrorCode> {
    let service = app.state::<Cloud>().signed_service(&app)?;
    let record = library::records(&app)
        .into_iter()
        .find(|g| g.id == id && g.listed)
        .ok_or_else(|| ErrorCode::LibraryGameUnknown { id: id.to_string() })?;
    let given = record.path.clone();
    let source = crate::blocking(app.clone(), move |app| upload_source(app, &given)).await??;
    let change = row_change(
        service.upload_game(&record, source).await,
        RowChange::Uploaded,
    )?;
    Ok(game_row(&service, &app, &id, change))
}

/// The game file of «Carica», opened as a game opens (`GameFile`): a path, or on Android a
/// `content://` document read through its descriptor (never by a path the sync could not open).
/// Blocks on the document's provider. A file that cannot be opened is `romUnreadable` (or
/// `documentNotLocal`), with its name and place as the user knows them.
fn upload_source(app: &AppHandle, given: &str) -> Result<GameSource, ErrorCode> {
    let file = crate::game::GameFile::open(app, given)?;
    let reader = file.reader()?;
    let size = reader.metadata().map_err(|e| file.unreadable(&e))?.len();
    let (name, place) = file.shown();
    Ok(GameSource::new(reader, size, file.path(), name, place))
}

/// «Scarica»: the game file comes from Drive into
/// `<app local data>/games/<console>/` (streamed, checked, never over another file) and joins
/// the library (`library://changed` when it is in). Answers its row, already here.
#[tauri::command]
pub async fn cloud_game_download(
    app: AppHandle,
    id: GameKey,
) -> Result<Option<CloudGame>, ErrorCode> {
    let service = app.state::<Cloud>().signed_service(&app)?;
    let change = match service.download_game(&id).await {
        Ok(path) => {
            library::add_file(&app, path);
            RowChange::Downloaded
        }
        // Stopped by its X: nothing came down, the row stays as it was.
        Err(SyncError::Cancelled) => RowChange::Unchanged,
        Err(e) => return Err(e.into()),
    };
    Ok(game_row(&service, &app, &id, change))
}

/// «Rimuovi da Drive»: the game file goes to Drive's trash; its saves and everything on this
/// device stay. Answers its row (null when nothing of it is left to list).
#[tauri::command]
pub async fn cloud_game_remove(
    app: AppHandle,
    id: GameKey,
) -> Result<Option<CloudGame>, ErrorCode> {
    let service = app.state::<Cloud>().signed_service(&app)?;
    let change = row_change(service.remove_game(&id).await, RowChange::Removed)?;
    Ok(game_row(&service, &app, &id, change))
}

/// G04: the two versions of `id`; null when it has no conflict (any more).
#[tauri::command]
pub fn cloud_conflict(app: AppHandle, id: GameKey) -> Option<GameConflict> {
    let service = app.state::<Cloud>().existing()?;
    service.conflict(&game_ref(&app, &id))
}

/// G04's answer: «Continua con …» (`local` / `remote`) or «Tieni entrambe» (`both`). Refused
/// with `saveGameOpen` while the game is open (its files are in use). Answers the status (the
/// game leaves `conflicts`, unless a file changed since the question).
#[tauri::command]
pub async fn cloud_resolve(
    app: AppHandle,
    id: GameKey,
    choice: Choice,
) -> Result<CloudStatus, ErrorCode> {
    let cloud = app.state::<Cloud>();
    let service = cloud.signed_service(&app)?;
    refuse_held(&app, &id)?;
    let prefs = prefs(&app, Some(id.console()));
    service
        .resolve(&prefs, &game_ref(&app, &id), choice)
        .await?;
    Ok(cloud.status_now())
}

/// «Riprova» on the bar of a push after exit that failed (#195): `id`'s saves go up again,
/// whatever the moment settings and the network say (the user asked), told on `cloud://push`
/// (its end on the bar; the answer is the status). Refused with `saveGameOpen` while the game is
/// open (its files are in use).
#[tauri::command]
pub async fn cloud_game_push(app: AppHandle, id: GameKey) -> Result<CloudStatus, ErrorCode> {
    let cloud = app.state::<Cloud>();
    // A notification's «Riprova» may be what started EmuDome: the sign-in not read yet.
    if !cloud.signed_in.load(Ordering::SeqCst) {
        cloud.refresh_signed_in().await?;
    }
    let service = cloud.signed_service(&app)?;
    refuse_held(&app, &id)?;
    let prefs = prefs(&app, Some(id.console()));
    let _guard = PushGuard::new(&cloud.pushes);
    service.push_again(&prefs, &game_ref(&app, &id)).await?;
    Ok(cloud.status_now())
}

/// «Gioca senza aspettare» while a game waits for another device's push (#195): the game opens
/// now with this device's saves, its pull before launch skipped. Nothing while sync is off.
#[tauri::command]
pub fn cloud_skip_next_pull(app: AppHandle, id: GameKey) {
    if let Some(service) = app.state::<Cloud>().existing() {
        service.skip_next_pull(&id);
    }
}

/// G05, before opening a library game (and every few seconds while it waits, #195): whether
/// another device has it open, is pushing its saves, or closed it without pushing them. `free`
/// whenever sync is off, not signed in, or no moment moves its saves by itself.
#[tauri::command]
pub async fn cloud_launch_check(app: AppHandle, id: GameKey) -> Result<InUse, ErrorCode> {
    let cloud = app.state::<Cloud>();
    let prefs = prefs(&app, Some(id.console()));
    if !cloud.active() || !prefs.launch_check_needed() {
        if cloud.active() && prefs.offline() && prefs.games_sync_by_themselves() {
            log::info!("cloud: no network, {id} opens without the in-use check");
        }
        return Ok(InUse::Free);
    }
    let service = cloud.service(&app)?;
    Ok(service.launch_check(&id).await?)
}

/// EmuDome's folders on Drive for the folder question: tagged anywhere, or the `EmuDome` an older
/// version made in «My Drive»; oldest first, each with the devices whose list is in it.
#[tauri::command]
pub async fn cloud_folders(app: AppHandle) -> Result<FoldersDto, ErrorCode> {
    let service = app.state::<Cloud>().signed_service(&app)?;
    Ok(service.folders().await?)
}

/// «Usa questa cartella» (the folder question, or «Cambia cartella» in the Cloud section): the
/// folder `id` (one of `cloud_folders`) is EmuDome's on this device from now on; nothing is
/// deleted on either side (the old folder stays on Drive as it is), the next sync compares this
/// device's files with the new folder's from no base (a file that differs is a G04 question,
/// never overwritten). The sync at start follows. Answers the status.
#[tauri::command]
pub async fn cloud_folder_choose(app: AppHandle, id: String) -> Result<CloudStatus, ErrorCode> {
    let cloud = app.state::<Cloud>();
    let service = cloud.signed_service(&app)?;
    service.choose_folder(&id).await?;
    sync_at_start(&app, service);
    Ok(cloud.status_now())
}

/// «Crea la cartella»: a new folder named `name` (trimmed; the interface sends none empty) in «My
/// Drive», EmuDome's from now on; the sync at start follows. Answers the status.
#[tauri::command]
pub async fn cloud_folder_create(app: AppHandle, name: String) -> Result<CloudStatus, ErrorCode> {
    let cloud = app.state::<Cloud>();
    let service = cloud.signed_service(&app)?;
    service.create_folder(&name).await?;
    sync_at_start(&app, service);
    Ok(cloud.status_now())
}

/// The folder question put off: EmuDome uses the oldest folder found, else makes «EmuDome»
/// (remembered now, or at the first write when Drive cannot be reached); the sync at start
/// follows. Answers the status.
#[tauri::command]
pub async fn cloud_folder_skip(app: AppHandle) -> Result<CloudStatus, ErrorCode> {
    let cloud = app.state::<Cloud>();
    let service = cloud.signed_service(&app)?;
    service.skip_folder().await;
    sync_at_start(&app, service);
    Ok(cloud.status_now())
}

/// «Rinomina la cartella»: EmuDome's folder gets the name `name` (trimmed) on Drive. Answers the
/// status.
#[tauri::command]
pub async fn cloud_folder_rename(app: AppHandle, name: String) -> Result<CloudStatus, ErrorCode> {
    let cloud = app.state::<Cloud>();
    let service = cloud.signed_service(&app)?;
    service.rename_folder(&name).await?;
    Ok(cloud.status_now())
}

/// «Apri in Google Drive»: EmuDome's folder on the Drive website, in the system browser (only on
/// the user's request: it takes the focus). `cloudLinkNotOpened` when the browser does not start
/// or the system opens no link (Android: the button is not offered there).
#[tauri::command]
pub fn cloud_folder_open(app: AppHandle) -> Result<(), ErrorCode> {
    let cloud = app.state::<Cloud>();
    cloud.signed_service(&app)?;
    let folder = cloud.status_now().folder.ok_or_else(|| {
        log::warn!("cloud: no Drive folder found yet to open");
        ErrorCode::CloudLinkNotOpened
    })?;
    system::open_url(&folder.url).map_err(|e| {
        log::warn!("cloud: the Drive folder was not opened in the browser: {e}");
        ErrorCode::CloudLinkNotOpened
    })
}

/// G03's «Gioca senza aspettare»: the pull before `id` opens stops before its next file and the
/// game opens with this device's files. False: no pull of it is running.
#[tauri::command]
pub fn cloud_skip_pull(app: AppHandle, id: GameKey) -> bool {
    app.state::<Cloud>()
        .existing()
        .is_some_and(|s| s.skip_pull(&id))
}

/// The game details' Cloud row (#190): `id`'s saves as this device knows them (`sync/state.json`
/// only, no Drive call): hidden without sync in this build or with `cloud.ssaves` off for its
/// console, signed out, never sent, sent, waiting, or in conflict.
#[tauri::command]
pub fn cloud_game_saves(app: AppHandle, id: GameKey) -> Result<CloudSaves, ErrorCode> {
    let cloud = app.state::<Cloud>();
    let flags = cloud.flags();
    let saves_on = prefs(&app, Some(id.console())).saves;
    if !cloud.active() {
        return Ok(game_saves_row(flags, saves_on, false, None, None));
    }
    Ok(cloud.service(&app)?.game_saves(flags, saves_on, &id))
}

/// The game details' «Sincronizza ora» / «Invia ora» (#190): `id`'s saves both ways, whatever the
/// moment settings and the network say (the user asked); its X is the sync's (`cloud_cancel`
/// with null). Refused with `saveGameOpen` while the game is open (its files are in use).
/// Answers the status (a conflict found asks G04 through `cloud://conflict`).
#[tauri::command]
pub async fn cloud_game_sync(app: AppHandle, id: GameKey) -> Result<CloudStatus, ErrorCode> {
    let cloud = app.state::<Cloud>();
    let service = cloud.signed_service(&app)?;
    refuse_held(&app, &id)?;
    let prefs = prefs(&app, Some(id.console()));
    unless_stopped(service.sync_game(&prefs, &game_ref(&app, &id)).await)?;
    Ok(cloud.status_now())
}

#[cfg(test)]
mod tests {
    use emudome_core::{ErrorCode, SignInProblem};
    use emudome_platform::cloud::AuthorizeError;

    use super::authorize_error;

    #[test]
    fn the_systems_refusals_reach_the_interface_as_their_codes() {
        let code =
            |e: AuthorizeError, interactive: bool| ErrorCode::from(authorize_error(e, interactive));
        for interactive in [true, false] {
            assert_eq!(
                code(AuthorizeError::Cancelled, interactive),
                ErrorCode::CloudSignInFailed {
                    reason: SignInProblem::NotGranted
                }
            );
            assert_eq!(
                code(AuthorizeError::NeedsConsent, interactive),
                ErrorCode::CloudAccessExpired
            );
            assert_eq!(
                code(AuthorizeError::Unavailable("no Play".into()), interactive),
                ErrorCode::CloudSignInUnsupported
            );
        }
        assert_eq!(
            code(AuthorizeError::Failed("net".into()), true),
            ErrorCode::CloudSignInFailed {
                reason: SignInProblem::Other
            }
        );
        assert_eq!(
            code(AuthorizeError::Failed("net".into()), false),
            ErrorCode::CloudRequestFailed
        );
    }
}
