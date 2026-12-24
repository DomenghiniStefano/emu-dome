//! The system notifications of the saves going up (#195 step 2), carried out: the pushes' starts,
//! progress and ends go into `emudome_sync::notices::Notices` (the decision, pure and tested
//! there), and its actions to `emudome_platform::notify` (Android's foreground service and
//! failures, Windows' toasts).
//!
//! - What it hears: the service's notices (`cloud.rs`'s `notify`: `cloud://push` for a push after
//!   exit or its «Riprova», `cloud://progress` while saves go up), the background pushes of the
//!   open game (`cloud::push_running`), and whether EmuDome is in front (`background_pause`'s
//!   `focus_changed`: the desktop page's focus, Android's suspend / resume; the window hidden
//!   while a quit waits for the pushes, `closing.rs`).
//! - Holding the process (Android, #319): the ongoing notification is the foreground service's, and
//!   Android lets one start only while the app is in front or just leaving it. So a push is
//!   announced before its first byte: a push after exit when it starts (the app is in front, the
//!   game was just closed), the open game's background push at `Suspended` itself, before the
//!   flush is waited for (`cloud::push_running`), and a quit that waits for the pushes asks
//!   again ([`PushNotices::hold_for_pushes`]). A refusal is logged by the platform and the push
//!   goes on without the service; if the process is ended meanwhile the game is still on the
//!   pending list (`sync/state.json`) and is pushed at the next start.
//! - The words: the interface's, handed in at start (`cloud_notice_texts`, `CloudNoticeTexts`),
//!   so the backend sends no sentence of its own; a failure with no texts yet is only logged.
//! - What the user presses ([`listen`]): «Riprova» pushes that game again, as the bar's
//!   (`cloud_game_push`); either brings EmuDome in front (the desktop: the window shown and
//!   focused; Android opens the app itself). A notice's press is kept until the interface takes
//!   it (`notifications_take_pressed`): a tap that started the app came before the page listened.

use std::collections::HashMap;

use emudome_core::{ErrorCode, GameKey};
use emudome_platform::notify::{self, Activation, Failure};
use emudome_sync::notices::{Action, Notices, PushKind};
use emudome_sync::service::{Notice, Phase, PushState};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use ts_rs::TS;

/// The notifications' words, the interface's (`i18n`). TypeScript: `CloudNoticeTexts`.
#[derive(Clone, Debug, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudNoticeTexts")]
pub struct NoticeTexts {
    /// The ongoing notification's line; `{title}` is the game's.
    pub pushing: String,
    /// A failure's title; `{title}` is the game's.
    pub failed: String,
    /// A failure's text by its error's code (the codes whose text needs no value).
    pub errors: HashMap<String, String>,
    /// A failure's text for any other error.
    pub failed_other: String,
    /// A failure's button.
    pub retry: String,
}

/// A notice's system notification pressed (#390), until the interface takes it. TypeScript:
/// `NoticePressed`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/")]
pub struct NoticePressed {
    pub id: u64,
    /// Its button's action; `None`: the notification itself.
    pub action: Option<String>,
}

/// The notifications' state of the run (`app.manage`d).
pub struct PushNotices {
    inner: Mutex<Inner>,
}

struct Inner {
    notices: Notices,
    texts: Option<NoticeTexts>,
    in_front: bool,
    /// The last notice pressed, not taken yet.
    pressed: Option<NoticePressed>,
}

impl Default for PushNotices {
    fn default() -> Self {
        Self {
            inner: Mutex::new(Inner {
                notices: Notices::new(),
                texts: None,
                // The app starts in front.
                in_front: true,
                pressed: None,
            }),
        }
    }
}

/// `template` with `{title}` filled in.
fn fill(template: &str, title: &str) -> String {
    template.replace("{title}", title)
}

/// An error's code as the interface knows it (`ErrorCode`'s serialized `code`).
fn code_name(error: &ErrorCode) -> Option<String> {
    serde_json::to_value(error)
        .ok()?
        .get("code")?
        .as_str()
        .map(str::to_owned)
}

/// What the platform is asked to show, its words filled in: pure, so tested without a system.
#[derive(Debug, PartialEq, Eq)]
enum Shown {
    Ongoing {
        title: Option<String>,
        progress: Option<(u64, u64)>,
    },
    EndOngoing,
    Failed {
        game: String,
        title: String,
        text: String,
        retry: String,
    },
    ClearFailed(String),
}

fn shown(action: Action, texts: Option<&NoticeTexts>) -> Option<Shown> {
    Some(match action {
        Action::Ongoing {
            title, progress, ..
        } => Shown::Ongoing {
            title: texts.map(|t| fill(&t.pushing, &title)),
            progress,
        },
        Action::EndOngoing => Shown::EndOngoing,
        Action::Failed { id, title, error } => {
            let Some(t) = texts else {
                log::info!("notification of {id}'s failed push not shown: no texts yet");
                return None;
            };
            let text = code_name(&error)
                .and_then(|code| t.errors.get(&code).cloned())
                .unwrap_or_else(|| t.failed_other.clone());
            Shown::Failed {
                game: id.to_string(),
                title: fill(&t.failed, &title),
                text,
                retry: t.retry.clone(),
            }
        }
        Action::ClearFailed { id } => Shown::ClearFailed(id.to_string()),
    })
}

fn show(what: Shown) {
    match what {
        Shown::Ongoing { title, progress } => notify::ongoing(title.as_deref(), progress),
        Shown::EndOngoing => notify::end_ongoing(),
        Shown::Failed {
            game,
            title,
            text,
            retry,
        } => notify::failed(&Failure {
            game: &game,
            title: &title,
            text: &text,
            retry: &retry,
        }),
        Shown::ClearFailed(game) => notify::clear_failed(&game),
    }
}

impl PushNotices {
    /// The actions decided under the lock, shown outside it (a JNI or WinRT call never holds it).
    fn decide(&self, f: impl FnOnce(&mut Notices, bool) -> Vec<Action>) {
        let (actions, texts) = {
            let mut inner = self.inner.lock();
            let in_front = inner.in_front;
            (f(&mut inner.notices, in_front), inner.texts.clone())
        };
        for action in actions {
            if let Some(what) = shown(action, texts.as_ref()) {
                show(what);
            }
        }
    }

    /// A notice of the service, as it goes to the interface.
    pub fn notice(&self, notice: &Notice) {
        match notice {
            Notice::Push(p) => {
                let (id, title) = (&p.id, p.title.as_str());
                match &p.state {
                    PushState::Started => {
                        self.decide(|n, _| n.started(id, title, PushKind::AfterExit))
                    }
                    PushState::Done => {
                        self.decide(|n, front| n.ended(id, PushKind::AfterExit, Ok(()), front));
                    }
                    PushState::Failed { error } => self.decide(|n, front| {
                        n.ended(id, PushKind::AfterExit, Err(error.clone()), front)
                    }),
                }
            }
            Notice::Progress(p) if p.phase == Phase::Pushing => {
                if let Some(id) = &p.game {
                    self.decide(|n, _| n.progress(id, p.done, p.total));
                }
            }
            Notice::Progress(_)
            | Notice::Status
            | Notice::Conflict(_)
            | Notice::InUse(_)
            | Notice::OtherDevices(_) => {}
        }
    }

    /// The open game's push as the app goes to the background (Android) started.
    pub fn background_started(&self, id: &GameKey, title: &str) {
        self.decide(|n, _| n.started(id, title, PushKind::Background));
    }

    /// The open game's background push ended.
    pub fn background_ended(&self, id: &GameKey, outcome: Result<(), ErrorCode>) {
        self.decide(|n, front| n.ended(id, PushKind::Background, outcome, front));
    }

    /// The open game's background push, announced by [`PushNotices::background_started`], will
    /// not run (no flush, the settings leave it out, no service): the ongoing notification, and
    /// Android's foreground service with it, goes when no other push runs.
    pub fn background_cancelled(&self, id: &GameKey) {
        self.decide(|n, _| n.cancelled(id, PushKind::Background));
    }

    /// The platform is asked once more to hold the process for the pushes running (Android's
    /// foreground service: an earlier start may have been refused, or the process may have left
    /// the front since), as the app is about to quit while they run. Nothing when none runs.
    pub fn hold_for_pushes(&self) {
        self.decide(|n, _| n.reassert());
    }

    /// EmuDome came in front, or left it.
    pub fn set_in_front(&self, in_front: bool) {
        self.inner.lock().in_front = in_front;
    }

    /// The interface's words.
    pub fn set_texts(&self, texts: NoticeTexts) {
        self.inner.lock().texts = Some(texts);
    }

    /// A notice pressed, kept for the interface (a newer press replaces it).
    fn press(&self, pressed: NoticePressed) {
        self.inner.lock().pressed = Some(pressed);
    }

    /// The notice pressed last, once.
    fn take_pressed(&self) -> Option<NoticePressed> {
        self.inner.lock().pressed.take()
    }
}

/// The notice pressed and not taken yet, taken: by the interface at its event
/// (`notifications://pressed`) and once its list is loaded, so a press is acted on once.
#[tauri::command]
pub fn notifications_take_pressed(app: AppHandle) -> Option<NoticePressed> {
    of(&app).and_then(|notices| notices.take_pressed())
}

/// `push_notices`'s state, when the app has it.
pub fn of(app: &AppHandle) -> Option<tauri::State<'_, PushNotices>> {
    app.try_state::<PushNotices>()
}

/// The interface's words for the notifications, handed in at start.
#[tauri::command]
pub fn cloud_notice_texts(app: AppHandle, texts: NoticeTexts) {
    if let Some(notices) = of(&app) {
        notices.set_texts(texts);
    }
}

/// What the user presses on a notification, from now on: «Riprova» pushes that game again (as the
/// bar's), a notice's (#386 part 2) is kept for the interface and told to it
/// (`notifications://pressed`: it takes the press and carries out its action as the bell's row
/// does), and EmuDome comes in front.
pub fn listen(app: &AppHandle) {
    let app = app.clone();
    notify::listen(move |activation| {
        to_front(&app);
        let game = match activation {
            Activation::Retry(game) => game,
            Activation::Notice { id, action } => {
                if let Some(notices) = of(&app) {
                    notices.press(NoticePressed { id, action });
                }
                if let Err(e) = app.emit(crate::events::NOTIFICATIONS_PRESSED, ()) {
                    log::warn!(
                        "{} not delivered: {e}",
                        crate::events::NOTIFICATIONS_PRESSED
                    );
                }
                return;
            }
            Activation::Open => return,
        };
        let id = match GameKey::parse(&game) {
            Ok(id) => id,
            Err(e) => {
                log::warn!("notification's «Riprova» of an unknown game {game}: {e}");
                return;
            }
        };
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            // Its start and end reach the interface on `cloud://push`, as the bar's «Riprova».
            if let Err(e) = crate::cloud::cloud_game_push(app, id.clone()).await {
                log::info!("cloud: {id} not pushed again from the notification: {e:?}");
            }
        });
    });
}

/// The main window shown and focused (the desktop; Android brings the app itself).
fn to_front(app: &AppHandle) {
    let Some(window) = app.get_window("main") else {
        return;
    };
    if let Err(e) = emudome_platform::bring_to_front(&window) {
        log::warn!("notification: the window not brought to the front: {e}");
    }
}

#[cfg(test)]
mod tests {
    use emudome_core::{ErrorCode, GameKey};
    use emudome_sync::notices::Action;

    use super::{code_name, shown, NoticePressed, NoticeTexts, PushNotices, Shown};

    fn texts() -> NoticeTexts {
        NoticeTexts {
            pushing: "Sending the saves of {title}".into(),
            failed: "Saves of {title} not uploaded".into(),
            errors: [("cloudOffline".to_owned(), "No connection.".to_owned())].into(),
            failed_other: "Open EmuDome and press Retry.".into(),
            retry: "Retry".into(),
        }
    }

    fn key() -> GameKey {
        GameKey::parse("gba:1a2b").unwrap()
    }

    #[test]
    fn an_errors_code_is_its_serialized_name() {
        assert_eq!(
            code_name(&ErrorCode::CloudOffline).as_deref(),
            Some("cloudOffline")
        );
    }

    #[test]
    fn the_ongoing_line_names_the_game_or_leaves_it_to_the_channel() {
        let action = || Action::Ongoing {
            id: key(),
            title: "Alpha".into(),
            progress: Some((1, 2)),
        };
        assert_eq!(
            shown(action(), Some(&texts())),
            Some(Shown::Ongoing {
                title: Some("Sending the saves of Alpha".into()),
                progress: Some((1, 2)),
            })
        );
        assert_eq!(
            shown(action(), None),
            Some(Shown::Ongoing {
                title: None,
                progress: Some((1, 2)),
            })
        );
    }

    #[test]
    fn a_failure_says_its_errors_text_or_the_general_one() {
        let failed = |error| Action::Failed {
            id: key(),
            title: "Alpha".into(),
            error,
        };
        assert_eq!(
            shown(failed(ErrorCode::CloudOffline), Some(&texts())),
            Some(Shown::Failed {
                game: "gba:1a2b".into(),
                title: "Saves of Alpha not uploaded".into(),
                text: "No connection.".into(),
                retry: "Retry".into(),
            })
        );
        let Some(Shown::Failed { text, .. }) =
            shown(failed(ErrorCode::CloudTimedOut), Some(&texts()))
        else {
            panic!("a failure");
        };
        assert_eq!(text, "Open EmuDome and press Retry.");
        assert_eq!(shown(failed(ErrorCode::CloudOffline), None), None);
    }

    /// #390: a notice pressed before the interface listened (a tap that started the app) waits
    /// for it, and is taken once: the event and the load never act on one press twice.
    #[test]
    fn a_pressed_notice_waits_and_is_taken_once() {
        let notices = PushNotices::default();
        assert_eq!(notices.take_pressed(), None);
        notices.press(NoticePressed {
            id: 3,
            action: None,
        });
        let button = NoticePressed {
            id: 4,
            action: Some("choose".into()),
        };
        notices.press(button.clone());
        assert_eq!(notices.take_pressed(), Some(button));
        assert_eq!(notices.take_pressed(), None);
    }
}
