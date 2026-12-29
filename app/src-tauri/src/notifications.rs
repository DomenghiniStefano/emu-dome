//! Tauri side of the notification centre (X03, Trello #32, `emudome_core::notifications`): the
//! store on disk, its commands, and `notifications://changed` with the whole list after every
//! change.
//!
//! The file is `<app local data>/notifications.json`: per device, never synced, like
//! `local-settings/device.json`. Recording happens off the thread that saw the event (the
//! controllers' thread must not wait for the disk); the commands run on a blocking thread.
//! What records a notification today (#386): a new version of EmuDome ready to install
//! (updates.rs, X06: `offer_update`, the one update notice there is, the older ones replaced; at
//! start those of the installed version or older go), the first start of a new version with notes
//! («Novità», news.rs), a game's saves that did not go up and two versions of a game's saves
//! (cloud.rs, each settled by `resolve` once the push goes through or the user chose), a game
//! played on another device (library.rs, from the devices' lists), games a scan added
//! (library.rs), a part not working (health.rs, settled once it works), and the lines of the
//! Cloud's «Attività» (cloud.rs: what a sync moved; one that did not go through, once per outage).
//! A controller connected is a toast only.

use std::sync::Arc;

use emudome_core::notifications::{Matter, Notice, Notification, ProblemPart, Store, SyncProblem};
use emudome_core::ErrorCode;
use parking_lot::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::events;

/// The store, shared by the commands and the recorders.
#[derive(Clone)]
pub struct Notifications(Arc<Mutex<Option<Store>>>);

/// Opens the store (no data folder: nothing is kept, every call answers an empty list), and
/// drops the update notices this version already installed.
pub fn open(app: &AppHandle) -> Notifications {
    let store = crate::dirs::local_or_log(app, "notifications").map(|dir| {
        let mut store = Store::open(dir.join("notifications.json"));
        if let Err(e) = store.forget_installed_updates(env!("CARGO_PKG_VERSION")) {
            log::warn!("installed versions' update notices not dropped: {e:?}");
        }
        store
    });
    let notifications = Notifications(Arc::new(Mutex::new(store)));
    // An earlier run's system notifications of notices read since go (Android: once the activity
    // is attached, #390); a list that cannot be read leaves them.
    if let Ok(list) = notifications.list() {
        emudome_platform::notify::keep_notices(&unread(&list));
    }
    notifications
}

/// The ids of the notices not read yet.
fn unread(list: &[Notification]) -> Vec<u64> {
    list.iter().filter(|n| !n.read).map(|n| n.id).collect()
}

impl Notifications {
    /// Runs `f` on the store; without a data folder, `none` is the answer.
    fn with<R>(
        &self,
        none: R,
        f: impl FnOnce(&mut Store) -> Result<R, ErrorCode>,
    ) -> Result<R, ErrorCode> {
        match self.0.lock().as_mut() {
            Some(store) => f(store),
            None => Ok(none),
        }
    }

    fn list(&self) -> Result<Vec<Notification>, ErrorCode> {
        self.with(Vec::new(), Store::list)
    }
}

/// The whole list, newest first, to the interface; the system notifications of the notices no
/// longer unread go (#386 part 2).
fn changed(app: &AppHandle, state: &Notifications) {
    match state.list() {
        Ok(list) => {
            emudome_platform::notify::keep_notices(&unread(&list));
            if let Err(e) = app.emit(events::NOTIFICATIONS_CHANGED, list) {
                log::warn!("{} not delivered: {e}", events::NOTIFICATIONS_CHANGED);
            }
        }
        Err(e) => log::warn!("notifications not listed: {e:?}"),
    }
}

/// A change to the store, run on the notifications' own thread.
type Job = Box<dyn FnOnce() + Send>;

/// Runs jobs one at a time, in the order they were given, on a thread of its own: a record and
/// the resolve that follows it (a part failing and recovering at once) never swap, and the
/// caller (the controllers' or the audio thread) never waits for the disk.
struct Serial(std::sync::mpsc::Sender<Job>);

impl Serial {
    fn start(name: &str) -> Self {
        let (tx, rx) = std::sync::mpsc::channel::<Job>();
        let spawned = std::thread::Builder::new()
            .name(name.into())
            .spawn(move || rx.into_iter().for_each(|job| job()));
        if let Err(e) = spawned {
            // The receiver is gone with the closure: `run` then does each job where it is asked.
            log::error!("{name} thread not started: {e}");
        }
        Self(tx)
    }

    fn run(&self, job: impl FnOnce() + Send + 'static) {
        if let Err(std::sync::mpsc::SendError(job)) = self.0.send(Box::new(job)) {
            job();
        }
    }
}

/// Every change to the store goes through here (`record`, `resolve`, `settle`,
/// `offer_update`), in order.
fn in_order(job: impl FnOnce() + Send + 'static) {
    static SERIAL: std::sync::OnceLock<Serial> = std::sync::OnceLock::new();
    SERIAL
        .get_or_init(|| Serial::start("emudome-notices"))
        .run(job);
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
}

/// Records `notice` on the notifications' thread, in order, and tells the interface. A failure is logged: the
/// short toast the interface showed for the same event already told the user.
pub fn record(app: &AppHandle, notice: Notice) {
    let app = app.clone();
    in_order(move || {
        if let Err(e) = record_now(&app, notice) {
            log::warn!("notification not recorded: {e:?}");
        }
    });
}

/// Records `notice` on this thread (a blocking one) and tells the interface: for a caller that
/// must know it was written before going on (`news.rs` writes its marker after it).
pub fn record_now(app: &AppHandle, notice: Notice) -> Result<(), ErrorCode> {
    let Some(state) = app.try_state::<Notifications>().map(|s| s.inner().clone()) else {
        return Ok(());
    };
    state.with(None, |s| s.record(notice, now_ms()).map(Some))?;
    changed(app, &state);
    Ok(())
}

/// The matter is settled (`Notifications::resolve`), on a blocking thread; the interface is
/// told when a notification went.
pub fn resolve(app: &AppHandle, matter: Matter) {
    let app = app.clone();
    in_order(move || {
        let Some(state) = app.try_state::<Notifications>().map(|s| s.inner().clone()) else {
            return;
        };
        match state.with(false, |s| s.resolve(&matter)) {
            Ok(true) => changed(&app, &state),
            Ok(false) => {}
            Err(e) => log::warn!("notification of {matter:?} not settled: {e:?}"),
        }
    });
}

/// Settles every open matter `open` says is over (`Notifications::settle`), on a blocking
/// thread; the interface is told when a notification went.
pub fn settle(app: &AppHandle, open: impl Fn(&Matter) -> bool + Send + 'static) {
    settle_with(app, move || open);
}

/// As [`settle`], `open` made in the job itself: from a state read in order with the records
/// before it (health.rs's start: a part failing just before is not settled by a stale reading).
pub fn settle_with<F: Fn(&Matter) -> bool>(
    app: &AppHandle,
    make: impl FnOnce() -> F + Send + 'static,
) {
    let app = app.clone();
    in_order(move || {
        let Some(state) = app.try_state::<Notifications>().map(|s| s.inner().clone()) else {
            return;
        };
        let open = make();
        match state.with(false, |s| s.settle(&open)) {
            Ok(true) => changed(&app, &state),
            Ok(false) => {}
            Err(e) => log::warn!("open notifications not settled: {e:?}"),
        }
    });
}

/// A new version offered (X06): the one update notice there is, on a blocking thread
/// (`Notifications::offer_update`); the interface is told when it changed.
pub fn offer_update(app: &AppHandle, version: String) {
    let app = app.clone();
    in_order(move || {
        let Some(state) = app.try_state::<Notifications>().map(|s| s.inner().clone()) else {
            return;
        };
        match state.with(false, |s| s.offer_update(&version, now_ms())) {
            Ok(true) => changed(&app, &state),
            Ok(false) => {}
            Err(e) => log::warn!("update notice not recorded: {e:?}"),
        }
    });
}

/// A part stopped working (`Notifications::report_problem`: not again while it was reported and
/// has not recovered), on the notifications' thread; the interface is told when it was recorded.
pub fn report_problem(app: &AppHandle, part: ProblemPart) {
    let app = app.clone();
    in_order(move || {
        let Some(state) = app.try_state::<Notifications>().map(|s| s.inner().clone()) else {
            return;
        };
        match state.with(false, |s| s.report_problem(part, now_ms())) {
            Ok(true) => changed(&app, &state),
            Ok(false) => {}
            Err(e) => log::warn!("problem notice not recorded: {e:?}"),
        }
    });
}

/// A sync did not go through (`Notifications::report_sync_failure`: one line an outage), on the
/// notifications' thread; the interface is told when the line was added.
pub fn sync_failed(app: &AppHandle, problem: SyncProblem) {
    let app = app.clone();
    in_order(move || {
        let Some(state) = app.try_state::<Notifications>().map(|s| s.inner().clone()) else {
            return;
        };
        match state.with(false, |s| s.report_sync_failure(problem, now_ms())) {
            Ok(true) => changed(&app, &state),
            Ok(false) => {}
            Err(e) => log::warn!("sync failure not recorded: {e:?}"),
        }
    });
}

/// A sync went through (`Notifications::sync_worked`): the next failure is news again. Nothing
/// the interface shows changes.
pub fn sync_worked(app: &AppHandle) {
    let app = app.clone();
    in_order(move || {
        let Some(state) = app.try_state::<Notifications>().map(|s| s.inner().clone()) else {
            return;
        };
        if let Err(e) = state.with(false, Store::sync_worked) {
            log::warn!("end of the sync's outage not recorded: {e:?}");
        }
    });
}

/// Every notification, newest first.
#[tauri::command]
pub async fn notifications_list(app: AppHandle) -> Result<Vec<Notification>, ErrorCode> {
    crate::blocking(app, |app| app.state::<Notifications>().list()).await?
}

/// Marks one read.
#[tauri::command]
pub async fn notifications_mark_read(app: AppHandle, id: u64) -> Result<(), ErrorCode> {
    crate::blocking(app, move |app| {
        let state: State<Notifications> = app.state();
        if state.with(false, |s| s.mark_read(id))? {
            changed(app, &state);
        }
        Ok(())
    })
    .await?
}

/// «Segna tutte come lette».
#[tauri::command]
pub async fn notifications_mark_all_read(app: AppHandle) -> Result<(), ErrorCode> {
    crate::blocking(app, |app| {
        let state: State<Notifications> = app.state();
        if state.with(false, Store::mark_all_read)? {
            changed(app, &state);
        }
        Ok(())
    })
    .await?
}

/// Removes the ones given (the user's ×).
#[tauri::command]
pub async fn notifications_remove(app: AppHandle, ids: Vec<u64>) -> Result<(), ErrorCode> {
    crate::blocking(app, move |app| {
        let state: State<Notifications> = app.state();
        if state.with(false, |s| s.remove(&ids))? {
            changed(app, &state);
        }
        Ok(())
    })
    .await?
}

/// «Elimina le lette».
#[tauri::command]
pub async fn notifications_clear_read(app: AppHandle) -> Result<(), ErrorCode> {
    crate::blocking(app, |app| {
        let state: State<Notifications> = app.state();
        if state.with(false, Store::clear_read)? {
            changed(app, &state);
        }
        Ok(())
    })
    .await?
}

/// «Elimina tutte».
#[tauri::command]
pub async fn notifications_clear_all(app: AppHandle) -> Result<(), ErrorCode> {
    crate::blocking(app, |app| {
        let state: State<Notifications> = app.state();
        if state.with(false, Store::clear_all)? {
            changed(app, &state);
        }
        Ok(())
    })
    .await?
}

/// A notice as a system notification (#386 part 2): the interface asks for it when a notice
/// arrives while EmuDome is not in front, with its words; its game's cover and latest screenshot
/// are found here. Nothing on a system that shows none (`notify::NOTICES`), nor for a notice no
/// longer there or already read.
#[tauri::command]
pub async fn notifications_toast(
    app: AppHandle,
    id: u64,
    title: String,
    text: String,
    game: Option<String>,
    action: Option<String>,
    action_label: Option<String>,
) -> Result<(), ErrorCode> {
    if !emudome_platform::notify::NOTICES {
        return Ok(());
    }
    crate::blocking(app, move |app| {
        let state: State<Notifications> = app.state();
        let list = state.list()?;
        let Some(n) = list.iter().find(|n| n.id == id && !n.read) else {
            return Ok(());
        };
        let key = n.notice.game().cloned();
        let logo = key
            .as_ref()
            .and_then(|k| crate::library::cover_file(app, k));
        let hero = key.as_ref().and_then(|k| latest_screenshot(app, k));
        emudome_platform::notify::notice(&emudome_platform::notify::Notice {
            id,
            title: &title,
            text: &text,
            game: game.as_deref(),
            action: action
                .as_deref()
                .zip(action_label.as_deref())
                .map(|(id, label)| emudome_platform::notify::NoticeAction { label, id }),
            logo: logo.as_deref(),
            hero: hero.as_deref(),
        });
        Ok(())
    })
    .await?
}

/// The newest screenshot of a game, if it has one.
fn latest_screenshot(app: &AppHandle, game: &emudome_core::GameKey) -> Option<std::path::PathBuf> {
    let dir = emudome_core::screenshot::game_dir(&app.state::<crate::AppState>().save_dir(), game);
    let shots = emudome_core::screenshot::list(&dir)
        .inspect_err(|e| log::warn!("screenshots of {game} not listed: {e}"))
        .ok()?;
    shots.first().map(|s| dir.join(&s.name))
}

#[cfg(test)]
mod tests {
    use super::Serial;
    use std::sync::{mpsc, Arc};

    /// #386: a part that fails and recovers at once leaves no open notice behind: its record and
    /// its resolve run in the order asked.
    #[test]
    fn jobs_run_one_at_a_time_in_the_order_given() {
        let serial = Serial::start("test-notices");
        let seen = Arc::new(parking_lot::Mutex::new(Vec::new()));
        for i in 0..200 {
            let seen = seen.clone();
            serial.run(move || seen.lock().push(i));
        }
        let (done, wait) = mpsc::channel();
        serial.run(move || done.send(()).unwrap());
        wait.recv().unwrap();
        assert_eq!(*seen.lock(), (0..200).collect::<Vec<_>>());
    }
}
