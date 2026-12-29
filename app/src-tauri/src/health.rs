//! What is not working right now, for the interface (Trello #79): failures that used to reach
//! only the log (the native video falling back, no audio output, a surface that cannot be drawn
//! on, SDL not starting, a thread that stopped) are kept here as [`ErrorCode`]s, one per
//! [`Part`], and sent whole as `emu://health` each time the list changes; `diagnostics` answers the
//! same list (for what happened before the page listened). A part that recovers clears its code
//! and the list is sent again.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, OnceLock};

use emudome_core::notifications::{Matter, ProblemPart};
use emudome_core::ErrorCode;
use parking_lot::Mutex;
use tauri::{AppHandle, Emitter, Manager};

/// The pieces of EmuDome that report here, each with at most one code at a time.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Part {
    /// The graphics API of `video.api` has no GPU here (wgpu chose another), set at startup and
    /// again when a game's start opens the GPU on another API (`game::graphics_api_for_next_game`).
    GraphicsApi,
    /// The native renderer could not start (the webview canvas is used).
    NativeVideo,
    /// The surface the renderer draws on.
    Surface,
    /// A game whose core draws on the GPU (3DS) and the Vulkan device it renders on.
    HwRender,
    /// The audio output.
    Audio,
    /// The controllers (SDL3 on the desktop, Android's input events on Android).
    Controllers,
    /// The one-time copy of the data to the new app identifier's folders (`data_move.rs`).
    DataFolder,
    /// A core that wrote into its own user folder instead of the game's (Azahar, Trello #97):
    /// set once seen, kept until EmuDome restarts.
    CoreUserFolder,
    /// Where this device keeps its saves (`saves_folder.rs`): the location file unreadable, or the
    /// folder chosen not there; cleared once the saves move.
    SavesFolder,
}

impl Part {
    /// What the notification centre calls this part (#386).
    pub fn problem(self) -> ProblemPart {
        match self {
            Part::GraphicsApi | Part::NativeVideo | Part::Surface | Part::HwRender => {
                ProblemPart::Video
            }
            Part::Audio => ProblemPart::Audio,
            Part::Controllers => ProblemPart::Controllers,
            Part::DataFolder | Part::CoreUserFolder | Part::SavesFolder => ProblemPart::Data,
        }
    }

    /// The name `threadStopped` carries for a thread of this part.
    pub fn thread(self) -> &'static str {
        match self {
            Part::GraphicsApi | Part::NativeVideo | Part::Surface | Part::HwRender => "video",
            Part::Audio => "audio",
            Part::Controllers => "controllers",
            // Run at start on the main thread, or by the close flow's worker: never in a
            // guarded thread.
            Part::DataFolder | Part::CoreUserFolder | Part::SavesFolder => "data",
        }
    }
}

/// How long after the app is there the start is taken as having tried every part (the video, the
/// audio device, the controllers' thread): a part not failing by then counts as recovered.
/// shortcut: a fixed wait, not a signal from each part; a part that fails only later (a 3DS game's
/// GPU) counts as recovered at each start, so each run's failure is a new notice; upgrade if parts
/// ever report «working» explicitly.
const START_SETTLE: std::time::Duration = std::time::Duration::from_secs(10);

/// Sends the whole list to the interface, with the parts it is about.
type Sink = Box<dyn Fn(Vec<ErrorCode>, BTreeSet<Part>) + Send + Sync>;

#[derive(Default)]
pub struct Health {
    issues: Mutex<BTreeMap<Part, ErrorCode>>,
    /// Set once the app exists; codes reported before are sent when it is. A closure, not the
    /// `AppHandle`: the unit tests then never reach Tauri's runtime (whose Windows imports a
    /// test binary cannot load).
    sink: OnceLock<Sink>,
}

pub type SharedHealth = Arc<Health>;

impl Health {
    /// Sets (`Some`) or clears (`None`) the code of `part`; the interface hears of a change.
    pub fn set(&self, part: Part, code: Option<ErrorCode>) {
        let changed = {
            let mut issues = self.issues.lock();
            let before = issues.get(&part).cloned();
            match &code {
                Some(c) => {
                    log::warn!("health: {part:?}: {c:?}");
                    issues.insert(part, c.clone());
                }
                None => {
                    issues.remove(&part);
                }
            }
            before != code
        };
        if changed {
            self.emit();
        }
    }

    /// Every code now, in the order of [`Part`].
    pub fn list(&self) -> Vec<ErrorCode> {
        self.issues.lock().values().cloned().collect()
    }

    /// The app is there: what was reported before is sent. Each part that stops working becomes
    /// a notification (#386), settled once it works again; one an earlier run reported and that
    /// never recovered is not recorded again (`report_problem`). Once the start has had time to
    /// try every part ([`START_SETTLE`]), the problems an earlier run left are settled unless their
    /// part is still not working.
    pub fn attach(&self, app: AppHandle) {
        let told: Mutex<BTreeSet<ProblemPart>> = Mutex::new(BTreeSet::new());
        let settle_app = app.clone();
        let sink: Sink = Box::new(move |list, parts| {
            if let Err(e) = app.emit(crate::events::HEALTH, list) {
                log::warn!("emu://health not sent: {e}");
            }
            let now: BTreeSet<ProblemPart> = parts.into_iter().map(Part::problem).collect();
            let mut told = told.lock();
            for part in now.difference(&told) {
                crate::notifications::report_problem(&app, *part);
            }
            for part in told.difference(&now) {
                crate::notifications::resolve(&app, Matter::Problem(*part));
            }
            *told = now;
        });
        if self.sink.set(sink).is_ok() {
            self.emit();
        }
        let spawned = std::thread::Builder::new()
            .name("emudome-health-start".into())
            .spawn(move || {
                std::thread::sleep(START_SETTLE);
                let Some(health) = settle_app
                    .try_state::<SharedHealth>()
                    .map(|s| s.inner().clone())
                else {
                    return;
                };
                // Read in the notifications' job, after every record already queued.
                crate::notifications::settle_with(&settle_app, move || {
                    let failing: BTreeSet<ProblemPart> = health
                        .issues
                        .lock()
                        .keys()
                        .copied()
                        .map(Part::problem)
                        .collect();
                    move |m: &Matter| match m {
                        Matter::Problem(part) => failing.contains(part),
                        Matter::SavesNotUploaded(_) | Matter::SavesConflict(_) => true,
                    }
                });
            });
        if let Err(e) = spawned {
            log::warn!("an earlier run's problems not settled: {e}");
        }
    }

    fn emit(&self) {
        if let Some(sink) = self.sink.get() {
            let (list, parts) = {
                let issues = self.issues.lock();
                (
                    issues.values().cloned().collect(),
                    issues.keys().copied().collect(),
                )
            };
            sink(list, parts);
        }
    }

    /// Runs a thread's body; a panic (in a build that unwinds: the release build aborts) is
    /// reported as `threadStopped` for `part` instead of leaving a frozen picture or silence.
    pub fn guard(&self, part: Part, body: impl FnOnce()) {
        if std::panic::catch_unwind(std::panic::AssertUnwindSafe(body)).is_err() {
            log::error!("the {} thread panicked", part.thread());
            self.set(
                part,
                Some(ErrorCode::ThreadStopped {
                    thread: part.thread().into(),
                }),
            );
        }
    }
}

/// What is not working right now (`emu://health` sends the same list when it changes).
#[tauri::command]
pub fn diagnostics(health: tauri::State<'_, SharedHealth>) -> Vec<ErrorCode> {
    health.list()
}

#[cfg(test)]
mod tests {
    use super::{Health, Part};
    use emudome_core::ErrorCode;

    #[test]
    fn one_code_per_part_set_and_cleared() {
        let health = Health::default();
        health.set(
            Part::Audio,
            Some(ErrorCode::ThreadStopped {
                thread: "audio".into(),
            }),
        );
        health.set(Part::NativeVideo, Some(ErrorCode::NativeVideoFallback));
        health.set(Part::Audio, Some(ErrorCode::AudioUnavailable));
        assert_eq!(
            health.list(),
            vec![ErrorCode::NativeVideoFallback, ErrorCode::AudioUnavailable]
        );
        health.set(Part::Audio, None);
        assert_eq!(health.list().len(), 1);
    }

    #[test]
    fn a_panicking_thread_is_reported() {
        let health = Health::default();
        health.guard(Part::Controllers, || panic!("SDL went away"));
        assert_eq!(
            health.list(),
            vec![ErrorCode::ThreadStopped {
                thread: "controllers".into()
            }]
        );
        health.guard(Part::Audio, || {});
        assert_eq!(health.list().len(), 1);
    }
}
