//! Closing a game whose exit writes must reach the disk before anything else happens (Trello
//! #86): the window's X, quitting, closing the game to the library, opening another one.
//!
//! A pure state machine: [`CloseFlow::step`] takes what happened and returns what to do. The
//! shell (`app/src-tauri/src/closing.rs`) carries the actions out: it stops the session, waits
//! for its thread on a worker (never in the event loop), tells the interface each [`Progress`]
//! (`emu://closing`) and exits the app or lets the waiting command return. The shell also feeds
//! each exit write as the game's thread starts it ([`Input::Writing`]), for the interface to say
//! which one runs ([`Progress::step`]).
//!
//! ```text
//! Idle ──request──▶ Saving ──written──▶ Saved ──after SAVED_VISIBLE──▶ finish (exit / back)
//!                    │  ▲                 ▲
//!          timed out │  │ wait            │ written (late)
//!                    ▼  │                 │
//!                   Stuck ────────────────┘
//!                    │ close anyway: let the session go, finish
//! Saving / Stuck ──failed──▶ Failed ──close anyway──▶ finish
//! ```
//!
//! A request while a close runs starts nothing: the X pressed twice is ignored, and a quit
//! arriving while a game closes to the library turns that close into a quit.

use std::time::Duration;

use serde::Serialize;
use ts_rs::TS;

use crate::ErrorCode;

/// How long «Saved» stays on screen before the game goes, so it is read. The interface keeps its
/// closing scene up longer by itself, for its party (`CLOSE_DONE_MS`, game-open's `variants.ts`).
pub const SAVED_VISIBLE: Duration = Duration::from_millis(600);

/// How long «Saved» stays before the app exits: the closing scene's whole party (`is-done`), since
/// the window is gone after it and nothing else can keep the scene up. The one source of that
/// length: the contract writes it (`close-flow.json`, `savedPartyMs`), the design system reads it
/// as `CLOSE_DONE_MS`, and its test holds it against game-open.css (the second ring's burst).
pub const SAVED_PARTY: Duration = Duration::from_millis(3950);

/// How long «Saved» stays for a close for `purpose` ([`Action::HoldSaved`]).
pub fn saved_hold(purpose: Purpose) -> Duration {
    match purpose {
        Purpose::Game => SAVED_VISIBLE,
        Purpose::Quit => SAVED_PARTY,
    }
}

/// How long quitting waits, its window already hidden, for a closed game's saves still going up
/// to Google Drive (#195): a push of a few quick saves takes seconds; past this the app exits
/// and the game stays pending for the next start.
pub const PUSH_GRACE: Duration = Duration::from_secs(60);

/// Whether quitting keeps waiting for the pushes to Drive: while one runs (`running`), for at
/// most [`PUSH_GRACE`] since the wait began (`waited`).
pub fn wait_for_pushes(running: bool, waited: Duration) -> bool {
    running && waited < PUSH_GRACE
}

/// What the close is for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "ClosingPurpose")]
pub enum Purpose {
    /// The game closes and the app stays: back to the library, or another game opens.
    Game,
    /// The window closes or the app quits: it exits once the game is closed.
    Quit,
}

/// What the interface shows while a game closes (`emu://closing`'s `phase`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "ClosingPhase")]
pub enum Phase {
    /// The game is writing its saves: «Saving, don't turn off the device».
    Saving,
    /// Everything was written: «Saved», shortly before the app exits.
    Saved,
    /// The saves are taking longer than [`crate::CLOSE_TIMEOUT`]: wait, or close anyway.
    Timeout,
    /// A save could not be written (`error`): close anyway, the latest progress is lost.
    Failed,
    /// The close is over (the game is gone; with [`Purpose::Quit`] the app exits now).
    Closed,
}

/// The exit write a closing game is doing (`emu://closing`'s `step`), in the order they run: the
/// in-game save first, then the state when one is written; a core that keeps the save in files of
/// its own (Azahar) writes it as it unloads, so its `gameSave` comes last. The push to Drive is
/// not one: it runs after the close, in the background, and says so on `cloud://push`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "ClosingStep")]
pub enum ExitStep {
    /// The game's own save (the `.sav`).
    GameSave,
    /// The automatic save (`saves.autoexit`).
    AutoSave,
    /// The quick slot («Salva e chiudi»).
    QuickSlot,
}

/// One step of the close for the interface: the payload of `emu://closing`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "ClosingProgress")]
pub struct Progress {
    pub phase: Phase,
    pub purpose: Purpose,
    /// What failed, with [`Phase::Failed`].
    pub error: Option<ErrorCode>,
    /// The write in progress, with [`Phase::Saving`] and [`Phase::Timeout`]; absent until the
    /// first one starts.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub step: Option<ExitStep>,
}

/// What happened.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Input {
    /// The window's X, a quit, closing the game or opening another one. `game_open`: whether a
    /// game is open now (nothing to wait for otherwise).
    Request { purpose: Purpose, game_open: bool },
    /// The game's thread started this exit write.
    Writing(ExitStep),
    /// The game's thread ended with every exit write done.
    Written,
    /// The game's thread ended, and this write failed.
    Failed(ErrorCode),
    /// The thread is still writing after [`crate::CLOSE_TIMEOUT`].
    TimedOut,
    /// «Saved» has been on screen for its [`saved_hold`].
    SavedShown,
    /// The user chose «Wait».
    Wait,
    /// The user chose «Close anyway».
    CloseAnyway,
}

/// What to do.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Action {
    /// The request needs nothing from the flow: let the window close or the app exit, or return.
    Proceed,
    /// Tell the interface (`emu://closing`).
    Show(Progress),
    /// Take the open game, ask its thread to stop and wait for it on a worker.
    StartClose,
    /// Wait up to [`crate::CLOSE_TIMEOUT`] again before the next [`Input::TimedOut`].
    WaitAgain,
    /// Feed [`Input::SavedShown`] after [`saved_hold`] of this purpose.
    HoldSaved(Purpose),
    /// Let the session's thread go: it writes nothing more, its core is refused until restart.
    Abandon,
    /// The close is over: [`Purpose::Quit`] exits the app, [`Purpose::Game`] lets the commands
    /// waiting for it return.
    Finish(Purpose),
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum State {
    Idle,
    Saving(Purpose),
    Saved(Purpose),
    Stuck(Purpose),
    Failed(Purpose, ErrorCode),
    /// The app is exiting: every further request lets it.
    Exiting,
}

/// The close flow (module docs). Starts idle.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CloseFlow {
    state: State,
    /// The last exit write said to have started, while the game still writes.
    step: Option<ExitStep>,
}

impl Default for CloseFlow {
    fn default() -> Self {
        Self::new()
    }
}

fn show(phase: Phase, purpose: Purpose, error: Option<ErrorCode>) -> Action {
    Action::Show(Progress {
        phase,
        purpose,
        error,
        step: None,
    })
}

impl CloseFlow {
    pub fn new() -> Self {
        Self {
            state: State::Idle,
            step: None,
        }
    }

    /// Whether a close is running (requested, not finished): commands that need the game closed
    /// wait while it is.
    pub fn busy(&self) -> bool {
        match self.state {
            State::Saving(_) | State::Saved(_) | State::Stuck(_) | State::Failed(..) => true,
            State::Idle | State::Exiting => false,
        }
    }

    /// Whether the app is exiting: a game must not open any more.
    pub fn exiting(&self) -> bool {
        self.state == State::Exiting
    }

    /// One step: the new state is kept, the actions are returned in the order to carry them out.
    pub fn step(&mut self, input: Input) -> Vec<Action> {
        if let Input::Writing(step) = &input {
            self.step = Some(*step);
        }
        let state = std::mem::replace(&mut self.state, State::Idle);
        let (next, mut actions) = transition(state, input);
        match next {
            // Everything shown while the game still writes names the write in progress.
            State::Saving(_) | State::Stuck(_) => {
                for action in &mut actions {
                    if let Action::Show(progress) = action {
                        progress.step = self.step;
                    }
                }
            }
            State::Idle | State::Saved(_) | State::Failed(..) | State::Exiting => self.step = None,
        }
        self.state = next;
        actions
    }
}

/// The state after a close ends.
fn ended(purpose: Purpose) -> State {
    match purpose {
        Purpose::Game => State::Idle,
        Purpose::Quit => State::Exiting,
    }
}

fn finish(purpose: Purpose) -> Vec<Action> {
    vec![show(Phase::Closed, purpose, None), Action::Finish(purpose)]
}

fn transition(state: State, input: Input) -> (State, Vec<Action>) {
    match (state, input) {
        // A request with nothing to close, or while the app exits: let it through.
        (
            State::Idle,
            Input::Request {
                game_open: false, ..
            },
        ) => (State::Idle, vec![Action::Proceed]),
        (State::Exiting, Input::Request { .. }) => (State::Exiting, vec![Action::Proceed]),
        (
            State::Idle,
            Input::Request {
                purpose,
                game_open: true,
            },
        ) => (
            State::Saving(purpose),
            vec![show(Phase::Saving, purpose, None), Action::StartClose],
        ),

        // A quit while a game closes to the library: the same close, then the app exits.
        (
            State::Saving(Purpose::Game),
            Input::Request {
                purpose: Purpose::Quit,
                ..
            },
        ) => (
            State::Saving(Purpose::Quit),
            vec![show(Phase::Saving, Purpose::Quit, None)],
        ),
        (
            State::Saved(Purpose::Game),
            Input::Request {
                purpose: Purpose::Quit,
                ..
            },
        ) => (
            State::Saved(Purpose::Quit),
            vec![show(Phase::Saved, Purpose::Quit, None)],
        ),
        (
            State::Stuck(Purpose::Game),
            Input::Request {
                purpose: Purpose::Quit,
                ..
            },
        ) => (
            State::Stuck(Purpose::Quit),
            vec![show(Phase::Timeout, Purpose::Quit, None)],
        ),
        (
            State::Failed(Purpose::Game, error),
            Input::Request {
                purpose: Purpose::Quit,
                ..
            },
        ) => (
            State::Failed(Purpose::Quit, error.clone()),
            vec![show(Phase::Failed, Purpose::Quit, Some(error))],
        ),

        // An exit write started: the same phase again, naming it.
        (State::Saving(purpose), Input::Writing(_)) => (
            State::Saving(purpose),
            vec![show(Phase::Saving, purpose, None)],
        ),
        (State::Stuck(purpose), Input::Writing(_)) => (
            State::Stuck(purpose),
            vec![show(Phase::Timeout, purpose, None)],
        ),

        // The thread ended (late, from Stuck, too).
        (State::Saving(purpose) | State::Stuck(purpose), Input::Written) => (
            State::Saved(purpose),
            vec![
                show(Phase::Saved, purpose, None),
                Action::HoldSaved(purpose),
            ],
        ),
        (State::Saving(purpose) | State::Stuck(purpose), Input::Failed(error)) => (
            State::Failed(purpose, error.clone()),
            vec![show(Phase::Failed, purpose, Some(error))],
        ),
        (State::Saving(purpose), Input::TimedOut) => (
            State::Stuck(purpose),
            vec![show(Phase::Timeout, purpose, None)],
        ),
        (State::Saved(purpose), Input::SavedShown) => (ended(purpose), finish(purpose)),

        // The user's choice.
        (State::Stuck(purpose), Input::Wait) => (
            State::Saving(purpose),
            vec![show(Phase::Saving, purpose, None), Action::WaitAgain],
        ),
        (State::Stuck(purpose), Input::CloseAnyway) => {
            let mut actions = vec![Action::Abandon];
            actions.extend(finish(purpose));
            (ended(purpose), actions)
        }
        (State::Failed(purpose, _), Input::CloseAnyway) => (ended(purpose), finish(purpose)),

        // Anything else changes nothing: a second request while saving (the X pressed twice),
        // a choice with no question asked, a late timer.
        (state, _) => (state, Vec::new()),
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::{
        saved_hold, wait_for_pushes, Action, CloseFlow, ExitStep, Input, Phase, Progress, Purpose,
        PUSH_GRACE, SAVED_PARTY, SAVED_VISIBLE,
    };
    use crate::ErrorCode;

    fn shown(phase: Phase, purpose: Purpose) -> Action {
        Action::Show(Progress {
            phase,
            purpose,
            error: None,
            step: None,
        })
    }

    fn writing(phase: Phase, purpose: Purpose, step: ExitStep) -> Action {
        Action::Show(Progress {
            phase,
            purpose,
            error: None,
            step: Some(step),
        })
    }

    fn request(purpose: Purpose) -> Input {
        Input::Request {
            purpose,
            game_open: true,
        }
    }

    fn disk_full() -> ErrorCode {
        ErrorCode::SaveFileFailed {
            cause: crate::IoCause::Other,
        }
    }

    /// A flow already saving for `purpose`.
    fn saving(purpose: Purpose) -> CloseFlow {
        let mut flow = CloseFlow::new();
        flow.step(request(purpose));
        flow
    }

    #[test]
    fn with_no_game_open_the_app_closes_at_once() {
        let mut flow = CloseFlow::new();
        let actions = flow.step(Input::Request {
            purpose: Purpose::Quit,
            game_open: false,
        });
        assert_eq!(actions, vec![Action::Proceed]);
        assert!(!flow.busy());
    }

    #[test]
    fn a_quit_saves_shows_saved_then_exits() {
        let mut flow = CloseFlow::new();
        assert_eq!(
            flow.step(request(Purpose::Quit)),
            vec![shown(Phase::Saving, Purpose::Quit), Action::StartClose]
        );
        assert!(flow.busy());
        assert_eq!(
            flow.step(Input::Written),
            vec![
                shown(Phase::Saved, Purpose::Quit),
                Action::HoldSaved(Purpose::Quit)
            ]
        );
        assert_eq!(
            flow.step(Input::SavedShown),
            vec![
                shown(Phase::Closed, Purpose::Quit),
                Action::Finish(Purpose::Quit)
            ]
        );
        assert!(flow.exiting());
        // The exit that follows (app.exit → ExitRequested, then Exit) goes through.
        assert_eq!(flow.step(request(Purpose::Quit)), vec![Action::Proceed]);
    }

    #[test]
    fn a_second_request_while_saving_starts_nothing() {
        let mut flow = saving(Purpose::Quit);
        assert_eq!(flow.step(request(Purpose::Quit)), Vec::new());
        assert_eq!(flow.step(request(Purpose::Game)), Vec::new());
        assert!(flow.busy());
        // Still the one close: its end goes on as before.
        assert_eq!(
            flow.step(Input::Written),
            vec![
                shown(Phase::Saved, Purpose::Quit),
                Action::HoldSaved(Purpose::Quit)
            ]
        );
        assert_eq!(flow.step(request(Purpose::Quit)), Vec::new());
    }

    #[test]
    fn a_timeout_asks_and_wait_goes_back_to_saving() {
        let mut flow = saving(Purpose::Quit);
        assert_eq!(
            flow.step(Input::TimedOut),
            vec![shown(Phase::Timeout, Purpose::Quit)]
        );
        // A second timeout while the question is up changes nothing.
        assert_eq!(flow.step(Input::TimedOut), Vec::new());
        assert_eq!(
            flow.step(Input::Wait),
            vec![shown(Phase::Saving, Purpose::Quit), Action::WaitAgain]
        );
        assert_eq!(
            flow.step(Input::Written),
            vec![
                shown(Phase::Saved, Purpose::Quit),
                Action::HoldSaved(Purpose::Quit)
            ]
        );
    }

    #[test]
    fn close_anyway_after_a_timeout_lets_the_game_go_and_exits() {
        let mut flow = saving(Purpose::Quit);
        flow.step(Input::TimedOut);
        assert_eq!(
            flow.step(Input::CloseAnyway),
            vec![
                Action::Abandon,
                shown(Phase::Closed, Purpose::Quit),
                Action::Finish(Purpose::Quit)
            ]
        );
        assert!(flow.exiting());
    }

    #[test]
    fn writes_ending_while_the_question_is_up_still_show_saved() {
        let mut flow = saving(Purpose::Quit);
        flow.step(Input::TimedOut);
        assert_eq!(
            flow.step(Input::Written),
            vec![
                shown(Phase::Saved, Purpose::Quit),
                Action::HoldSaved(Purpose::Quit)
            ]
        );
        // The question is gone: a late «Close anyway» does not let anything go.
        assert_eq!(flow.step(Input::CloseAnyway), Vec::new());
    }

    #[test]
    fn a_failed_write_asks_and_only_close_anyway_ends_it() {
        let mut flow = saving(Purpose::Quit);
        assert_eq!(
            flow.step(Input::Failed(disk_full())),
            vec![Action::Show(Progress {
                phase: Phase::Failed,
                purpose: Purpose::Quit,
                error: Some(disk_full()),
                step: None,
            })]
        );
        // Nothing is left to wait for.
        assert_eq!(flow.step(Input::Wait), Vec::new());
        assert_eq!(flow.step(request(Purpose::Quit)), Vec::new());
        assert_eq!(
            flow.step(Input::CloseAnyway),
            vec![
                shown(Phase::Closed, Purpose::Quit),
                Action::Finish(Purpose::Quit)
            ]
        );
    }

    #[test]
    fn saved_holds_for_the_party_only_when_the_app_quits() {
        // The window goes after a quit's hold: the whole party plays first. A game closing to the
        // library keeps its scene up in the interface, so its hold stays short.
        let mut game = saving(Purpose::Game);
        assert_eq!(
            game.step(Input::Written),
            vec![
                shown(Phase::Saved, Purpose::Game),
                Action::HoldSaved(Purpose::Game)
            ]
        );
        assert_eq!(saved_hold(Purpose::Game), SAVED_VISIBLE);
        assert_eq!(saved_hold(Purpose::Quit), SAVED_PARTY);
        assert!(SAVED_PARTY > SAVED_VISIBLE);
    }

    #[test]
    fn closing_a_game_ends_idle_and_can_close_the_next_one() {
        let mut flow = saving(Purpose::Game);
        flow.step(Input::Written);
        assert_eq!(
            flow.step(Input::SavedShown),
            vec![
                shown(Phase::Closed, Purpose::Game),
                Action::Finish(Purpose::Game)
            ]
        );
        assert!(!flow.busy());
        assert!(!flow.exiting());
        assert_eq!(
            flow.step(request(Purpose::Game)),
            vec![shown(Phase::Saving, Purpose::Game), Action::StartClose]
        );
    }

    #[test]
    fn a_quit_while_a_game_closes_turns_it_into_a_quit() {
        let mut flow = saving(Purpose::Game);
        assert_eq!(
            flow.step(request(Purpose::Quit)),
            vec![shown(Phase::Saving, Purpose::Quit)]
        );
        flow.step(Input::Written);
        assert_eq!(
            flow.step(Input::SavedShown),
            vec![
                shown(Phase::Closed, Purpose::Quit),
                Action::Finish(Purpose::Quit)
            ]
        );
        assert!(flow.exiting());

        // The same from the question and from a failure, which keeps its error.
        let mut stuck = saving(Purpose::Game);
        stuck.step(Input::TimedOut);
        assert_eq!(
            stuck.step(request(Purpose::Quit)),
            vec![shown(Phase::Timeout, Purpose::Quit)]
        );
        let mut failed = saving(Purpose::Game);
        failed.step(Input::Failed(disk_full()));
        assert_eq!(
            failed.step(request(Purpose::Quit)),
            vec![Action::Show(Progress {
                phase: Phase::Failed,
                purpose: Purpose::Quit,
                error: Some(disk_full()),
                step: None,
            })]
        );
    }

    #[test]
    fn each_exit_write_is_named_as_it_starts() {
        let (game, quit) = (Purpose::Game, Purpose::Quit);
        let mut flow = saving(game);
        assert_eq!(
            flow.step(Input::Writing(ExitStep::GameSave)),
            vec![writing(Phase::Saving, game, ExitStep::GameSave)]
        );
        assert_eq!(
            flow.step(Input::Writing(ExitStep::AutoSave)),
            vec![writing(Phase::Saving, game, ExitStep::AutoSave)]
        );
        // The question, «Aspetta» and a quit arriving keep saying which write runs.
        assert_eq!(
            flow.step(Input::TimedOut),
            vec![writing(Phase::Timeout, game, ExitStep::AutoSave)]
        );
        assert_eq!(
            flow.step(request(quit)),
            vec![writing(Phase::Timeout, quit, ExitStep::AutoSave)]
        );
        assert_eq!(
            flow.step(Input::Wait),
            vec![
                writing(Phase::Saving, quit, ExitStep::AutoSave),
                Action::WaitAgain
            ]
        );
        flow.step(Input::TimedOut);
        assert_eq!(
            flow.step(Input::Writing(ExitStep::QuickSlot)),
            vec![writing(Phase::Timeout, quit, ExitStep::QuickSlot)]
        );
        // Everything written: no write is in progress, and a late one changes nothing.
        assert_eq!(
            flow.step(Input::Written),
            vec![shown(Phase::Saved, quit), Action::HoldSaved(quit)]
        );
        assert_eq!(flow.step(Input::Writing(ExitStep::GameSave)), Vec::new());
    }

    #[test]
    fn the_next_close_starts_with_no_write_named() {
        let mut flow = saving(Purpose::Game);
        flow.step(Input::Writing(ExitStep::GameSave));
        flow.step(Input::Written);
        flow.step(Input::SavedShown);
        assert_eq!(
            flow.step(request(Purpose::Game)),
            vec![shown(Phase::Saving, Purpose::Game), Action::StartClose]
        );
    }

    #[test]
    fn choices_and_timers_with_nothing_running_change_nothing() {
        let mut flow = CloseFlow::new();
        for input in [
            Input::Wait,
            Input::CloseAnyway,
            Input::TimedOut,
            Input::SavedShown,
            Input::Written,
            Input::Writing(ExitStep::GameSave),
        ] {
            assert_eq!(flow.step(input), Vec::new());
        }
        assert_eq!(flow, CloseFlow::new());
    }

    #[test]
    fn progress_is_sent_as_codes() {
        let progress = Progress {
            phase: Phase::Timeout,
            purpose: Purpose::Quit,
            error: None,
            step: None,
        };
        assert_eq!(
            serde_json::to_value(&progress).unwrap(),
            serde_json::json!({ "phase": "timeout", "purpose": "quit", "error": null })
        );
        let named = Progress {
            step: Some(ExitStep::AutoSave),
            ..progress
        };
        assert_eq!(
            serde_json::to_value(named).unwrap(),
            serde_json::json!({
                "phase": "timeout", "purpose": "quit", "error": null, "step": "autoSave"
            })
        );
    }

    #[test]
    fn quitting_waits_for_the_pushes_to_drive_for_a_while_only() {
        assert!(
            !wait_for_pushes(false, Duration::ZERO),
            "nothing running: exit"
        );
        assert!(wait_for_pushes(true, Duration::ZERO));
        assert!(wait_for_pushes(true, PUSH_GRACE - Duration::from_millis(1)));
        assert!(!wait_for_pushes(true, PUSH_GRACE), "past the grace: exit");
    }
}
