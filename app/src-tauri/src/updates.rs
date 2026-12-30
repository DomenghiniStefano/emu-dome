//! EmuDome updating itself (Trello #44; Android through Google Play, #209):
//! `emudome_core::updates::UpdateFlow` carried out.
//!
//! One thread, `emudome-updates`, does the slow steps (asking the release server or Google Play,
//! downloading, starting the installer: `emudome_platform::updater`) one at a time, and wakes
//! once a minute for the automatic check of `general.updates`; the commands only change the flow
//! and wake it.
//! Every change sends the whole `UpdateStatus` on `updates://changed`. A version ready to install
//! is also the one update notice in the notification centre (`Notice::UpdateReady`, replacing
//! any older one; `notifications::offer_update`). X06
//! (the interface) shows it outside the game only; installing refuses while a game is open
//! (`updateGameOpen`): the restart never cuts a game's saves. On Android Google Play asks the user
//! in its own sheet when the download starts (`updater::STORE_ASKS_FIRST`); a no there puts the
//! offer off, with no error.

use std::sync::atomic::Ordering;
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::Arc;
use std::time::Duration;

use emudome_core::settings::{keys, Scope};
use emudome_core::updates::{UpdateAction, UpdateFlow, UpdatePolicy, UpdateStatus};
use emudome_core::{ErrorCode, PlayUpdateProblem};
use emudome_platform::updater::{self, DownloadedUpdate, FoundStage, FoundUpdate, UpdateError};
use parking_lot::Mutex;
use tauri::{AppHandle, Emitter, Manager};

use crate::events;
use crate::now_ms;

/// How often the thread looks at the clock for the automatic check.
const TICK: Duration = Duration::from_secs(60);

struct Inner {
    flow: UpdateFlow,
    /// The version the server announced, and its download once done.
    found: Option<FoundUpdate>,
    downloaded: Option<DownloadedUpdate>,
    /// The version last recorded as a notification.
    noticed: Option<String>,
}

enum Msg {
    /// Look at the clock and the policy now.
    Wake,
    Run(UpdateAction),
}

/// The updater's state, managed by Tauri.
#[derive(Clone)]
pub struct Updates {
    inner: Arc<Mutex<Inner>>,
    tx: Sender<Msg>,
}

/// Starts the updater thread (once, in setup) and returns its state.
pub fn start(app: &AppHandle) -> Updates {
    let flow = UpdateFlow::new(updater::CONFIGURED, policy(app));
    let flow = if updater::STORE_ASKS_FIRST {
        flow.with_store_consent()
    } else {
        flow
    };
    let (tx, rx) = channel();
    let updates = Updates {
        inner: Arc::new(Mutex::new(Inner {
            flow,
            found: None,
            downloaded: None,
            noticed: None,
        })),
        tx,
    };
    if updater::CONFIGURED {
        let (u, a) = (updates.clone(), app.clone());
        if let Err(e) = std::thread::Builder::new()
            .name("emudome-updates".into())
            .spawn(move || run(&a, &u, &rx))
        {
            log::error!("updates thread not started: {e}");
        }
    } else {
        log::info!("updates: this build cannot update itself (no update key)");
    }
    updates
}

/// `general.updates` as this device resolves it.
fn policy(app: &AppHandle) -> UpdatePolicy {
    let id = keys::Reader::new(crate::settings::resolver(app, &Scope::Global))
        .text(keys::GENERAL_UPDATES);
    UpdatePolicy::from_id(&id).unwrap_or_default()
}

/// A setting changed: the thread reads `general.updates` again.
pub fn settings_changed(app: &AppHandle, changed: &[&str]) {
    if changed.contains(&keys::GENERAL_UPDATES.as_str()) {
        if let Some(u) = app.try_state::<Updates>() {
            u.wake(Msg::Wake);
        }
    }
}

impl Updates {
    fn wake(&self, msg: Msg) {
        // The thread is gone only in a build that cannot update: the flow already says so.
        if self.tx.send(msg).is_err() {
            log::debug!("updates thread not running");
        }
    }

    fn status(&self) -> UpdateStatus {
        self.inner.lock().flow.status()
    }

    /// Changes the flow, tells the interface, and hands the action it returns to the thread.
    fn change(
        &self,
        app: &AppHandle,
        f: impl FnOnce(&mut Inner) -> Result<Option<UpdateAction>, ErrorCode>,
    ) -> Result<UpdateStatus, ErrorCode> {
        let action = f(&mut self.inner.lock())?;
        let status = self.changed(app);
        if let Some(action) = action {
            self.wake(Msg::Run(action));
        }
        Ok(status)
    }

    /// Sends the status, and records a newly offered version as a notification.
    fn changed(&self, app: &AppHandle) -> UpdateStatus {
        let (status, notice) = {
            let mut inner = self.inner.lock();
            let offered = inner.flow.offered().map(str::to_owned);
            let notice = offered.filter(|v| inner.noticed.as_ref() != Some(v));
            if let Some(v) = &notice {
                inner.noticed = Some(v.clone());
            }
            (inner.flow.status(), notice)
        };
        if let Some(version) = notice {
            crate::notifications::offer_update(app, version);
        }
        if let Err(e) = app.emit(events::UPDATES_CHANGED, status.clone()) {
            log::warn!("{} not delivered: {e}", events::UPDATES_CHANGED);
        }
        status
    }
}

fn run(app: &AppHandle, updates: &Updates, rx: &Receiver<Msg>) {
    loop {
        let due = {
            let mut inner = updates.inner.lock();
            inner.flow.set_policy(policy(app));
            inner.flow.tick(now_ms())
        };
        if due.is_some() {
            updates.changed(app);
        }
        carry_out_all(app, updates, due);
        match rx.recv_timeout(TICK) {
            Ok(Msg::Wake) | Err(RecvTimeoutError::Timeout) => {}
            Ok(Msg::Run(action)) => carry_out_all(app, updates, Some(action)),
            Err(RecvTimeoutError::Disconnected) => return,
        }
    }
}

/// `first`, then whatever the flow asks after it, telling the interface after each step.
fn carry_out_all(app: &AppHandle, updates: &Updates, first: Option<UpdateAction>) {
    let mut next = first;
    while let Some(action) = next.take() {
        next = carry_out(app, updates, action);
        updates.changed(app);
    }
}

/// The code of a step that failed: no updater as itself, Google Play's refusals as theirs, any
/// other failure as `failed` (its text is in the log, written by the caller). `Declined` is not a
/// failure: the download step handles it before.
fn code_of(e: UpdateError, failed: ErrorCode) -> ErrorCode {
    match e {
        UpdateError::Unavailable => ErrorCode::UpdateUnavailable,
        UpdateError::NotAllowed => ErrorCode::UpdatePlayFailed {
            reason: PlayUpdateProblem::NotAllowed,
        },
        UpdateError::NotInstalled(_) => ErrorCode::UpdatePlayFailed {
            reason: PlayUpdateProblem::NotInstalled,
        },
        UpdateError::Declined | UpdateError::Failed(_) => failed,
    }
}

/// One slow step, on the updater thread; returns what the flow asks next.
fn carry_out(app: &AppHandle, updates: &Updates, action: UpdateAction) -> Option<UpdateAction> {
    match action {
        UpdateAction::Check => {
            let result = updater::check_update(app);
            let mut inner = updates.inner.lock();
            let found = match result {
                Ok(found) => {
                    let version = found.as_ref().map(|f| (f.version().to_owned(), f.stage()));
                    inner.found = found;
                    inner.downloaded = None;
                    match version {
                        Some((v, FoundStage::New)) => {
                            log::info!("update: version {v} is available");
                            Ok(Some(v))
                        }
                        // Accepted in an earlier run: the download step takes it up.
                        Some((v, FoundStage::Downloading | FoundStage::Downloaded)) => {
                            log::info!("update: version {v} already on its way, taken up");
                            return inner.flow.resumed(v, now_ms());
                        }
                        None => Ok(None),
                    }
                }
                Err(UpdateError::Unavailable) => {
                    log::info!("update: this installation cannot update itself");
                    Err(ErrorCode::UpdateUnavailable)
                }
                Err(e) => {
                    log::warn!("update check failed: {e:?}");
                    Err(code_of(e, ErrorCode::UpdateCheckFailed))
                }
            };
            inner.flow.checked(found, now_ms())
        }
        UpdateAction::Download { version } => {
            // The download runs without the lock: the commands still answer meanwhile.
            let found = updates.inner.lock().found.take();
            let Some(found) = found else {
                return updates
                    .inner
                    .lock()
                    .flow
                    .downloaded(version, Err(ErrorCode::UpdateNotReady));
            };
            let result = updater::download_update(&found);
            let mut inner = updates.inner.lock();
            inner.found = Some(found);
            let result = match result {
                Ok(bytes) => {
                    log::info!("update: version {version} downloaded and verified");
                    inner.downloaded = Some(bytes);
                    Ok(())
                }
                Err(UpdateError::Declined) => {
                    log::info!("update: version {version} declined on Google Play's sheet, or left to its page");
                    inner.flow.download_declined(version);
                    return None;
                }
                Err(e) => {
                    log::warn!("update download failed: {e:?}");
                    Err(code_of(e, ErrorCode::UpdateDownloadFailed))
                }
            };
            inner.flow.downloaded(version, result)
        }
        UpdateAction::Install { version } => {
            let refused = app.try_state::<crate::AppState>().and_then(|s| refusal(&s));
            // Taken out, so the lock is let go before the install: off the main thread a
            // restart never returns, and `updates_status` on it would wait for the lock (Linux).
            let ready = match refused {
                Some(refused) => Err(refused),
                None => {
                    let mut inner = updates.inner.lock();
                    match (inner.found.take(), inner.downloaded.take()) {
                        (Some(found), Some(bytes)) => Ok((found, bytes)),
                        (found, downloaded) => {
                            inner.found = found;
                            inner.downloaded = downloaded;
                            Err(ErrorCode::UpdateNotReady)
                        }
                    }
                }
            };
            let error = match ready {
                Err(error) => error,
                Ok((found, bytes)) => {
                    log::info!("update: installing version {version}, EmuDome restarts");
                    // Returns only when it failed (Windows exits for the installer).
                    let result = updater::install_update(app, &found, &bytes);
                    let mut inner = updates.inner.lock();
                    // This thread is the only one that finds or downloads: nothing replaced them.
                    inner.found = Some(found);
                    inner.downloaded = Some(bytes);
                    match result {
                        Ok(()) => return None,
                        Err(UpdateError::Declined) => {
                            // Android: Google Play's page took the install over (#215).
                            // Not a failure: the offer is put off as with «Più tardi».
                            log::info!("update: version {version} left to Google Play");
                            inner.flow.download_declined(version);
                            return None;
                        }
                        Err(e) => {
                            log::warn!("update install failed: {e:?}");
                            code_of(e, ErrorCode::UpdateInstallFailed)
                        }
                    }
                }
            };
            updates
                .inner
                .lock()
                .flow
                .install_failed(version, error.clone());
            if let Err(e) = app.emit(events::SESSION, emudome_core::Event::Error { error }) {
                log::warn!("update error not delivered: {e}");
            }
            None
        }
    }
}

/// Where the update stands (`about.upd`, X06).
#[tauri::command]
pub fn updates_status(state: tauri::State<'_, Updates>) -> UpdateStatus {
    state.status()
}

/// «Controlla ora»: one check now, whatever `general.updates` says.
#[tauri::command]
pub fn updates_check(
    app: AppHandle,
    state: tauri::State<'_, Updates>,
) -> Result<UpdateStatus, ErrorCode> {
    state.change(&app, |inner| inner.flow.check_now(now_ms()))
}

/// X06 «Più tardi»: the card hides for this version until EmuDome starts again.
#[tauri::command]
pub fn updates_later(app: AppHandle, state: tauri::State<'_, Updates>) -> UpdateStatus {
    state
        .change(&app, |inner| {
            inner.flow.later();
            Ok(None)
        })
        .unwrap_or_else(|_| state.status())
}

/// Why an update cannot install now: a game opening or open, or the saves moving (installing
/// ends the process).
fn refusal(state: &crate::AppState) -> Option<ErrorCode> {
    if state.games.held().is_some() {
        return Some(ErrorCode::UpdateGameOpen);
    }
    state
        .saves_moving
        .load(Ordering::SeqCst)
        .then_some(ErrorCode::SavesMoveRunning)
}

/// X06 «Aggiorna l’app»: installs the downloaded version (downloads it first with «ask
/// first») and restarts. Refused while a game is open.
#[tauri::command]
pub fn updates_install(
    app: AppHandle,
    state: tauri::State<'_, Updates>,
    games: tauri::State<'_, crate::AppState>,
) -> Result<UpdateStatus, ErrorCode> {
    if let Some(refused) = refusal(&games) {
        return Err(refused);
    }
    state.change(&app, |inner| inner.flow.install())
}
