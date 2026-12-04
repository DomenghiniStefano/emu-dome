//! The system's notifications of the saves going up to Google Drive (#195 step 2): local ones,
//! made by the app (no server, no push service). What to show and when is decided by the app
//! (`emudome_sync::notices`); this module shows it, with the texts the app hands in (the
//! interface's, never written here), and tells the app what the user pressed ([`listen`]).
//!
//! - Android: the ongoing notification of a push is a foreground service's
//!   (`SyncService.kt`, type `dataSync`), so the system does not end the process while the
//!   saves go up with EmuDome in the background or the phone locked; low importance, silent, a
//!   progress bar. A failure has a notification of its own per game, with «Riprova» (opens the
//!   app and retries: [`Activation::Retry`]) and a tap that opens the app. Both from
//!   `SyncNotifications.kt`, the channels' names and descriptions from the library's string
//!   resources (`values/`, `values-it/`). Android 13+ needs the `POST_NOTIFICATIONS`
//!   permission: [`ask_permission`] asks it once ever (refused: the service still runs, its
//!   notification hidden by the system).
//! - Windows: a failure is a toast (WinRT `ToastNotificationManager`, through the `windows`
//!   crate the app already ships) under the app's AppUserModelID, the bundle identifier the
//!   installer puts on its shortcuts (`it.domehub.emudome`; a debug build borrows PowerShell's,
//!   as Tauri's own notification plugin does, since no shortcut carries the identifier there),
//!   with «Riprova» and a tap that open the app. No ongoing notification: quitting hides the
//!   window and waits for the pushes (`closing.rs`). A toast is only answered while the app runs.
//! - Linux: nothing yet (a desktop notification over D-Bus would be the way: not built).
//! - macOS: not built.
//!
//! Every failure to show or remove a notification is logged, never returned: a notification is
//! never what a push depends on.

use std::sync::{Arc, Mutex};

/// What the user pressed on a notification, for the app.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Activation {
    /// The notification itself: EmuDome comes to the front (the desktop; Android's system opens
    /// the app by itself).
    Open,
    /// «Riprova» of a failure: the push of this game (its key's text) again, EmuDome in front.
    Retry(String),
}

/// Whether this system shows the ongoing notification of a push.
pub const ONGOING: bool = imp::ONGOING;
/// Whether this system shows a failed push's notification.
pub const FAILURES: bool = imp::FAILURES;

/// A failed push's notification: `game` names it (its key's text: one per game), `title` and
/// `text` its two lines, `retry` its button.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Failure<'a> {
    pub game: &'a str,
    pub title: &'a str,
    pub text: &'a str,
    pub retry: &'a str,
}

type Listener = Arc<dyn Fn(Activation) + Send + Sync>;

/// Who hears what the user pressed, and what was pressed before anyone listened (Android: the
/// «Riprova» that started the app).
struct Listening {
    listener: Option<Listener>,
    waiting: Vec<Activation>,
}

static LISTENING: Mutex<Listening> = Mutex::new(Listening {
    listener: None,
    waiting: Vec::new(),
});

fn listening() -> std::sync::MutexGuard<'static, Listening> {
    // A listener that panicked leaves the state as it was: still usable.
    LISTENING.lock().unwrap_or_else(|e| e.into_inner())
}

/// `on_activation` hears what the user presses on a notification from now on, on any thread;
/// what was pressed before (the «Riprova» that started the app) reaches it at once.
pub fn listen(on_activation: impl Fn(Activation) + Send + Sync + 'static) {
    let listener: Listener = Arc::new(on_activation);
    let waiting = {
        let mut l = listening();
        l.listener = Some(listener.clone());
        std::mem::take(&mut l.waiting)
    };
    for activation in waiting {
        listener(activation);
    }
}

/// An activation from the system: to the listener, outside the lock, or kept for it.
#[cfg_attr(
    all(not(any(target_os = "android", target_os = "windows")), not(test)),
    expect(dead_code, reason = "no notification is shown on this system")
)]
pub(crate) fn activated(activation: Activation) {
    log::info!("notification pressed: {activation:?}");
    let listener = {
        let mut l = listening();
        match l.listener.clone() {
            Some(listener) => listener,
            None => {
                l.waiting.push(activation);
                return;
            }
        }
    };
    listener(activation);
}

/// Shows the ongoing notification of a push, or updates it: `title` its line (`None`: the
/// channel's name, before the interface handed its texts in), `progress` (done, total) in bytes
/// (`None`: not known yet, an indeterminate bar). Android starts its foreground service with the
/// first one.
pub fn ongoing(title: Option<&str>, progress: Option<(u64, u64)>) {
    imp::ongoing(title, progress);
}

/// No push runs any more: the ongoing notification goes (Android: its service stops).
pub fn end_ongoing() {
    imp::end_ongoing();
}

/// Shows a failed push's notification (replacing the game's earlier one).
pub fn failed(failure: &Failure) {
    imp::failed(failure);
}

/// Takes the failure notification of `game` (its key's text) away, if it is there.
pub fn clear_failed(game: &str) {
    imp::clear_failed(game);
}

/// Asks the system's permission to show notifications where one is needed (Android 13+), once
/// ever: asked before (whatever the answer), already given, or not needed, nothing happens.
pub fn ask_permission() {
    imp::ask_permission();
}

/// Windows' toasts, written and read here so they are tested on every system.
#[cfg_attr(
    all(not(target_os = "windows"), not(test)),
    expect(dead_code, reason = "only Windows shows toasts")
)]
mod toast {
    /// The text with `&`, `<`, `>`, `"` and `'` written as XML entities (a toast's XML).
    pub(crate) fn xml_escape(text: &str) -> String {
        let mut out = String::with_capacity(text.len());
        for c in text.chars() {
            match c {
                '&' => out.push_str("&amp;"),
                '<' => out.push_str("&lt;"),
                '>' => out.push_str("&gt;"),
                '"' => out.push_str("&quot;"),
                '\'' => out.push_str("&apos;"),
                c => out.push(c),
            }
        }
        out
    }

    /// A failure toast's XML: the title, the text, «Riprova» and the tap, each activation's
    /// arguments read back by [`parse_arguments`].
    pub(crate) fn toast_xml(failure: &super::Failure) -> String {
        let retry = xml_escape(&format!("{RETRY_PREFIX}{}", failure.game));
        format!(
            "<toast launch=\"{OPEN_ARGUMENT}\" activationType=\"foreground\">\
             <visual><binding template=\"ToastGeneric\">\
             <text>{}</text><text>{}</text>\
             </binding></visual>\
             <actions><action content=\"{}\" arguments=\"{retry}\" activationType=\"foreground\"/></actions>\
             </toast>",
            xml_escape(failure.title),
            xml_escape(failure.text),
            xml_escape(failure.retry),
        )
    }

    const OPEN_ARGUMENT: &str = "open";
    const RETRY_PREFIX: &str = "retry:";

    /// A toast activation's arguments as what the user pressed (`None`: not one of ours).
    pub(crate) fn parse_arguments(arguments: &str) -> Option<super::Activation> {
        if arguments == OPEN_ARGUMENT {
            return Some(super::Activation::Open);
        }
        arguments
            .strip_prefix(RETRY_PREFIX)
            .filter(|game| !game.is_empty())
            .map(|game| super::Activation::Retry(game.to_owned()))
    }

    /// A short tag for `game` (Windows takes at most 64 characters, older versions 16): 16 hex digits
    /// of its SHA-256.
    pub(crate) fn short_tag(game: &str) -> String {
        use sha2::{Digest, Sha256};
        Sha256::digest(game.as_bytes())
            .iter()
            .take(8)
            .map(|b| format!("{b:02x}"))
            .collect()
    }
}

#[cfg(target_os = "windows")]
mod imp {
    use std::sync::Mutex;

    use windows::core::{Interface, HSTRING};
    use windows::Data::Xml::Dom::XmlDocument;
    use windows::Foundation::TypedEventHandler;
    use windows::UI::Notifications::{
        ToastActivatedEventArgs, ToastNotification, ToastNotificationManager,
    };

    use super::toast::{parse_arguments, short_tag, toast_xml};
    use super::{activated, Failure};

    pub const ONGOING: bool = false;
    pub const FAILURES: bool = true;

    /// The installer's AppUserModelID (`tauri.conf.json`'s identifier, set on its shortcuts).
    const APP_ID: &str = "it.domehub.emudome";
    /// A debug build runs with no shortcut carrying [`APP_ID`]: Windows would show nothing.
    const DEBUG_APP_ID: &str =
        "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe";
    const GROUP: &str = "push-failed";

    fn app_id() -> &'static str {
        if cfg!(debug_assertions) {
            DEBUG_APP_ID
        } else {
            APP_ID
        }
    }

    /// The toasts shown, kept so their `Activated` handler lives while the app runs.
    static SHOWN: Mutex<Vec<(String, ToastNotification)>> = Mutex::new(Vec::new());

    pub fn ongoing(_title: Option<&str>, _progress: Option<(u64, u64)>) {}

    pub fn end_ongoing() {}

    pub fn ask_permission() {}

    pub fn failed(failure: &Failure) {
        if let Err(e) = show(failure) {
            log::warn!(
                "notification not shown (push failed of {}): {e}",
                failure.game
            );
        }
    }

    fn show(failure: &Failure) -> windows::core::Result<()> {
        let xml = XmlDocument::new()?;
        xml.LoadXml(&HSTRING::from(toast_xml(failure)))?;
        let toast = ToastNotification::CreateToastNotification(&xml)?;
        let tag = short_tag(failure.game);
        toast.SetTag(&HSTRING::from(tag.as_str()))?;
        toast.SetGroup(&HSTRING::from(GROUP))?;
        toast.Activated(&TypedEventHandler::<
            ToastNotification,
            windows::core::IInspectable,
        >::new(|_toast, args| {
            let arguments = args.ok()?.cast::<ToastActivatedEventArgs>()?.Arguments()?;
            match parse_arguments(&arguments.to_string_lossy()) {
                Some(activation) => activated(activation),
                None => log::warn!("notification pressed with unknown arguments"),
            }
            Ok(())
        }))?;
        let notifier =
            ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(app_id()))?;
        notifier.Show(&toast)?;
        let mut shown = SHOWN.lock().unwrap_or_else(|e| e.into_inner());
        shown.retain(|(t, _)| t != &tag);
        shown.push((tag, toast));
        log::info!("notification shown: push failed of {}", failure.game);
        Ok(())
    }

    pub fn clear_failed(game: &str) {
        let tag = short_tag(game);
        SHOWN
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .retain(|(t, _)| t != &tag);
        let removed = ToastNotificationManager::History().and_then(|history| {
            history.RemoveGroupedTagWithId(
                &HSTRING::from(tag.as_str()),
                &HSTRING::from(GROUP),
                &HSTRING::from(app_id()),
            )
        });
        if let Err(e) = removed {
            log::warn!("notification not removed (push failed of {game}): {e}");
        }
    }
}

#[cfg(target_os = "android")]
mod imp {
    pub use crate::android::notify::{ask_permission, clear_failed, end_ongoing, failed, ongoing};

    pub const ONGOING: bool = true;
    pub const FAILURES: bool = true;
}

#[cfg(not(any(target_os = "android", target_os = "windows")))]
mod imp {
    use super::Failure;

    pub const ONGOING: bool = false;
    pub const FAILURES: bool = false;

    pub fn ongoing(_title: Option<&str>, _progress: Option<(u64, u64)>) {}

    pub fn end_ongoing() {}

    pub fn failed(_failure: &Failure) {}

    pub fn clear_failed(_game: &str) {}

    pub fn ask_permission() {}
}

#[cfg(test)]
mod tests {
    use super::toast::{parse_arguments, short_tag, toast_xml, xml_escape};
    use super::{activated, listen, Activation, Failure};

    #[test]
    fn a_toasts_texts_are_escaped_and_its_buttons_read_back() {
        let failure = Failure {
            game: "gba:ab12",
            title: "Saves of <Tom & Jerry> not uploaded",
            text: "Press \"Retry\"",
            retry: "Retry",
        };
        let xml = toast_xml(&failure);
        assert!(xml.contains("Saves of &lt;Tom &amp; Jerry&gt; not uploaded"));
        assert!(xml.contains("Press &quot;Retry&quot;"));
        assert!(xml.contains("arguments=\"retry:gba:ab12\""));
        assert!(xml.contains("launch=\"open\""));
        assert_eq!(xml_escape("it's"), "it&apos;s");
        assert_eq!(parse_arguments("open"), Some(Activation::Open));
        assert_eq!(
            parse_arguments("retry:gba:ab12"),
            Some(Activation::Retry("gba:ab12".into()))
        );
        assert_eq!(parse_arguments("retry:"), None);
        assert_eq!(parse_arguments("other"), None);
    }

    #[test]
    fn a_games_tag_is_short_and_its_own() {
        let a = short_tag("gba:ab12");
        assert_eq!(a.len(), 16);
        assert_eq!(a, short_tag("gba:ab12"));
        assert_ne!(a, short_tag("gba:ab13"));
    }

    #[test]
    fn what_was_pressed_before_anyone_listened_reaches_the_listener() {
        activated(Activation::Retry("gba:ab12".into()));
        let heard = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
        let into = heard.clone();
        listen(move |a| into.lock().unwrap().push(a));
        activated(Activation::Open);
        assert_eq!(
            *heard.lock().unwrap(),
            vec![Activation::Retry("gba:ab12".into()), Activation::Open]
        );
    }
}
