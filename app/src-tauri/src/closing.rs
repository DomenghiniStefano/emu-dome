//! The close flow carried out (Trello #86): closing the window, quitting, closing the game and
//! opening another one wait for the open game's exit writes on a worker thread, never in the
//! event loop, and tell the interface each step on `emu://closing` (`close_flow::Progress`).
//!
//! The decisions are `emudome_core::close_flow` (pure, tested there); this module only does what
//! it returns; the game itself is taken out and ended through `GameSession` (`game_session.rs`).
//! Locks: `flow` may be held while the game is taken, never the other way round (the worker
//! drops `closing` before feeding the flow).
//!
//! Quitting while a closed game's saves still go up to Google Drive (#195, `cloud::after_exit`):
//! the window is hidden at once and the app exits when the pushes end, or after
//! `close_flow::PUSH_GRACE` (the decision `close_flow::wait_for_pushes`, pure and tested there);
//! a push cut off there leaves the game pending for the next start.

use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::time::{Duration, Instant};

use emudome_core::close_flow::{
    saved_hold, wait_for_pushes, Action, CloseFlow, ExitStep, Input, Purpose,
};
use emudome_core::{Closed, ErrorCode, ExitSave, CLOSE_TIMEOUT};
use parking_lot::{Condvar, Mutex};
use tauri::{AppHandle, Emitter, Manager};

use crate::cloud;
use crate::game_session::Leaving;
use crate::AppState;

/// How often the worker looks at the game's thread between its timeouts: also the longest
/// «Close anyway» waits for the worker to hand the session over.
const POLL: Duration = Duration::from_millis(100);
/// How often quitting looks whether the pushes to Drive ended.
const PUSH_POLL: Duration = Duration::from_millis(200);

/// The close flow's state in the app (a field of `AppState`).
pub struct Closer {
    flow: Mutex<CloseFlow>,
    /// Woken when a close finishes: the commands waiting for the game to be closed.
    finished: Condvar,
    /// The game whose thread the worker waits for; taken by «Close anyway» and by the last
    /// resort on `RunEvent::Exit`.
    closing: Mutex<Option<Leaving>>,
    /// When the current wait began (`WaitAgain` starts it again).
    wait_from: Mutex<Instant>,
    /// The exit code asked for (`app.exit(code)`, the bench's), used once the game is closed.
    exit_code: AtomicI32,
    /// Quitting waits for the pushes to Drive (#195): set once the wait began.
    awaiting_pushes: AtomicBool,
    /// The wait for the pushes is over: the next exit request goes on.
    pushes_waited: AtomicBool,
}

impl Default for Closer {
    fn default() -> Self {
        Self {
            flow: Mutex::new(CloseFlow::new()),
            finished: Condvar::new(),
            closing: Mutex::new(None),
            wait_from: Mutex::new(Instant::now()),
            exit_code: AtomicI32::new(0),
            awaiting_pushes: AtomicBool::new(false),
            pushes_waited: AtomicBool::new(false),
        }
    }
}

/// The window's X or a quit (`ExitRequested`, with its exit code if any). Returns whether the
/// event may go on; otherwise the caller prevents it and the app exits when the game is closed.
pub fn request_quit(app: &AppHandle, state: &AppState, code: Option<i32>) -> bool {
    if let Some(code) = code {
        state.closer.exit_code.store(code, Ordering::SeqCst);
    }
    let game_open = state.games.is_open();
    let proceed = feed(
        app,
        state,
        Input::Request {
            purpose: Purpose::Quit,
            game_open,
        },
        ExitSave::Setting,
    );
    if proceed && holds_for_pushes(app, state) {
        // Nothing open: the pushes of the games closed before are what is left (#195).
        exit_after_pushes(app, state);
        return false;
    }
    proceed
}

/// Whether quitting now would cut a push to Drive short (and its wait is not over).
fn holds_for_pushes(app: &AppHandle, state: &AppState) -> bool {
    !state.closer.pushes_waited.load(Ordering::SeqCst) && cloud::pushes_running(app)
}

/// Exits with the code asked for, once the pushes to Drive of the games closed ended or after
/// `PUSH_GRACE` (#195): the window is hidden meanwhile, so the app looks closed at once.
///
/// On Android the foreground service of the pushes (`emudome_platform::notify`, #195 step 2, #319)
/// is what keeps the process alive while the quit waits, once the window is gone: it started with
/// the push, and is asked for again here, while the app is still in front, in case that start was
/// refused. If the system still refuses, or ends the process anyway, the push stays pending
/// (`sync/state.json`) and runs at the next start.
fn exit_after_pushes(app: &AppHandle, state: &AppState) {
    let closer = &state.closer;
    let code = closer.exit_code.load(Ordering::SeqCst);
    if !holds_for_pushes(app, state) {
        app.exit(code);
        return;
    }
    if closer.awaiting_pushes.swap(true, Ordering::SeqCst) {
        // Already waiting: its end exits.
        return;
    }
    log::info!("quitting: the window hides while the saves go up to Google Drive");
    // From here a failed push is a system notification (#195): nobody sees the window.
    if let Some(notices) = crate::push_notices::of(app) {
        notices.set_in_front(false);
        notices.hold_for_pushes();
    }
    if let Some(window) = app.get_window("main") {
        if let Err(e) = window.hide() {
            log::warn!("the window could not be hidden while the saves go up: {e}");
        }
    }
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let from = Instant::now();
        while wait_for_pushes(cloud::pushes_running(&app), from.elapsed()) {
            std::thread::sleep(PUSH_POLL);
        }
        if cloud::pushes_running(&app) {
            log::warn!("quitting before the saves went up to Google Drive: they stay pending");
        }
        let state = app.state::<AppState>();
        state.closer.pushes_waited.store(true, Ordering::SeqCst);
        app.exit(state.closer.exit_code.load(Ordering::SeqCst));
    });
}

/// Closes the open game (back to the library, or before opening another one) and waits until
/// it is closed, the user's «Wait» / «Close anyway» included. `exit` says what the close does
/// about the auto quick save (the quick menu's «Salva e chiudi» / «Chiudi senza salvare»;
/// `ExitSave::Setting` everywhere else); it applies only to the close this request starts.
/// `Err(AppClosing)`: the app is exiting meanwhile. Blocks: never call it from the event loop's
/// thread (the commands that do are `async`).
pub fn close_game(app: &AppHandle, state: &AppState, exit: ExitSave) -> Result<(), ErrorCode> {
    let game_open = state.games.is_open();
    feed(
        app,
        state,
        Input::Request {
            purpose: Purpose::Game,
            game_open,
        },
        exit,
    );
    let mut flow = state.closer.flow.lock();
    while flow.busy() {
        state.closer.finished.wait(&mut flow);
    }
    if flow.exiting() {
        return Err(ErrorCode::AppClosing);
    }
    Ok(())
}

/// «Wait», after a timeout.
#[tauri::command]
pub fn close_wait(app: AppHandle, state: tauri::State<'_, AppState>) {
    feed(&app, &state, Input::Wait, ExitSave::Setting);
}

/// «Close anyway», after a timeout (the game is let go) or a failed write.
#[tauri::command]
pub fn close_anyway(app: AppHandle, state: tauri::State<'_, AppState>) {
    feed(&app, &state, Input::CloseAnyway, ExitSave::Setting);
}

/// `RunEvent::Exit`, which cannot be prevented: whatever is still open closes now, in the event
/// loop, waiting while a save write is in progress and letting it go after `CLOSE_TIMEOUT` with
/// none (`Session::close`; the last resort: every other way out went through the flow). Each close
/// can wait up to `CLOSE_CEILING` (120 s), and there may be two in a row (the open game, then one
/// still in the flow).
pub fn close_now(app: &AppHandle, state: &AppState) {
    if let Some((core, Closed::Abandoned)) = state.games.close(CLOSE_TIMEOUT) {
        log::warn!("the game did not close: let go");
        crate::say_core_needs_restart(app, core.name());
    }
    let closing = state.closer.closing.lock().take();
    if let Some(closing) = closing {
        if closing.close(CLOSE_TIMEOUT) == Closed::Abandoned {
            log::warn!("the closing game did not end: let go");
        }
    }
}

/// One step of the flow and its actions. Returns whether a request may go on (`Proceed`). `exit`
/// goes with the close the step starts, if it starts one (`StartClose`): it is passed down, not
/// kept, so no other request's close can pick it up.
fn feed(app: &AppHandle, state: &AppState, input: Input, exit: ExitSave) -> bool {
    let closer = &state.closer;
    let mut flow = closer.flow.lock();
    let mut proceed = false;
    for action in flow.step(input) {
        match action {
            Action::Proceed => proceed = true,
            Action::Show(progress) => {
                if let Err(e) = app.emit(crate::events::CLOSING, &progress) {
                    log::warn!("closing progress not sent to the interface: {e}");
                }
            }
            Action::StartClose => start(app, state, exit),
            Action::WaitAgain => *closer.wait_from.lock() = Instant::now(),
            Action::HoldSaved(purpose) => after(app, saved_hold(purpose), Input::SavedShown),
            Action::Abandon => abandon(app, state),
            Action::Finish(purpose) => {
                closer.finished.notify_all();
                match purpose {
                    Purpose::Quit => exit_after_pushes(app, state),
                    Purpose::Game => {}
                }
            }
        }
    }
    proceed
}

/// Feeds `input` after `delay`, on a blocking thread of the async runtime.
fn after(app: &AppHandle, delay: Duration, input: Input) {
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        std::thread::sleep(delay);
        feed(&app, &app.state::<AppState>(), input, ExitSave::Setting);
    });
}

/// Takes the open game, asks its thread to stop (its auto quick save as `exit` says) and waits for
/// it on a worker.
fn start(app: &AppHandle, state: &AppState, exit: ExitSave) {
    let Some(leaving) = state.games.take() else {
        // Gone in between: nothing to wait for.
        after(app, Duration::ZERO, Input::Written);
        return;
    };
    leaving.stop(exit);
    *state.closer.wait_from.lock() = Instant::now();
    *state.closer.closing.lock() = Some(leaving);
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || worker(&app));
}

/// What the close flow is told after one wait: the exit writes started since the last one, in
/// the order they started, then the end once the thread answered (`written`).
fn after_wait(steps: Vec<ExitStep>, written: Option<Result<(), ErrorCode>>) -> Vec<Input> {
    let end = written.map(|written| match written {
        Ok(()) => Input::Written,
        Err(error) => {
            log::warn!("the closing game's saves were not all written: {error:?}");
            Input::Failed(error)
        }
    });
    steps.into_iter().map(Input::Writing).chain(end).collect()
}

/// The worker: waits for the closing game's thread, `POLL` at a time, and reports a timeout
/// each time `CLOSE_TIMEOUT` passes since the wait began.
fn worker(app: &AppHandle) {
    let state = app.state::<AppState>();
    loop {
        let (written, steps, after_end) = {
            let mut closing = state.closer.closing.lock();
            let Some(current) = closing.as_mut() else {
                // Let go («Close anyway») or closed by the last resort: nothing to report.
                return;
            };
            // Once it answers, the game's files are free again (the Saves screen refused them).
            let written = current.wait(POLL);
            // Taken after the wait, so a thread that ended has said all of its writes.
            let steps = current.take_exit_steps();
            let after_end = match written {
                Some(_) => closing.take().and_then(|mut ended| ended.take_after_end()),
                None => None,
            };
            (written, steps, after_end)
        };
        // What the session left behind is looked at once its thread ended, off the lock.
        if let Some(check) = after_end {
            check();
        }
        let ended = written.is_some();
        for input in after_wait(steps, written) {
            feed(app, &state, input, ExitSave::Setting);
        }
        if ended {
            return;
        }
        if state.closer.wait_from.lock().elapsed() >= CLOSE_TIMEOUT {
            feed(app, &state, Input::TimedOut, ExitSave::Setting);
        }
    }
}

/// «Close anyway» after a timeout: the closing game's thread is let go (it writes nothing more,
/// its core is refused until EmuDome restarts).
fn abandon(app: &AppHandle, state: &AppState) {
    let closing = state.closer.closing.lock().take();
    if let Some(closing) = closing {
        log::warn!("closing abandoned by the user: the last progress may be lost");
        let core = closing.core();
        closing.abandon();
        crate::say_core_needs_restart(app, core.name());
    }
}

#[cfg(test)]
mod tests {
    use emudome_core::close_flow::{ExitStep, Input};
    use emudome_core::{ErrorCode, IoCause};

    use super::after_wait;

    #[test]
    fn each_exit_write_is_told_in_order_and_before_the_end() {
        let steps = vec![ExitStep::GameSave, ExitStep::AutoSave, ExitStep::GameSave];
        let writing: Vec<Input> = steps.iter().copied().map(Input::Writing).collect();
        assert_eq!(after_wait(steps.clone(), None), writing);
        assert_eq!(
            after_wait(steps.clone(), Some(Ok(()))),
            [writing.clone(), vec![Input::Written]].concat()
        );
        let error = ErrorCode::SaveFileFailed {
            cause: IoCause::Other,
        };
        assert_eq!(
            after_wait(steps, Some(Err(error.clone()))),
            [writing, vec![Input::Failed(error)]].concat()
        );
        assert_eq!(after_wait(Vec::new(), None), Vec::new());
    }
}
