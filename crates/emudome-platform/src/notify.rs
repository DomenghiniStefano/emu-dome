//! The system's notifications of the saves going up to Google Drive (#195 step 2), and of the
//! notification centre's notices while EmuDome is not in front (#386 part 2, [`notice`]): local
//! ones, made by the app (no server, no push service). What to show and when is decided by the app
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
//!   permission: `SyncNotifications.attach` asks it once ever, at the first start (refused: the
//!   service still runs, its notification hidden by the system). A notice of the notification
//!   centre (#390) is a notification on a channel of its own: its title and text, its game's name,
//!   the game's cover (else its latest screenshot) as a large picture, amber, its action's button;
//!   the tap or the button opens the app ([`Activation::Notice`], from the launch intent or the
//!   next one); it goes once the notice is read, removed or settled ([`keep_notices`]).
//! - Windows: a failure is a toast (WinRT `ToastNotificationManager`, through the `windows`
//!   crate the app already ships) under the app's AppUserModelID, the bundle identifier the
//!   installer puts on its shortcuts (`it.domehub.emudome`; a debug build borrows PowerShell's,
//!   as Tauri's own notification plugin does, since no shortcut carries the identifier there),
//!   with «Riprova» and a tap that open the app. No ongoing notification: quitting hides the
//!   window and waits for the pushes (`closing.rs`). A toast is only answered while the app runs.
//!   A notice of the notification centre is a toast too: its title and text, its game's name
//!   (attribution), the game's cover as the logo and its latest screenshot on top, its action's
//!   button; pressing it or the toast brings EmuDome to the front ([`Activation::Notice`]); it goes
//!   once the notice is read, removed or settled ([`keep_notices`]).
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
    /// A notice's toast ([`notice`]): EmuDome in front, the notice `id` opened, its `action`
    /// carried out when its button was pressed.
    Notice { id: u64, action: Option<String> },
}

/// Whether this system shows the ongoing notification of a push.
pub const ONGOING: bool = imp::ONGOING;
/// Whether this system shows a failed push's notification.
pub const FAILURES: bool = imp::FAILURES;
/// Whether this system shows the notification centre's notices ([`notice`]).
pub const NOTICES: bool = imp::NOTICES;

/// A notice of the notification centre as a system notification, its words handed in by the
/// interface (never written here).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Notice<'a> {
    /// The notice's id: one notification per notice.
    pub id: u64,
    pub title: &'a str,
    pub text: &'a str,
    /// The game it is about, by its name.
    pub game: Option<&'a str>,
    pub action: Option<NoticeAction<'a>>,
    /// The game's cover (an image file), shown as the notification's logo.
    pub logo: Option<&'a std::path::Path>,
    /// The game's latest screenshot, shown on top.
    pub hero: Option<&'a std::path::Path>,
}

/// A notice's button: its words and the action it stands for (the interface's id of it).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NoticeAction<'a> {
    pub label: &'a str,
    pub id: &'a str,
}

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

/// Shows a notice of the notification centre (replacing its earlier one).
pub fn notice(notice: &Notice) {
    imp::notice(notice);
}

/// Takes away the notices' notifications whose id is not in `unread` (read, removed, settled).
pub fn keep_notices(unread: &[u64]) {
    imp::keep_notices(unread);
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
    const NOTICE_PREFIX: &str = "notice:";

    /// A notice's toast tag (one per notice).
    pub(crate) fn notice_tag(id: u64) -> String {
        format!("n{id}")
    }

    /// A local file as a `file:///` URI (forward slashes, the unsafe characters escaped).
    fn file_uri(path: &std::path::Path) -> String {
        let text = path.to_string_lossy().replace('\\', "/");
        let mut out = String::from("file:///");
        for c in text.trim_start_matches('/').chars() {
            match c {
                'A'..='Z' | 'a'..='z' | '0'..='9' | '/' | ':' | '-' | '_' | '.' | '~' => {
                    out.push(c)
                }
                c => {
                    let mut buf = [0u8; 4];
                    for b in c.encode_utf8(&mut buf).bytes() {
                        out.push_str(&format!("%{b:02X}"));
                    }
                }
            }
        }
        out
    }

    /// A notice toast's XML: title and text, the game as attribution, the cover as the logo and
    /// the screenshot on top, the action's button; each activation read back by
    /// [`parse_arguments`].
    pub(crate) fn notice_xml(notice: &super::Notice) -> String {
        let id = notice.id;
        let game = notice.game.map_or(String::new(), |g| {
            format!("<text placement=\"attribution\">{}</text>", xml_escape(g))
        });
        let image = |placement: &str, path: Option<&std::path::Path>| {
            path.map_or(String::new(), |p| {
                format!(
                    "<image placement=\"{placement}\" src=\"{}\"/>",
                    xml_escape(&file_uri(p))
                )
            })
        };
        let actions = notice.action.as_ref().map_or(String::new(), |a| {
            format!(
                "<actions><action content=\"{}\" arguments=\"{}\" activationType=\"foreground\"/></actions>",
                xml_escape(a.label),
                xml_escape(&format!("{NOTICE_PREFIX}{id}:{}", a.id)),
            )
        });
        format!(
            "<toast launch=\"{NOTICE_PREFIX}{id}\" activationType=\"foreground\">\
             <visual><binding template=\"ToastGeneric\">\
             <text>{}</text><text>{}</text>{game}{}{}\
             </binding></visual>{actions}</toast>",
            xml_escape(notice.title),
            xml_escape(notice.text),
            image("appLogoOverride", notice.logo),
            image("hero", notice.hero),
        )
    }

    /// `notice:<id>` (the toast) or `notice:<id>:<action>` (its button).
    fn parse_notice(rest: &str) -> Option<super::Activation> {
        let (id, action) = match rest.split_once(':') {
            Some((id, action)) if !action.is_empty() => (id, Some(action.to_owned())),
            Some(_) => return None,
            None => (rest, None),
        };
        Some(super::Activation::Notice {
            id: id.parse().ok()?,
            action,
        })
    }

    /// A toast activation's arguments as what the user pressed (`None`: not one of ours).
    pub(crate) fn parse_arguments(arguments: &str) -> Option<super::Activation> {
        if arguments == OPEN_ARGUMENT {
            return Some(super::Activation::Open);
        }
        if let Some(rest) = arguments.strip_prefix(NOTICE_PREFIX) {
            return parse_notice(rest);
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

    use super::toast::{notice_tag, notice_xml, parse_arguments, short_tag, toast_xml};
    use super::{activated, Failure, Notice};

    pub const ONGOING: bool = false;
    pub const FAILURES: bool = true;
    pub const NOTICES: bool = true;

    /// The installer's AppUserModelID (`tauri.conf.json`'s identifier, set on its shortcuts).
    const APP_ID: &str = "it.domehub.emudome";
    /// A debug build runs with no shortcut carrying [`APP_ID`]: Windows would show nothing.
    const DEBUG_APP_ID: &str =
        "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe";
    const GROUP: &str = "push-failed";
    const NOTICES_GROUP: &str = "notices";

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

    pub fn failed(failure: &Failure) {
        if let Err(e) = show(failure) {
            log::warn!(
                "notification not shown (push failed of {}): {e}",
                failure.game
            );
        }
    }

    fn show(failure: &Failure) -> windows::core::Result<()> {
        show_xml(&toast_xml(failure), short_tag(failure.game), GROUP)?;
        log::info!("notification shown: push failed of {}", failure.game);
        Ok(())
    }

    pub fn notice(notice: &Notice) {
        match show_xml(&notice_xml(notice), notice_tag(notice.id), NOTICES_GROUP) {
            Ok(()) => log::info!("notification shown: notice {}", notice.id),
            Err(e) => log::warn!("notification not shown (notice {}): {e}", notice.id),
        }
    }

    pub fn keep_notices(unread: &[u64]) {
        let keep: Vec<String> = unread.iter().map(|id| notice_tag(*id)).collect();
        let gone: Vec<String> = {
            let mut shown = SHOWN.lock().unwrap_or_else(|e| e.into_inner());
            let gone = shown
                .iter()
                .filter(|(t, _)| t.starts_with('n') && !keep.contains(t))
                .map(|(t, _)| t.clone())
                .collect();
            shown.retain(|(t, _)| !t.starts_with('n') || keep.contains(t));
            gone
        };
        for tag in gone {
            let removed = ToastNotificationManager::History().and_then(|history| {
                history.RemoveGroupedTagWithId(
                    &HSTRING::from(tag.as_str()),
                    &HSTRING::from(NOTICES_GROUP),
                    &HSTRING::from(app_id()),
                )
            });
            if let Err(e) = removed {
                log::warn!("notification not removed (notice {tag}): {e}");
            }
        }
    }

    /// Shows a toast's XML under `tag` and `group`, its activations to [`activated`], kept in
    /// [`SHOWN`] so its handler lives.
    fn show_xml(xml_text: &str, tag: String, group: &str) -> windows::core::Result<()> {
        let xml = XmlDocument::new()?;
        xml.LoadXml(&HSTRING::from(xml_text))?;
        let toast = ToastNotification::CreateToastNotification(&xml)?;
        toast.SetTag(&HSTRING::from(tag.as_str()))?;
        toast.SetGroup(&HSTRING::from(group))?;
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
    pub use crate::android::notify::{
        clear_failed, end_ongoing, failed, keep_notices, notice, ongoing,
    };

    pub const ONGOING: bool = true;
    pub const FAILURES: bool = true;
    pub const NOTICES: bool = true;
}

#[cfg(not(any(target_os = "android", target_os = "windows")))]
mod imp {
    use super::{Failure, Notice};

    pub const ONGOING: bool = false;
    pub const FAILURES: bool = false;
    pub const NOTICES: bool = false;

    pub fn ongoing(_title: Option<&str>, _progress: Option<(u64, u64)>) {}

    pub fn end_ongoing() {}

    pub fn failed(_failure: &Failure) {}

    pub fn clear_failed(_game: &str) {}

    pub fn notice(_notice: &Notice) {}

    pub fn keep_notices(_unread: &[u64]) {}
}

#[cfg(test)]
mod tests {
    use super::toast::{notice_tag, notice_xml, parse_arguments, short_tag, toast_xml, xml_escape};
    use super::{activated, listen, Activation, Failure, Notice, NoticeAction};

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
    fn a_notice_toast_carries_its_words_pictures_and_action() {
        let notice = Notice {
            id: 42,
            title: "Two versions of <the> saves",
            text: "Choose which to keep",
            game: Some("Star & Pilot"),
            action: Some(NoticeAction {
                label: "Choose",
                id: "chooseConflict",
            }),
            logo: Some(std::path::Path::new("C:\\data\\covers\\gba-05.user-1.jpg")),
            hero: Some(std::path::Path::new("C:\\saves\\shot 1.png")),
        };
        let xml = notice_xml(&notice);
        assert!(xml.contains("launch=\"notice:42\""));
        assert!(xml.contains("Two versions of &lt;the&gt; saves"));
        assert!(xml.contains("<text placement=\"attribution\">Star &amp; Pilot</text>"));
        assert!(xml.contains(
            "placement=\"appLogoOverride\" src=\"file:///C:/data/covers/gba-05.user-1.jpg\""
        ));
        assert!(xml.contains("placement=\"hero\" src=\"file:///C:/saves/shot%201.png\""));
        assert!(xml.contains("arguments=\"notice:42:chooseConflict\""));
        assert_eq!(
            parse_arguments("notice:42"),
            Some(Activation::Notice {
                id: 42,
                action: None
            })
        );
        assert_eq!(
            parse_arguments("notice:42:chooseConflict"),
            Some(Activation::Notice {
                id: 42,
                action: Some("chooseConflict".into())
            })
        );
        assert_eq!(parse_arguments("notice:x"), None);
        assert_eq!(parse_arguments("notice:42:"), None);
    }

    #[test]
    fn a_notice_with_no_game_picture_or_action_is_its_two_lines() {
        let notice = Notice {
            id: 7,
            title: "No audio",
            text: "Plug in headphones",
            game: None,
            action: None,
            logo: None,
            hero: None,
        };
        let xml = notice_xml(&notice);
        assert!(!xml.contains("<image"));
        assert!(!xml.contains("<actions>"));
        assert!(!xml.contains("attribution"));
        assert_eq!(notice_tag(7), "n7");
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
