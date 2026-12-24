package it.domehub.emudome.platform

import android.Manifest
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.core.util.Consumer

/**
 * The saves going up to Google Drive as system notifications (Trello #195 step 2), shown by the app
 * itself: no server, no push service. Rust (crates/emudome-platform/src/android/notify.rs) decides
 * what to show and hands in the texts (the interface's, never written here); this class shows them.
 *
 * - The ongoing notification of a push is [SyncService]'s, a foreground service of type `dataSync`,
 *   so the system does not end the process while the saves go up with EmuDome in the background or
 *   the phone locked. Low importance, silent, a progress bar; it goes when no push runs any more.
 * - A failed push has a notification of its own per game (its key's text as the tag), with
 *   «Riprova» and a tap that open the app; «Riprova» also reaches Rust ([nativeRetryPush]) once the
 *   app runs: from the intent that started it, or from the next one (the activity is `singleTask`).
 * - A notice of the notification centre (#386 part 2, #390) that arrives while EmuDome is not in
 *   front: its title and text, its game's name, the game's cover (else its latest screenshot) as a
 *   large picture, amber, its action's button. The tap and the button open the app and reach Rust
 *   ([nativeNotice]) as the bell's row does; Rust takes it away once the notice is read, removed or
 *   settled ([keepNotices]).
 * - Android 13+ needs `POST_NOTIFICATIONS`: [askPermission] asks it once ever, at the first start
 *   ([attach]), before any push needs it. Refused, the service still runs and its notification is
 *   hidden by the system.
 *
 * The channels' names and descriptions are the library's string resources (`values/`,
 * `values-it/`): the system shows them in the app's notification settings, outside the app.
 * Every call is from Rust's threads; a failure is logged, never thrown (a push never depends on a
 * notification).
 */
object SyncNotifications {
    private const val TAG = "EmuDome"

    const val CHANNEL_ONGOING = "emudome-sync"
    private const val CHANNEL_FAILED = "emudome-sync-failed"
    private const val CHANNEL_NOTICES = "emudome-notices"

    /** The ongoing notification's id (the foreground service's). */
    const val ONGOING_ID = 1950

    /** A failure's id: one per game, told apart by its tag. */
    private const val FAILED_ID = 1951

    /** The extra of the intent «Riprova» opens the app with: the game's key. */
    private const val EXTRA_RETRY = "it.domehub.emudome.retryPush"

    /** A notice's id: one per notice, told apart by its tag (the notice's id). */
    private const val NOTICE_ID = 1953

    /** The extras of the intent a notice opens the app with: its id, and its button's action. */
    private const val EXTRA_NOTICE = "it.domehub.emudome.notice"
    private const val EXTRA_NOTICE_ACTION = "it.domehub.emudome.noticeAction"

    /** The app's accent (amber, the app icon's), on a notice's icon and the app's name. */
    private const val AMBER = 0xFFFAA40F.toInt()

    /** A notice picture's longest side at most, in pixels: a notification goes to the system whole. */
    private const val PICTURE_SIDE = 512

    /** The unread notices' ids Rust told last ([keepNotices]); null before the first time. */
    private var kept: Set<Long>? = null
    private val noticesLock = Any()

    private const val PREFS = "emudome-notifications"
    private const val ASKED = "permissionAsked"
    private const val PERMISSION_REQUEST = 1952

    /** «Riprova» of a failure, with the game's key: on the UI thread. */
    @JvmStatic
    external fun nativeRetryPush(game: String)

    /** A notice's notification pressed (`action` null) or its button: on the UI thread. */
    @JvmStatic
    external fun nativeNotice(id: Long, action: String?)

    /**
     * The channels, the notification permission (asked at the first start, [askPermission]), and
     * «Riprova» and the notices from the intent that started the activity and from the next ones. Called once, when
     * the WebView reaches Rust.
     */
    @JvmStatic
    fun attach(activity: Activity) {
        try {
            channels(activity)
        } catch (e: RuntimeException) {
            Log.w(TAG, "notification channels not made: $e")
        }
        try {
            askPermission(activity)
        } catch (e: RuntimeException) {
            Log.w(TAG, "notification permission not asked: $e")
        }
        activity.runOnUiThread {
            fromIntent(activity.intent)
            val owner = activity as? ComponentActivity
            if (owner == null) {
                Log.w(TAG, "not a ComponentActivity: «Riprova» only from a cold start")
                return@runOnUiThread
            }
            owner.addOnNewIntentListener(Consumer { intent -> fromIntent(intent) })
        }
    }

    /** «Riprova» or a notice carried by `intent`, told once (the extras are taken off the intent). */
    private fun fromIntent(intent: Intent?) {
        if (intent == null) return
        // Recents relaunches a dead process with the first intent, extras and all: no press again.
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        intent.getStringExtra(EXTRA_RETRY)?.let { game ->
            intent.removeExtra(EXTRA_RETRY)
            Log.i(TAG, "notification: «Riprova» of $game")
            nativeRetryPush(game)
        }
        if (intent.hasExtra(EXTRA_NOTICE)) {
            val id = intent.getLongExtra(EXTRA_NOTICE, 0)
            val action = intent.getStringExtra(EXTRA_NOTICE_ACTION)
            intent.removeExtra(EXTRA_NOTICE)
            intent.removeExtra(EXTRA_NOTICE_ACTION)
            Log.i(TAG, "notification: notice $id pressed")
            nativeNotice(id, action)
        }
    }

    private fun channels(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        val ongoing = NotificationChannel(
            CHANNEL_ONGOING,
            context.getString(R.string.emudome_sync_channel),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = context.getString(R.string.emudome_sync_channel_text)
            setShowBadge(false)
        }
        val failed = NotificationChannel(
            CHANNEL_FAILED,
            context.getString(R.string.emudome_sync_failed_channel),
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
            description = context.getString(R.string.emudome_sync_failed_channel_text)
        }
        val notices = NotificationChannel(
            CHANNEL_NOTICES,
            context.getString(R.string.emudome_notices_channel),
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
            description = context.getString(R.string.emudome_notices_channel_text)
        }
        manager.createNotificationChannels(listOf(ongoing, failed, notices))
    }

    /**
     * The app as the launcher opens it, carrying the `extras` given («Riprova», a notice). `key`
     * tells its PendingIntent apart (all launch intents are equal otherwise): the identifier on
     * Android 10+, else only the request code, its hash.
     */
    private fun openApp(context: Context, key: String, extras: Intent.() -> Unit = {}): PendingIntent? {
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        // Not setData: SystemBridge reads an intent's data as a game.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) launch.identifier = key
        launch.extras()
        return PendingIntent.getActivity(
            context,
            key.hashCode(),
            launch,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    /** The ongoing notification: `title` (null: the channel's name), `done` of `total` bytes (0 of 0: not known yet). */
    fun ongoingNotification(context: Context, title: String?, done: Long, total: Long): Notification {
        val builder = Notification.Builder(context, CHANNEL_ONGOING)
            .setSmallIcon(android.R.drawable.stat_sys_upload)
            .setContentTitle(title ?: context.getString(R.string.emudome_sync_channel))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_PROGRESS)
            .setContentIntent(openApp(context, "ongoing"))
        if (total > 0) {
            val percent = (done.coerceIn(0L, total) * 100L / total).toInt()
            builder.setProgress(100, percent, false)
        } else {
            builder.setProgress(0, 0, true)
        }
        return builder.build()
    }

    /**
     * Shows the ongoing notification of a push, or updates it: the first one starts [SyncService]
     * (which keeps the process alive meanwhile), the next ones replace its notification.
     *
     * Returns whether the service holds the process (running, or asked and on its way); `false`
     * when the system refused it. Android 12+ refuses a foreground service started from the
     * background (ForegroundServiceStartNotAllowedException), so Rust asks as early as it can,
     * while the app is still in front or just leaving it. A refusal is not an error: the push goes
     * on without the service, and Rust relies on the game's pending entry (`sync/state.json`) if
     * the process is ended meanwhile. Asked again at the next progress step, which can succeed
     * once the app is back in front.
     */
    @JvmStatic
    fun ongoing(context: Context, title: String?, done: Long, total: Long): Boolean {
        return try {
            if (SyncService.running) {
                context.getSystemService(NotificationManager::class.java)
                    ?.notify(ONGOING_ID, ongoingNotification(context, title, done, total))
            } else {
                SyncService.start(context, title, done, total)
            }
            true
        } catch (e: RuntimeException) {
            Log.w(TAG, "notification: the ongoing push not shown, no foreground service: $e")
            false
        }
    }

    /** No push runs any more: the service stops and its notification goes. */
    @JvmStatic
    fun endOngoing(context: Context) {
        try {
            SyncService.stop(context)
        } catch (e: RuntimeException) {
            Log.w(TAG, "notification: the ongoing push not ended: $e")
        }
    }

    /** A failed push's notification for `game` (replacing its earlier one). */
    @JvmStatic
    fun failed(context: Context, game: String, title: String, text: String, retry: String) {
        try {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            val notification = Notification.Builder(context, CHANNEL_FAILED)
                .setSmallIcon(android.R.drawable.stat_notify_error)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(Notification.BigTextStyle().bigText(text))
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_ERROR)
                .setContentIntent(openApp(context, "failed:$game"))
                .addAction(
                    Notification.Action.Builder(
                        null,
                        retry,
                        openApp(context, "retry:$game") { putExtra(EXTRA_RETRY, game) },
                    ).build(),
                )
                .build()
            manager.notify(game, FAILED_ID, notification)
            Log.i(TAG, "notification shown: push failed of $game")
        } catch (e: RuntimeException) {
            Log.w(TAG, "notification: push failed of $game not shown: $e")
        }
    }

    /** Takes the failure notification of `game` away, if it is there. */
    @JvmStatic
    fun clearFailed(context: Context, game: String) {
        try {
            context.getSystemService(NotificationManager::class.java)?.cancel(game, FAILED_ID)
        } catch (e: RuntimeException) {
            Log.w(TAG, "notification: push failed of $game not removed: $e")
        }
    }

    /**
     * A notice's notification (replacing its earlier one): `game` its game's name, `action` and
     * `actionLabel` its button (both or none), `picture` an image file (the cover, else the latest
     * screenshot). Not shown when Rust has meanwhile told the notice is no longer unread
     * ([keepNotices]): the picture takes a moment to read.
     */
    @JvmStatic
    fun notice(
        context: Context,
        id: Long,
        title: String,
        text: String,
        game: String?,
        action: String?,
        actionLabel: String?,
        picture: String?,
    ) {
        try {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            val bitmap = picture?.let { readPicture(it) }
            val builder = Notification.Builder(context, CHANNEL_NOTICES)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setColor(AMBER)
                .setContentTitle(title)
                .setContentText(text)
                .setSubText(game)
                .setAutoCancel(true)
                .setContentIntent(openApp(context, "notice:$id") { putExtra(EXTRA_NOTICE, id) })
            if (bitmap != null) {
                builder.setLargeIcon(bitmap).setStyle(
                    Notification.BigPictureStyle()
                        .bigPicture(bitmap)
                        .bigLargeIcon(null as Bitmap?)
                        .setSummaryText(text),
                )
            } else {
                builder.setStyle(Notification.BigTextStyle().bigText(text))
            }
            if (action != null && actionLabel != null) {
                val pressed = openApp(context, "notice:$id:$action") {
                    putExtra(EXTRA_NOTICE, id)
                    putExtra(EXTRA_NOTICE_ACTION, action)
                }
                builder.addAction(Notification.Action.Builder(null, actionLabel, pressed).build())
            }
            synchronized(noticesLock) {
                if (kept?.contains(id) == false) {
                    Log.i(TAG, "notification: notice $id not shown, no longer unread")
                    return
                }
                manager.notify(id.toString(), NOTICE_ID, builder.build())
            }
            Log.i(TAG, "notification shown: notice $id")
        } catch (e: RuntimeException) {
            Log.w(TAG, "notification: notice $id not shown: $e")
        }
    }

    /**
     * Takes away the notices' notifications whose id is not in `unread` (read, removed, settled),
     * those of an earlier run too.
     */
    @JvmStatic
    fun keepNotices(context: Context, unread: LongArray) {
        try {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            synchronized(noticesLock) {
                val keep = unread.toSet()
                kept = keep
                for (shown in manager.activeNotifications) {
                    if (shown.id == NOTICE_ID && shown.tag?.toLongOrNull() !in keep) {
                        manager.cancel(shown.tag, NOTICE_ID)
                    }
                }
            }
        } catch (e: RuntimeException) {
            Log.w(TAG, "notification: notices not removed: $e")
        }
    }

    /** An image file, halved until its longest side is at most [PICTURE_SIDE]; null (logged) when unreadable. */
    private fun readPicture(path: String): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, bounds)
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > PICTURE_SIDE) sample *= 2
        val bitmap = BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = sample })
        if (bitmap == null) Log.w(TAG, "notification: picture not read: $path")
        return bitmap
    }

    /**
     * Asks `POST_NOTIFICATIONS` on Android 13+, once ever (the answer, whatever it is, is the
     * user's: asked again only from the system's settings). Before 13, or given, nothing.
     */
    private fun askPermission(activity: Activity) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val prefs = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (prefs.getBoolean(ASKED, false)) return
        if (activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            return
        }
        prefs.edit().putBoolean(ASKED, true).apply()
        activity.runOnUiThread {
            activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), PERMISSION_REQUEST)
        }
    }
}
