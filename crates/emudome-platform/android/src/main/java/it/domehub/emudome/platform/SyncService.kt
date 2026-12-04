package it.domehub.emudome.platform

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log

/**
 * The foreground service of the saves going up (Trello #195 step 2): while it runs, the system keeps
 * EmuDome's process alive with the app in the background or the phone locked, and shows its
 * notification ([SyncNotifications.ongoingNotification]). It does no work of its own: the push runs
 * in Rust; this service only holds the process. Started by the first [SyncNotifications.ongoing] of
 * a push, stopped by [SyncNotifications.endOngoing]. Type `dataSync` (the library's manifest).
 */
class SyncService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val title = intent?.getStringExtra(EXTRA_TITLE)
        val done: Long = intent?.getLongExtra(EXTRA_DONE, 0L) ?: 0L
        val total: Long = intent?.getLongExtra(EXTRA_TOTAL, 0L) ?: 0L
        val notification = SyncNotifications.ongoingNotification(this, title, done, total)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    SyncNotifications.ONGOING_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
                )
            } else {
                startForeground(SyncNotifications.ONGOING_ID, notification)
            }
            running = true
        } catch (e: RuntimeException) {
            Log.w(TAG, "sync service not in the foreground: $e")
            stopSelf()
        }
        starting = false
        // The push ended while the service was starting: it goes now that it is in the
        // foreground (stopping it before would end the app, see [stop]).
        if (!wanted) {
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
        // Not started again by the system if it ends the process: the push it held is gone with it,
        // and stays pending for the next start.
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        running = false
        super.onDestroy()
    }

    /**
     * Android 15+ ends a `dataSync` service that ran for its daily allowance (6 h): never reached by
     * a push of saves, stopped here as the system asks.
     */
    override fun onTimeout(startId: Int, fgsType: Int) {
        Log.w(TAG, "sync service: the system's time for data sync is over")
        stopSelf()
    }

    companion object {
        private const val TAG = "EmuDome"
        private const val EXTRA_TITLE = "title"
        private const val EXTRA_DONE = "done"
        private const val EXTRA_TOTAL = "total"

        /** Whether the service is in the foreground now (its notification can be updated directly). */
        @Volatile
        var running = false
            private set

        /** A push wants the service (set by [start], cleared by [stop]). */
        @Volatile
        private var wanted = false

        /** Asked to start, not yet in [onStartCommand]. */
        @Volatile
        private var starting = false

        fun start(context: Context, title: String?, done: Long, total: Long) {
            val intent = Intent(context, SyncService::class.java)
                .putExtra(EXTRA_TITLE, title)
                .putExtra(EXTRA_DONE, done)
                .putExtra(EXTRA_TOTAL, total)
            wanted = true
            starting = true
            try {
                context.startForegroundService(intent)
            } catch (e: RuntimeException) {
                starting = false
                throw e
            }
        }

        /**
         * No push wants the service any more. One asked to start but not yet in the foreground is
         * not stopped here: Android ends an app whose service started with
         * `startForegroundService` goes before calling `startForeground`. It stops itself in
         * [onStartCommand] instead.
         */
        fun stop(context: Context) {
            wanted = false
            if (!starting) context.stopService(Intent(context, SyncService::class.java))
        }
    }
}
