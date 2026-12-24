//! `SyncNotifications.kt` through JNI (#195 step 2): the ongoing notification of the saves going
//! up (its foreground service, `SyncService.kt`), a failed push's notification (the
//! permission is the Kotlin side's, asked at the first start), and «Riprova» back from the notification ([`crate::notify::Activation::Retry`]);
//! the notification centre's notices (#390), pressed back as [`crate::notify::Activation::Notice`].

use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, Ordering};

use jni::objects::{GlobalRef, JClass, JObject, JString, JValue};
use jni::sys::jlong;
use jni::{JNIEnv, NativeMethod};
use parking_lot::Mutex;

use super::{clear_exception, load_class, with_notify};
use crate::notify::{activated, Activation, Failure, Notice};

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
        &[
            NativeMethod {
                name: "nativeRetryPush".into(),
                sig: "(Ljava/lang/String;)V".into(),
                fn_ptr: native_retry_push as *mut c_void,
            },
            NativeMethod {
                name: "nativeNotice".into(),
                sig: "(JLjava/lang/String;)V".into(),
                fn_ptr: native_notice as *mut c_void,
            },
        ],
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

/// `SyncNotifications.nativeNotice`, on the UI thread: a notice's notification pressed (`action`
/// null) or its button.
extern "system" fn native_notice(mut env: JNIEnv, _class: JClass, id: jlong, action: JString) {
    let action = if action.is_null() {
        None
    } else {
        match env.get_string(&action) {
            Ok(action) => Some(action.into()),
            Err(e) => {
                clear_exception(&mut env);
                log::warn!("notification's action of notice {id} not read: {e}");
                None
            }
        }
    };
    match u64::try_from(id) {
        Ok(id) => activated(Activation::Notice { id, action }),
        Err(_) => log::warn!("notification pressed with a negative notice id {id}"),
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

/// A byte count or a notice's id as Java's `long` (neither reaches 2^63).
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

pub fn notice(notice: &Notice) {
    // Android shows one picture: the cover, else the latest screenshot.
    let picture = notice.logo.or(notice.hero).map(|p| p.to_string_lossy());
    call("notice", |env, activity, class| {
        let title = env.new_string(notice.title)?;
        let body = env.new_string(notice.text)?;
        let game = text(env, notice.game)?;
        let action = text(env, notice.action.as_ref().map(|a| a.id))?;
        let label = text(env, notice.action.as_ref().map(|a| a.label))?;
        let picture = text(env, picture.as_deref())?;
        env.call_static_method(
            class,
            "notice",
            "(Landroid/content/Context;JLjava/lang/String;Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)V",
            &[
                JValue::Object(activity),
                JValue::Long(long(notice.id)),
                JValue::Object(&title),
                JValue::Object(&body),
                JValue::Object(&game),
                JValue::Object(&action),
                JValue::Object(&label),
                JValue::Object(&picture),
            ],
        )
        .map(|_| ())
    });
}

/// Whether the last [`keep_notices`] failed (logged once per run of failures: it is called at
/// every change of the notification centre, from before the activity is attached).
static KEEP_FAILED: AtomicBool = AtomicBool::new(false);

/// The unread list of a [`keep_notices`] that failed, told again once the activity is attached
/// ([`keep_waiting`]); its lock also keeps two lists from crossing.
static WAITING: Mutex<Option<Vec<u64>>> = Mutex::new(None);

pub fn keep_notices(unread: &[u64]) {
    let mut waiting = WAITING.lock();
    *waiting = (!send_kept(unread)).then(|| unread.to_vec());
}

/// The unread list a [`keep_notices`] could not tell before the activity was attached, told now
/// (the notifications of notices read since, an earlier run's too, go at the start).
pub(super) fn keep_waiting() {
    let mut waiting = WAITING.lock();
    if let Some(unread) = waiting.take() {
        if !send_kept(&unread) {
            *waiting = Some(unread);
        }
    }
}

/// `SyncNotifications.keepNotices`: whether it was told (a failure logged once per run).
fn send_kept(unread: &[u64]) -> bool {
    let ids: Vec<i64> = unread.iter().map(|id| long(*id)).collect();
    let kept = with_notify("keep notices", |env, activity, class| {
        let len = i32::try_from(ids.len()).unwrap_or(i32::MAX);
        let array = env.new_long_array(len)?;
        env.set_long_array_region(&array, 0, &ids[..usize::try_from(len).unwrap_or(0)])?;
        env.call_static_method(
            class,
            "keepNotices",
            "(Landroid/content/Context;[J)V",
            &[JValue::Object(activity), JValue::Object(&array)],
        )
        .map(|_| ())
    });
    match kept {
        Ok(()) => {
            KEEP_FAILED.store(false, Ordering::SeqCst);
            true
        }
        Err(e) => {
            if !KEEP_FAILED.swap(true, Ordering::SeqCst) {
                log::warn!("notification: {e}");
            }
            false
        }
    }
}
