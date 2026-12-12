//! `SyncNotifications.kt` through JNI (#195 step 2): the ongoing notification of the saves going
//! up (its foreground service, `SyncService.kt`), a failed push's notification (the
//! permission is the Kotlin side's, asked at the first start), and «Riprova» back from the notification ([`crate::notify::Activation::Retry`]).

use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, Ordering};

use jni::objects::{GlobalRef, JClass, JObject, JString, JValue};
use jni::{JNIEnv, NativeMethod};

use super::{clear_exception, load_class, with_notify};
use crate::notify::{activated, Activation, Failure};

const SYNC_NOTIFICATIONS_CLASS: &str = "it.domehub.emudome.platform.SyncNotifications";

/// Loads `SyncNotifications` through the activity's class loader, registers its native method
/// and attaches it (the channels, «Riprova» from the launch intent and from the next ones).
pub(super) fn attach(
    env: &mut JNIEnv,
    activity: &JObject,
    loader: &JObject,
) -> jni::errors::Result<GlobalRef> {
    let class = load_class(env, loader, SYNC_NOTIFICATIONS_CLASS)?;
    env.register_native_methods(
        &class,
        &[NativeMethod {
            name: "nativeRetryPush".into(),
            sig: "(Ljava/lang/String;)V".into(),
            fn_ptr: native_retry_push as *mut c_void,
        }],
    )?;
    let global = env.new_global_ref(&class)?;
    env.call_static_method(
        &class,
        "attach",
        "(Landroid/app/Activity;)V",
        &[JValue::Object(activity)],
    )?;
    log::info!("sync notifications attached");
    Ok(global)
}

/// `SyncNotifications.nativeRetryPush`, on the UI thread: «Riprova» of a failure notification.
extern "system" fn native_retry_push(mut env: JNIEnv, _class: JClass, game: JString) {
    match env.get_string(&game) {
        Ok(game) => activated(Activation::Retry(game.into())),
        Err(e) => {
            clear_exception(&mut env);
            log::warn!("notification's «Riprova» not read: {e}");
        }
    }
}

/// A call to `SyncNotifications`, its failure logged (`what` names it).
fn call(what: &str, call: impl FnOnce(&mut JNIEnv, &JObject, &JClass) -> jni::errors::Result<()>) {
    if let Err(e) = with_notify(what, call) {
        log::warn!("notification: {e}");
    }
}

/// A `String` argument, or null.
fn text<'local>(
    env: &mut JNIEnv<'local>,
    value: Option<&str>,
) -> jni::errors::Result<JObject<'local>> {
    match value {
        Some(value) => Ok(env.new_string(value)?.into()),
        None => Ok(JObject::null()),
    }
}

/// A byte count as Java's `long` (a save is never 2^63 bytes).
fn long(value: u64) -> i64 {
    i64::try_from(value).unwrap_or(i64::MAX)
}

/// Whether the last ask for the foreground service was refused (logged once per run of refusals,
/// not at every progress step).
static REFUSED: AtomicBool = AtomicBool::new(false);

/// What `SyncNotifications.ongoing` answered, logged: `held` is whether the system accepted the
/// foreground service (running, or on its way). A refusal (Android 12+ lets a foreground service
/// start only while the app is in front) is not an error: the push goes on without it, and when
/// the process is ended meanwhile its game is still on the pending list (`sync/state.json`), done
/// at the next start. Asked again at every progress step, so a later one can still succeed.
fn told_held(held: bool) {
    if held {
        REFUSED.store(false, Ordering::SeqCst);
    } else if !REFUSED.swap(true, Ordering::SeqCst) {
        log::warn!(
            "notification: the system refused the foreground service of the push: it goes on \
             without it, and stays pending if the process is ended"
        );
    }
}

pub fn ongoing(title: Option<&str>, progress: Option<(u64, u64)>) {
    let (done, total) = progress.unwrap_or((0, 0));
    let asked = with_notify("ongoing", |env, activity, class| {
        let title = text(env, title)?;
        env.call_static_method(
            class,
            "ongoing",
            "(Landroid/content/Context;Ljava/lang/String;JJ)Z",
            &[
                JValue::Object(activity),
                JValue::Object(&title),
                JValue::Long(long(done)),
                JValue::Long(long(total)),
            ],
        )?
        .z()
    });
    match asked {
        Ok(held) => told_held(held),
        Err(e) => log::warn!("notification: {e}"),
    }
}

pub fn end_ongoing() {
    call("end ongoing", |env, activity, class| {
        env.call_static_method(
            class,
            "endOngoing",
            "(Landroid/content/Context;)V",
            &[JValue::Object(activity)],
        )
        .map(|_| ())
    });
}

pub fn failed(failure: &Failure) {
    call("push failed", |env, activity, class| {
        let game = env.new_string(failure.game)?;
        let title = env.new_string(failure.title)?;
        let body = env.new_string(failure.text)?;
        let retry = env.new_string(failure.retry)?;
        env.call_static_method(
            class,
            "failed",
            "(Landroid/content/Context;Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)V",
            &[
                JValue::Object(activity),
                JValue::Object(&game),
                JValue::Object(&title),
                JValue::Object(&body),
                JValue::Object(&retry),
            ],
        )
        .map(|_| ())
    });
}

pub fn clear_failed(game: &str) {
    call("clear failed", |env, activity, class| {
        let game = env.new_string(game)?;
        env.call_static_method(
            class,
            "clearFailed",
            "(Landroid/content/Context;Ljava/lang/String;)V",
            &[JValue::Object(activity), JValue::Object(&game)],
        )
        .map(|_| ())
    });
}
