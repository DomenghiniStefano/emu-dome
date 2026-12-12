//! The system notifications of the saves going up (#195 step 2), decided here, pure: which one to
//! show, update or take away as the pushes start, move and end. The app feeds it
//! (`app/src-tauri/src/push_notices.rs`) and the platform shows them
//! (`emudome_platform::notify`):
//!
//! - while a push runs (after a game closed, its «Riprova», or Android going to the background
//!   with the game open), one ongoing notification names the newest one with its progress; on
//!   Android it is the foreground service's, which keeps the process alive meanwhile. It goes
//!   when no push runs any more; no «done» notification. A push is announced ([`Notices::started`])
//!   as early as the app can, before its first byte, because Android lets a foreground service
//!   start only while the app is in front (or just leaving it): one that then does not run is
//!   taken back ([`Notices::cancelled`]);
//! - a push after exit (or its «Riprova») that failed while EmuDome was not in front: a
//!   notification of its own, per game, taken away when a later push of that game went
//!   through. In front, nothing: the bar at the bottom of the shell says it.
//!
//! Android's notification permission is not decided here: the platform asks it at the first start
//! (`SyncNotifications.attach`).

use emudome_core::{ErrorCode, GameKey};

/// Which push it is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PushKind {
    /// After the game closed, or its «Riprova»: told on `cloud://push`.
    AfterExit,
    /// The open game's, as the app goes to the background (Android): no failure notification
    /// (the game is still open, its push after exit follows).
    Background,
}

/// What to show or take away.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Action {
    /// The ongoing notification shows `title`'s push (shown, or updated when already there):
    /// `progress` is (done, total) in bytes, `None` while the amount is not known yet.
    Ongoing {
        id: GameKey,
        title: String,
        progress: Option<(u64, u64)>,
    },
    /// No push runs any more: the ongoing notification (and Android's service) goes.
    EndOngoing,
    /// `title`'s push failed with `error` while EmuDome was not in front.
    Failed {
        id: GameKey,
        title: String,
        error: ErrorCode,
    },
    /// The failure notification of `id` is out of date: a later push went through.
    ClearFailed { id: GameKey },
}

/// How finely the progress is shown: an update only when it moved by a step (the system drops
/// updates that come too fast anyway).
const STEPS: u64 = 100;

#[derive(Clone, Debug)]
struct Running {
    id: GameKey,
    title: String,
    kind: PushKind,
    progress: Option<(u64, u64)>,
}

/// The notifications' state of a run.
#[derive(Debug, Default)]
pub struct Notices {
    /// The pushes running now, the newest last (the one the ongoing notification names).
    running: Vec<Running>,
    /// The games whose failure notification is shown.
    failed: Vec<GameKey>,
    /// What the ongoing notification shows now: its game and its progress step.
    shown: Option<(GameKey, Option<u64>)>,
}

/// The progress as a step of [`STEPS`] (none while the amount is not known).
fn step(progress: Option<(u64, u64)>) -> Option<u64> {
    progress
        .filter(|&(_, total)| total > 0)
        .map(|(done, total)| done.min(total).saturating_mul(STEPS) / total)
}

impl Notices {
    pub fn new() -> Self {
        Self::default()
    }

    /// A push of `id` started.
    pub fn started(&mut self, id: &GameKey, title: &str, kind: PushKind) -> Vec<Action> {
        self.running.push(Running {
            id: id.clone(),
            title: title.to_owned(),
            kind,
            progress: None,
        });
        self.ongoing(true).into_iter().collect()
    }

    /// `id`'s push moved: `done` of `total` bytes (0 of 0: nothing measured yet).
    pub fn progress(&mut self, id: &GameKey, done: u64, total: u64) -> Vec<Action> {
        let progress = (total > 0).then_some((done, total));
        let mut moved = false;
        for r in self.running.iter_mut().filter(|r| &r.id == id) {
            r.progress = progress;
            moved = true;
        }
        if !moved {
            return Vec::new();
        }
        self.ongoing(false).into_iter().collect()
    }

    /// A push of `id` of `kind` ended: `outcome` its result; `in_front`: EmuDome is in front now.
    /// An end with no start (a start before this state existed) only clears.
    pub fn ended(
        &mut self,
        id: &GameKey,
        kind: PushKind,
        outcome: Result<(), ErrorCode>,
        in_front: bool,
    ) -> Vec<Action> {
        let mut actions = Vec::new();
        let at = self
            .running
            .iter()
            .position(|r| &r.id == id && r.kind == kind);
        let ran = at.map(|at| self.running.remove(at));
        match outcome {
            Ok(()) => {
                if let Some(at) = self.failed.iter().position(|f| f == id) {
                    self.failed.remove(at);
                    actions.push(Action::ClearFailed { id: id.clone() });
                }
            }
            Err(error) => {
                if kind == PushKind::AfterExit && !in_front {
                    let title = ran.map_or_else(|| id.to_string(), |r| r.title);
                    if !self.failed.contains(id) {
                        self.failed.push(id.clone());
                    }
                    actions.push(Action::Failed {
                        id: id.clone(),
                        title,
                        error,
                    });
                }
            }
        }
        if self.running.is_empty() {
            if self.shown.take().is_some() {
                actions.push(Action::EndOngoing);
            }
        } else {
            actions.extend(self.ongoing(false));
        }
        actions
    }

    /// A push of `id` of `kind` that was announced by [`Notices::started`] will not run (its flush
    /// never came, the service could not be made, the settings leave it out): it goes without an
    /// outcome, so a failure notification of `id` stays as it is and no «gone» is told. The ongoing
    /// notification goes when no other push runs. Nothing when it is not running (it ended
    /// already).
    pub fn cancelled(&mut self, id: &GameKey, kind: PushKind) -> Vec<Action> {
        let Some(at) = self
            .running
            .iter()
            .position(|r| &r.id == id && r.kind == kind)
        else {
            return Vec::new();
        };
        self.running.remove(at);
        if self.running.is_empty() {
            return self
                .shown
                .take()
                .map(|_| Action::EndOngoing)
                .into_iter()
                .collect();
        }
        self.ongoing(false).into_iter().collect()
    }

    /// The ongoing notification asked for again, whether or not it changed: while a push runs, the
    /// platform is asked once more to hold the process (Android's service, when an earlier start
    /// was refused), e.g. as the app is about to leave the front. Nothing while no push runs.
    pub fn reassert(&mut self) -> Vec<Action> {
        self.ongoing(true).into_iter().collect()
    }

    /// Whether a push runs now (the ongoing notification is wanted).
    pub fn running(&self) -> bool {
        !self.running.is_empty()
    }

    /// The ongoing notification for the newest push, when it changed (`force`: always).
    fn ongoing(&mut self, force: bool) -> Option<Action> {
        let newest = self.running.last()?;
        let now = (newest.id.clone(), step(newest.progress));
        if !force && self.shown.as_ref() == Some(&now) {
            return None;
        }
        self.shown = Some(now);
        Some(Action::Ongoing {
            id: newest.id.clone(),
            title: newest.title.clone(),
            progress: newest.progress,
        })
    }
}

#[cfg(test)]
mod tests {
    use emudome_core::{ErrorCode, GameKey};

    use super::{Action, Notices, PushKind};

    fn key(hex: &str) -> GameKey {
        GameKey::parse(&format!("gba:{hex}")).unwrap()
    }

    fn ongoing(id: &GameKey, title: &str, progress: Option<(u64, u64)>) -> Action {
        Action::Ongoing {
            id: id.clone(),
            title: title.into(),
            progress,
        }
    }

    #[test]
    fn a_push_shows_its_progress_then_goes_without_a_done_notification() {
        let mut n = Notices::new();
        let a = key("aa");
        let started = n.started(&a, "Alpha", PushKind::AfterExit);
        assert_eq!(started, vec![ongoing(&a, "Alpha", None)]);
        assert_eq!(
            n.progress(&a, 10, 100),
            vec![ongoing(&a, "Alpha", Some((10, 100)))]
        );
        assert!(n.running());
        assert_eq!(
            n.ended(&a, PushKind::AfterExit, Ok(()), false),
            vec![Action::EndOngoing]
        );
        assert!(!n.running());
    }

    #[test]
    fn progress_updates_only_when_it_moved_by_a_step() {
        let mut n = Notices::new();
        let a = key("aa");
        n.started(&a, "Alpha", PushKind::AfterExit);
        // The total told (before the first file, #197): the unknown amount becomes a bar at 0 %.
        assert_eq!(
            n.progress(&a, 0, 1000),
            vec![ongoing(&a, "Alpha", Some((0, 1000)))]
        );
        assert_eq!(n.progress(&a, 1, 1000).len(), 0, "0 % is the same step");
        assert_eq!(n.progress(&a, 9, 1000).len(), 0);
        assert_eq!(n.progress(&a, 10, 1000).len(), 1, "1 %");
        assert_eq!(n.progress(&a, 15, 1000).len(), 0);
        assert_eq!(n.progress(&a, 1000, 1000).len(), 1);
        assert_eq!(n.progress(&key("bb"), 5, 10).len(), 0, "not running");
    }

    #[test]
    fn the_newest_push_is_shown_and_the_older_comes_back_when_it_ends() {
        let mut n = Notices::new();
        let (a, b) = (key("aa"), key("bb"));
        n.started(&a, "Alpha", PushKind::AfterExit);
        n.progress(&a, 50, 100);
        assert_eq!(
            n.started(&b, "Beta", PushKind::AfterExit),
            vec![ongoing(&b, "Beta", None)]
        );
        assert_eq!(n.progress(&a, 60, 100), vec![], "not the one shown");
        assert_eq!(
            n.ended(&b, PushKind::AfterExit, Ok(()), true),
            vec![ongoing(&a, "Alpha", Some((60, 100)))]
        );
        assert_eq!(
            n.ended(&a, PushKind::AfterExit, Ok(()), true),
            vec![Action::EndOngoing]
        );
    }

    #[test]
    fn a_failure_is_notified_only_out_of_the_foreground() {
        let error = ErrorCode::CloudOffline;
        let mut n = Notices::new();
        let a = key("aa");
        n.started(&a, "Alpha", PushKind::AfterExit);
        assert_eq!(
            n.ended(&a, PushKind::AfterExit, Err(error.clone()), true),
            vec![Action::EndOngoing],
            "in front: the bar says it"
        );
        n.started(&a, "Alpha", PushKind::AfterExit);
        assert_eq!(
            n.ended(&a, PushKind::AfterExit, Err(error.clone()), false),
            vec![
                Action::Failed {
                    id: a.clone(),
                    title: "Alpha".into(),
                    error,
                },
                Action::EndOngoing
            ]
        );
    }

    #[test]
    fn a_background_push_that_failed_is_never_notified() {
        let mut n = Notices::new();
        let a = key("aa");
        n.started(&a, "Alpha", PushKind::Background);
        assert_eq!(
            n.ended(
                &a,
                PushKind::Background,
                Err(ErrorCode::CloudTimedOut),
                false
            ),
            vec![Action::EndOngoing]
        );
    }

    #[test]
    fn a_later_push_that_went_through_takes_the_failure_away_once() {
        let mut n = Notices::new();
        let (a, b) = (key("aa"), key("bb"));
        n.started(&a, "Alpha", PushKind::AfterExit);
        n.ended(&a, PushKind::AfterExit, Err(ErrorCode::CloudOffline), false);
        // Another game's push changes nothing of it.
        n.started(&b, "Beta", PushKind::AfterExit);
        assert_eq!(
            n.ended(&b, PushKind::AfterExit, Ok(()), false),
            vec![Action::EndOngoing]
        );
        // Its «Riprova», in front this time.
        n.started(&a, "Alpha", PushKind::AfterExit);
        assert_eq!(
            n.ended(&a, PushKind::AfterExit, Ok(()), true),
            vec![Action::ClearFailed { id: a.clone() }, Action::EndOngoing]
        );
        n.started(&a, "Alpha", PushKind::AfterExit);
        assert_eq!(
            n.ended(&a, PushKind::AfterExit, Ok(()), true),
            vec![Action::EndOngoing],
            "already taken away"
        );
    }

    #[test]
    fn the_open_games_background_push_also_takes_its_failure_away() {
        let mut n = Notices::new();
        let a = key("aa");
        n.started(&a, "Alpha", PushKind::AfterExit);
        n.ended(&a, PushKind::AfterExit, Err(ErrorCode::CloudOffline), false);
        n.started(&a, "Alpha", PushKind::Background);
        assert_eq!(
            n.ended(&a, PushKind::Background, Ok(()), false),
            vec![Action::ClearFailed { id: a.clone() }, Action::EndOngoing]
        );
    }

    #[test]
    fn a_push_that_will_not_run_goes_without_an_outcome() {
        let mut n = Notices::new();
        let (a, b) = (key("aa"), key("bb"));
        // A failure notification of `a` stays: the push that did not run says nothing of it.
        n.started(&a, "Alpha", PushKind::AfterExit);
        n.ended(&a, PushKind::AfterExit, Err(ErrorCode::CloudOffline), false);
        n.started(&a, "Alpha", PushKind::Background);
        assert_eq!(
            n.cancelled(&a, PushKind::Background),
            vec![Action::EndOngoing],
            "no ClearFailed"
        );
        assert!(!n.running());
        // Once, and only a push that is running.
        assert_eq!(n.cancelled(&a, PushKind::Background), vec![]);
        // Another push still runs: its notification comes back.
        n.started(&a, "Alpha", PushKind::AfterExit);
        n.started(&b, "Beta", PushKind::Background);
        assert_eq!(
            n.cancelled(&b, PushKind::Background),
            vec![ongoing(&a, "Alpha", None)]
        );
        // The same game's push of the other kind is not the one cancelled.
        assert_eq!(n.cancelled(&a, PushKind::Background), vec![]);
        assert!(n.running());
    }

    #[test]
    fn the_ongoing_notification_can_be_asked_for_again_while_a_push_runs() {
        let mut n = Notices::new();
        let a = key("aa");
        assert_eq!(n.reassert(), vec![], "nothing runs");
        n.started(&a, "Alpha", PushKind::AfterExit);
        n.progress(&a, 10, 100);
        let again = vec![ongoing(&a, "Alpha", Some((10, 100)))];
        assert_eq!(n.reassert(), again);
        assert_eq!(n.reassert(), again, "every time, changed or not");
        n.ended(&a, PushKind::AfterExit, Ok(()), true);
        assert_eq!(n.reassert(), vec![]);
    }

    #[test]
    fn an_end_with_no_start_only_clears() {
        let mut n = Notices::new();
        let a = key("aa");
        assert_eq!(n.ended(&a, PushKind::AfterExit, Ok(()), true), vec![]);
        assert_eq!(
            n.ended(&a, PushKind::AfterExit, Err(ErrorCode::CloudOffline), false),
            vec![Action::Failed {
                id: a.clone(),
                title: a.to_string(),
                error: ErrorCode::CloudOffline
            }]
        );
    }
}
