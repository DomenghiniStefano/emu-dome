//! What the Drive sync (`emudome-sync`) needs from the system: opening the authorization URL in
//! the system browser, the credential store that keeps the refresh token, and this device's name.
//!
//! - Windows: the default browser through `url.dll`; Windows' Credential Manager (`keyring`,
//!   `windows-native`).
//! - Linux: `xdg-open`; the Secret Service over D-Bus (`keyring`, `async-secret-service` on
//!   zbus with `crypto-rust`: pure Rust, no libdbus, no OpenSSL). A desktop without a Secret
//!   Service (no GNOME Keyring / KWallet daemon) refuses: the sign-in cannot be kept there
//!   (to verify on such a system; not compiled on this machine, only on Linux).
//! - Android (#137): [`SignInFlow::System`]. A Kotlin `CloudBridge` in `android/` calls Google
//!   Identity Services' `AuthorizationClient.authorize()` (Google Play Services) with the
//!   `drive.file` scope and hands the access token to Rust ([`authorize`]): no refresh token on
//!   the phone, no loopback, no browser; `authorize(false)` gives a new token without asking
//!   while the grant lasts. Only whether a grant was given is kept ([`grant_kept`]). Needs Play
//!   Services and an Android OAuth client (package + signing SHA-1) in the Cloud project (#49).
//!   The credential store answers [`CloudError::Unsupported`] there; [`open_url`] is an
//!   `ACTION_VIEW` intent.
//! - macOS: not built yet; the same `keyring` crate has its backend (`apple-native`).
//!
//! The credential calls block (D-Bus, the Credential Manager): call them off the async runtime.

/// The service name the refresh token is kept under (the app identifier).
pub const CREDENTIAL_SERVICE: &str = "it.domehub.emudome";

/// Why a cloud call to the system failed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CloudError {
    /// Not on this system (yet).
    Unsupported,
    /// The system refused; technical text from the OS or the library.
    Failed(String),
}

impl std::fmt::Display for CloudError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            CloudError::Unsupported => f.write_str("not supported on this system"),
            CloudError::Failed(d) => f.write_str(d),
        }
    }
}

/// Opens `url` in the system's default browser (on Android: the app that handles it, Drive's
/// for a Drive folder), without waiting for it. Only on the user's own request (the sign-in
/// button, «Apri in Google Drive»): it takes the focus.
pub fn open_url(url: &str) -> Result<(), CloudError> {
    imp::open_url(url)
}

/// This device's name as the user knows it (the computer's name), for «in use on <device>» and
/// the conflict question. Falls back to the system's name.
pub fn device_name() -> String {
    imp::device_name()
        .map(|n| n.trim().to_owned())
        .filter(|n| !n.is_empty())
        .unwrap_or_else(|| crate::OS_NAME.to_owned())
}

/// The secret kept for `account` under [`CREDENTIAL_SERVICE`]; `None` when there is none.
pub fn credential_get(account: &str) -> Result<Option<String>, CloudError> {
    imp::credential_get(account)
}

/// Keeps `secret` for `account`, replacing what was there.
pub fn credential_set(account: &str, secret: &str) -> Result<(), CloudError> {
    imp::credential_set(account, secret)
}

/// Forgets the secret of `account`; nothing there is not an error.
pub fn credential_delete(account: &str) -> Result<(), CloudError> {
    imp::credential_delete(account)
}

#[cfg(any(target_os = "windows", target_os = "linux"))]
mod keyring_store {
    use super::{CloudError, CREDENTIAL_SERVICE};

    fn entry(account: &str) -> Result<keyring::Entry, CloudError> {
        keyring::Entry::new(CREDENTIAL_SERVICE, account)
            .map_err(|e| CloudError::Failed(e.to_string()))
    }

    pub fn credential_get(account: &str) -> Result<Option<String>, CloudError> {
        match entry(account)?.get_password() {
            Ok(secret) => Ok(Some(secret)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(CloudError::Failed(e.to_string())),
        }
    }

    pub fn credential_set(account: &str, secret: &str) -> Result<(), CloudError> {
        entry(account)?
            .set_password(secret)
            .map_err(|e| CloudError::Failed(e.to_string()))
    }

    pub fn credential_delete(account: &str) -> Result<(), CloudError> {
        match entry(account)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(CloudError::Failed(e.to_string())),
        }
    }
}

#[cfg(target_os = "windows")]
mod imp {
    pub use super::keyring_store::{credential_delete, credential_get, credential_set};
    use super::CloudError;

    pub fn open_url(url: &str) -> Result<(), CloudError> {
        // `url.dll` opens the default browser with the URL as one argument: no shell parses
        // the `&` of the query (as `cmd /c start` would).
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", url])
            .spawn()
            .map(drop)
            .map_err(|e| CloudError::Failed(e.to_string()))
    }

    pub fn device_name() -> Option<String> {
        std::env::var("COMPUTERNAME").ok()
    }
}

#[cfg(target_os = "linux")]
mod imp {
    pub use super::keyring_store::{credential_delete, credential_get, credential_set};
    use super::CloudError;

    pub fn open_url(url: &str) -> Result<(), CloudError> {
        std::process::Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map(drop)
            .map_err(|e| CloudError::Failed(e.to_string()))
    }

    pub fn device_name() -> Option<String> {
        std::fs::read_to_string("/etc/hostname")
            .ok()
            .or_else(|| std::env::var("HOSTNAME").ok())
    }
}

#[cfg(target_os = "macos")]
mod imp {
    use super::CloudError;

    pub fn open_url(url: &str) -> Result<(), CloudError> {
        std::process::Command::new("open")
            .arg(url)
            .spawn()
            .map(drop)
            .map_err(|e| CloudError::Failed(e.to_string()))
    }

    pub fn device_name() -> Option<String> {
        None
    }

    pub fn credential_get(_account: &str) -> Result<Option<String>, CloudError> {
        Err(CloudError::Unsupported)
    }

    pub fn credential_set(_account: &str, _secret: &str) -> Result<(), CloudError> {
        Err(CloudError::Unsupported)
    }

    pub fn credential_delete(_account: &str) -> Result<(), CloudError> {
        Err(CloudError::Unsupported)
    }
}

#[cfg(target_os = "android")]
mod imp {
    use super::CloudError;

    pub fn open_url(url: &str) -> Result<(), CloudError> {
        super::imp_flow::open_url(url)
    }

    pub fn device_name() -> Option<String> {
        super::imp_flow::device_name()
    }

    pub fn credential_get(_account: &str) -> Result<Option<String>, CloudError> {
        Err(CloudError::Unsupported)
    }

    pub fn credential_set(_account: &str, _secret: &str) -> Result<(), CloudError> {
        Err(CloudError::Unsupported)
    }

    pub fn credential_delete(_account: &str) -> Result<(), CloudError> {
        Err(CloudError::Unsupported)
    }
}

/// How this system signs in to Google Drive.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SignInFlow {
    /// The desktop: the system browser ([`open_url`]), a loopback redirect, the refresh token in
    /// the credential store ([`credential_get`]...).
    Loopback,
    /// Android: the system signs in and hands out access tokens ([`authorize`]); nothing is kept
    /// on this side but whether a grant was given ([`grant_kept`]).
    System,
}

/// The sign-in flow of this system.
pub const SIGN_IN_FLOW: SignInFlow = if cfg!(target_os = "android") {
    SignInFlow::System
} else {
    SignInFlow::Loopback
};

/// Whether the sign-in can run on this system (Windows, Linux, macOS's stub, Android).
pub const SIGN_IN_SUPPORTED: bool = cfg!(any(
    target_os = "windows",
    target_os = "linux",
    target_os = "macos",
    target_os = "android"
));

/// Whether [`open_url`] can open a link on this system (every system built today).
pub const OPENS_LINKS: bool = cfg!(any(
    target_os = "windows",
    target_os = "linux",
    target_os = "macos",
    target_os = "android"
));

/// Why [`authorize`] gave no token.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AuthorizeError {
    /// The user closed or refused the consent (interactive only).
    Cancelled,
    /// Not interactive, and no grant is in place (never given, or revoked): sign in again.
    NeedsConsent,
    /// The system cannot sign in at all (no Google Play Services, an old version, or a system
    /// without [`SignInFlow::System`]); technical text.
    Unavailable(String),
    /// Anything else (network, Google refused, the call failed); technical text.
    Failed(String),
}

impl std::fmt::Display for AuthorizeError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            AuthorizeError::Cancelled => f.write_str("cancelled"),
            AuthorizeError::NeedsConsent => f.write_str("no grant in place"),
            AuthorizeError::Unavailable(d) => write!(f, "unavailable: {d}"),
            AuthorizeError::Failed(d) => write!(f, "failed: {d}"),
        }
    }
}

/// [`SignInFlow::System`]: an access token for the `drive.file` scope. `interactive`: the system
/// may show its consent (the sign-in button); otherwise only a grant given before counts.
/// Blocks until the system answers (the user, when interactive): never on the UI thread or the
/// async runtime. [`AuthorizeError::Unavailable`] on a [`SignInFlow::Loopback`] system.
pub fn authorize(interactive: bool) -> Result<String, AuthorizeError> {
    imp_flow::authorize(interactive)
}

/// [`SignInFlow::System`]: forgets the cached `token` Drive refused (401), so the next
/// [`authorize`] gets another. Blocks; best effort (logged). Nothing on the desktop.
pub fn clear_token(token: &str) {
    imp_flow::clear_token(token);
}

/// [`SignInFlow::System`]: whether a grant was given on this device (kept in the app's private
/// preferences: a flag, never a token). [`CloudError::Unsupported`] on the desktop.
pub fn grant_kept() -> Result<bool, CloudError> {
    imp_flow::grant_kept()
}

/// [`SignInFlow::System`]: keeps (or forgets) that a grant was given.
pub fn keep_grant(kept: bool) -> Result<(), CloudError> {
    imp_flow::keep_grant(kept)
}

/// What the device's network is now (see [`network`]).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Network {
    /// No usable network: airplane mode, or Wi-Fi off and no mobile data.
    None,
    /// A network that costs nothing to use (Wi-Fi, wired).
    Unmetered,
    /// A network that is paid for by the amount (mobile data, a metered hotspot).
    Metered,
}

impl Network {
    /// `CloudBridge.network`'s answer code: 0 none, 1 unmetered, 2 metered. A code nobody knows
    /// is [`Network::Unmetered`], so the sync is not held back by an answer that is not understood.
    pub const fn from_code(code: i32) -> Self {
        match code {
            0 => Network::None,
            2 => Network::Metered,
            _ => Network::Unmetered,
        }
    }
}

/// The device's network now, for «Solo con Wi-Fi» (`cloud.swifi`) and for skipping the sync when
/// there is none: Android's `ConnectivityManager`, through `CloudBridge.network` (the
/// `ACCESS_NETWORK_STATE` permission of the library's manifest; the active network's
/// `NET_CAPABILITY_INTERNET` / `VALIDATED` / `NOT_METERED`). The desktop has no cheap reliable
/// signal and answers [`Network::Unmetered`], so it is never held back; so does a system that
/// did not answer (logged).
pub fn network() -> Network {
    imp_flow::network()
}

/// The system's root certificates (DER) when the HTTP client must be handed them: Android's
/// own trust store (`AndroidCAStore`, the system's certificates only). `None` on the desktop,
/// where `emudome_sync::http::client` reads the system's store by itself.
pub fn root_certificates() -> Option<Vec<Vec<u8>>> {
    imp_flow::root_certificates()
}

#[cfg(not(target_os = "android"))]
mod imp_flow {
    use super::{AuthorizeError, CloudError};

    pub fn authorize(_interactive: bool) -> Result<String, AuthorizeError> {
        Err(AuthorizeError::Unavailable(
            "this system signs in through the browser".into(),
        ))
    }

    pub fn clear_token(_token: &str) {}

    pub fn grant_kept() -> Result<bool, CloudError> {
        Err(CloudError::Unsupported)
    }

    pub fn keep_grant(_kept: bool) -> Result<(), CloudError> {
        Err(CloudError::Unsupported)
    }

    pub fn root_certificates() -> Option<Vec<Vec<u8>>> {
        None
    }

    pub fn network() -> super::Network {
        super::Network::Unmetered
    }
}

/// The Android bridge's JNI registration, called by `android.rs` while it attaches.
#[cfg(target_os = "android")]
pub(crate) use imp_flow::attach as attach_android;

// `CloudBridge.kt` through JNI (#137).
#[cfg(target_os = "android")]
mod imp_flow {
    use std::ffi::c_void;
    use std::sync::atomic::{AtomicI64, Ordering};
    use std::sync::mpsc;
    use std::time::Duration;

    use jni::objects::{GlobalRef, JByteArray, JClass, JObject, JObjectArray, JValue};
    use jni::sys::{jint, jlong};
    use jni::{JNIEnv, NativeMethod};
    use parking_lot::Mutex;

    use super::{AuthorizeError, CloudError, Network};
    use crate::android::{clear_exception, load_class, optional_string, with_cloud};

    const CLOUD_BRIDGE_CLASS: &str = "it.domehub.emudome.platform.CloudBridge";

    // `CloudBridge`'s answer codes (its `OK`, `CANCELLED`...).
    const OK: jint = 0;
    const CANCELLED: jint = 1;
    const NEEDS_CONSENT: jint = 2;
    const UNAVAILABLE: jint = 3;
    const FAILED: jint = 4;

    /// How long an authorization waits: the user deciding on the consent, or Play Services alone.
    const INTERACTIVE_TIMEOUT: Duration = Duration::from_secs(10 * 60);
    const SILENT_TIMEOUT: Duration = Duration::from_secs(60);

    type Answer = Result<String, AuthorizeError>;

    /// One authorization at a time: its request number and the sender waiting for
    /// `nativeCloudAuthorized`. A new one replaces it (the old one's receiver then fails); an
    /// answer for another number is dropped.
    static PENDING: Mutex<Option<(jlong, mpsc::Sender<Answer>)>> = Mutex::new(None);
    static NEXT_REQUEST: AtomicI64 = AtomicI64::new(1);

    /// Loads `CloudBridge` through the activity's class loader and registers its native method.
    pub(crate) fn attach(env: &mut JNIEnv, loader: &JObject) -> jni::errors::Result<GlobalRef> {
        let class = load_class(env, loader, CLOUD_BRIDGE_CLASS)?;
        env.register_native_methods(
            &class,
            &[NativeMethod {
                name: "nativeCloudAuthorized".into(),
                sig: "(JILjava/lang/String;Ljava/lang/String;)V".into(),
                fn_ptr: native_cloud_authorized as *mut c_void,
            }],
        )?;
        log::info!("cloud bridge attached");
        env.new_global_ref(&class)
    }

    /// `CloudBridge.nativeCloudAuthorized`, on any thread (the UI thread mostly).
    extern "system" fn native_cloud_authorized(
        mut env: JNIEnv,
        _class: JClass,
        request: jlong,
        code: jint,
        token: JObject,
        detail: JObject,
    ) {
        let read = optional_string(&mut env, token)
            .and_then(|token| Ok((token, optional_string(&mut env, detail)?)));
        let answer = match read {
            Ok((token, detail)) => answer(code, token, detail),
            Err(e) => {
                clear_exception(&mut env);
                Err(AuthorizeError::Failed(format!("answer not read: {e}")))
            }
        };
        // Never the token in the log: only what kind of answer it was.
        match &answer {
            Ok(_) => log::info!("cloud authorize #{request}: token received"),
            Err(e) => log::info!("cloud authorize #{request}: {e}"),
        }
        let mut pending = PENDING.lock();
        match pending.take() {
            Some((waiting, tx)) if waiting == request => {
                // The receiver may have timed out: nobody to tell then.
                let _ = tx.send(answer);
            }
            Some(other) => {
                *pending = Some(other);
                log::warn!("cloud authorize #{request}: answered after a newer request, dropped");
            }
            None => log::warn!("cloud authorize #{request}: answered with nothing waiting"),
        }
    }

    /// `CloudBridge`'s answer as [`super::authorize`]'s result.
    fn answer(code: jint, token: Option<String>, detail: Option<String>) -> Answer {
        let detail = detail.unwrap_or_default();
        match code {
            OK => token
                .filter(|t| !t.is_empty())
                .ok_or_else(|| AuthorizeError::Failed("no access token".into())),
            CANCELLED => Err(AuthorizeError::Cancelled),
            NEEDS_CONSENT => Err(AuthorizeError::NeedsConsent),
            UNAVAILABLE => Err(AuthorizeError::Unavailable(detail)),
            FAILED => Err(AuthorizeError::Failed(detail)),
            other => Err(AuthorizeError::Failed(format!(
                "unknown answer {other}: {detail}"
            ))),
        }
    }

    pub fn authorize(interactive: bool) -> Result<String, AuthorizeError> {
        let request = NEXT_REQUEST.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = mpsc::channel();
        *PENDING.lock() = Some((request, tx));
        log::info!("cloud authorize #{request}: asked (interactive {interactive})");
        let asked = with_cloud("cloud authorize", |env, activity, class| {
            env.call_static_method(
                class,
                "authorize",
                "(Landroid/app/Activity;ZJ)V",
                &[
                    JValue::Object(activity),
                    JValue::Bool(u8::from(interactive)),
                    JValue::Long(request),
                ],
            )
            .map(|_| ())
        });
        if let Err(e) = asked {
            forget(request);
            log::warn!("{e}");
            return Err(AuthorizeError::Unavailable(e));
        }
        let timeout = if interactive {
            INTERACTIVE_TIMEOUT
        } else {
            SILENT_TIMEOUT
        };
        match rx.recv_timeout(timeout) {
            Ok(answer) => answer,
            Err(mpsc::RecvTimeoutError::Timeout) => {
                forget(request);
                log::warn!("cloud authorize #{request}: no answer in {timeout:?}");
                Err(AuthorizeError::Failed(format!(
                    "no answer in {} s",
                    timeout.as_secs()
                )))
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => Err(AuthorizeError::Failed(
                "replaced by a newer authorization".into(),
            )),
        }
    }

    /// Lets go of `request` if it is still the one waiting.
    fn forget(request: jlong) {
        let mut pending = PENDING.lock();
        if pending
            .as_ref()
            .is_some_and(|(waiting, _)| *waiting == request)
        {
            *pending = None;
        }
    }

    pub fn clear_token(token: &str) {
        let result = with_cloud("cloud clear token", |env, activity, class| {
            let token = env.new_string(token)?;
            env.call_static_method(
                class,
                "clearToken",
                "(Landroid/content/Context;Ljava/lang/String;)V",
                &[JValue::Object(activity), JValue::Object(&token)],
            )
            .map(|_| ())
        });
        // The bridge logs its own outcome; only a call that did not reach it is logged here.
        if let Err(e) = result {
            log::warn!("{e}");
        }
    }

    pub fn grant_kept() -> Result<bool, CloudError> {
        with_cloud("cloud grant", |env, activity, class| {
            env.call_static_method(
                class,
                "grantKept",
                "(Landroid/content/Context;)Z",
                &[JValue::Object(activity)],
            )?
            .z()
        })
        .map_err(CloudError::Failed)
    }

    pub fn keep_grant(kept: bool) -> Result<(), CloudError> {
        let written = with_cloud("cloud grant", |env, activity, class| {
            env.call_static_method(
                class,
                "keepGrant",
                "(Landroid/content/Context;Z)Z",
                &[JValue::Object(activity), JValue::Bool(u8::from(kept))],
            )?
            .z()
        })
        .map_err(CloudError::Failed)?;
        if written {
            log::info!("cloud grant kept: {kept}");
            Ok(())
        } else {
            Err(CloudError::Failed(
                "the app's preferences were not written".into(),
            ))
        }
    }

    pub fn root_certificates() -> Option<Vec<Vec<u8>>> {
        let result = with_cloud("root certificates", |env, _activity, class| {
            let array = JObjectArray::from(
                env.call_static_method(class, "rootCertificates", "()[[B", &[])?
                    .l()?,
            );
            let count = env.get_array_length(&array)?;
            let mut certificates = Vec::new();
            for i in 0..count {
                let element = JByteArray::from(env.get_object_array_element(&array, i)?);
                certificates.push(env.convert_byte_array(&element)?);
                // A native thread frees its local references only when it detaches.
                env.delete_local_ref(element)?;
            }
            Ok(certificates)
        });
        match result {
            Ok(certificates) => {
                log::info!("android root certificates: {}", certificates.len());
                Some(certificates)
            }
            Err(e) => {
                log::warn!("{e}");
                None
            }
        }
    }

    /// `CloudBridge.network`: the active network's state as a code ([`Network::from_code`]).
    pub fn network() -> Network {
        let asked = with_cloud("network", |env, activity, class| {
            env.call_static_method(
                class,
                "network",
                "(Landroid/content/Context;)I",
                &[JValue::Object(activity)],
            )?
            .i()
        });
        match asked {
            Ok(code) => Network::from_code(code),
            Err(e) => {
                log::warn!("{e}");
                Network::Unmetered
            }
        }
    }

    /// `CloudBridge.openUrl`: an `ACTION_VIEW` intent (Drive's app or the browser).
    pub fn open_url(url: &str) -> Result<(), CloudError> {
        let opened = with_cloud("open link", |env, activity, class| {
            let url = env.new_string(url)?;
            env.call_static_method(
                class,
                "openUrl",
                "(Landroid/app/Activity;Ljava/lang/String;)Z",
                &[JValue::Object(activity), JValue::Object(&url)],
            )?
            .z()
        })
        .map_err(CloudError::Failed)?;
        if opened {
            Ok(())
        } else {
            Err(CloudError::Failed("no app opened the link".into()))
        }
    }

    pub fn device_name() -> Option<String> {
        let name = with_cloud("device name", |env, activity, class| {
            let name = env
                .call_static_method(
                    class,
                    "deviceName",
                    "(Landroid/content/Context;)Ljava/lang/String;",
                    &[JValue::Object(activity)],
                )?
                .l()?;
            optional_string(env, name)
        });
        match name {
            Ok(name) => name,
            Err(e) => {
                log::warn!("{e}");
                None
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::Network;

    #[test]
    fn the_networks_answer_code_is_read_as_none_unmetered_or_metered() {
        assert_eq!(Network::from_code(0), Network::None);
        assert_eq!(Network::from_code(1), Network::Unmetered);
        assert_eq!(Network::from_code(2), Network::Metered);
        // Not understood: never holds the sync back.
        assert_eq!(Network::from_code(7), Network::Unmetered);
        assert_eq!(Network::from_code(-1), Network::Unmetered);
    }

    #[test]
    fn the_desktop_is_never_held_back() {
        #[cfg(not(target_os = "android"))]
        assert_eq!(super::network(), Network::Unmetered);
    }

    #[test]
    fn the_device_has_a_name() {
        // Never the credential store here: tests do not write to the system's store.
        assert!(!super::device_name().is_empty());
    }
}
