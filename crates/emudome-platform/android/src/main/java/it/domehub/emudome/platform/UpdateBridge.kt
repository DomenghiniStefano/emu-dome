package it.domehub.emudome.platform

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.tasks.TaskCompletionSource
import com.google.android.gms.tasks.Tasks
import com.google.android.play.core.appupdate.AppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallException
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit

/**
 * EmuDome updating itself on Android (Trello #209): Google Play's In-App Updates, flexible flow
 * (`com.google.android.play:app-update`, allowed by the additional permission in README.md
 * «License»). The user's «Aggiorna l'app» opens EmuDome's page in the Play Store ([openStore],
 * Trello #215); the flexible flow ([download], Play's sheet, then the download in the background)
 * and [complete] stay for a download accepted in an older version and for a phone where no app
 * opens the page.
 *
 * Rust (crates/emudome-platform/src/updater.rs) calls every method from its updater thread and
 * waits: each one blocks and must never run on the UI thread. The answers are Play's own numbers,
 * read in `play_update.rs` (tested there); Play's messages go to logcat here, its codes to the
 * Rust log.
 */
object UpdateBridge {
    private const val TAG = "EmuDome"

    /** Not one of Play's `InstallErrorCode`s: another exception, or no answer in time. */
    const val OTHER_FAILURE = -1000L

    /** [download]'s outcomes, read by `play_update.rs`. */
    const val DOWNLOADED = 0L
    const val DECLINED = 1L
    const val FAILED = 2L
    const val NONE = 3L

    /** Play's answer about the update. */
    private const val CHECK_TIMEOUT_S = 60L

    /** The user deciding on Play's sheet. */
    private const val CONSENT_TIMEOUT_MIN = 30L

    /** The download in the background (a slow network, a large APK). */
    private const val DOWNLOAD_TIMEOUT_MIN = 120L

    /** Play asked to install: the app restarts before this, normally. */
    private const val COMPLETE_TIMEOUT_S = 60L

    private val FLEXIBLE: AppUpdateOptions = AppUpdateOptions.defaultOptions(AppUpdateType.FLEXIBLE)
    private val IMMEDIATE: AppUpdateOptions = AppUpdateOptions.defaultOptions(AppUpdateType.IMMEDIATE)

    @Volatile
    private var manager: AppUpdateManager? = null

    /** One manager for the app's life: the listener and the flow must use the same one. */
    private fun managerFor(context: Context): AppUpdateManager =
        manager ?: synchronized(this) {
            manager ?: AppUpdateManagerFactory.create(context.applicationContext).also { manager = it }
        }

    private fun info(manager: AppUpdateManager): AppUpdateInfo =
        Tasks.await(manager.appUpdateInfo, CHECK_TIMEOUT_S, TimeUnit.SECONDS)

    /**
     * Whether Google Play has a newer version: `[error, updateAvailability, installStatus,
     * availableVersionCode, flexibleAllowed (0 / 1)]`, `error` 0 or Play's `InstallErrorCode`
     * (`ERROR_APP_NOT_OWNED` when the app was not installed from Play) or [OTHER_FAILURE].
     */
    @JvmStatic
    fun check(activity: Activity): LongArray {
        return try {
            val info = info(managerFor(activity))
            val flexible = if (info.isUpdateTypeAllowed(FLEXIBLE)) 1L else 0L
            Log.i(
                TAG,
                "update check: availability ${info.updateAvailability()}, status ${info.installStatus()}, " +
                    "version code ${info.availableVersionCode()}, flexible $flexible",
            )
            longArrayOf(
                0L,
                info.updateAvailability().toLong(),
                info.installStatus().toLong(),
                info.availableVersionCode().toLong(),
                flexible,
            )
        } catch (e: Exception) {
            longArrayOf(errorOf("update check", e), 0L, 0L, 0L, 0L)
        }
    }

    /**
     * Downloads the new version through Play's flexible flow and waits for the end:
     * `[error, outcome, installErrorCode]`, `outcome` [DOWNLOADED], [DECLINED] (the user said no
     * on Play's sheet, or stopped the download), [FAILED] (with Play's `installErrorCode`) or
     * [NONE] (Play offers no flexible update any more). A download already under way (accepted in
     * an earlier run) is waited for without asking again.
     */
    @JvmStatic
    fun download(activity: Activity): LongArray {
        val manager = managerFor(activity)
        val finished = TaskCompletionSource<LongArray>()
        // Registered before anything starts, so no change of state is missed.
        val listener = InstallStateUpdatedListener { state ->
            when (state.installStatus()) {
                InstallStatus.DOWNLOADED -> finished.trySetResult(longArrayOf(0L, DOWNLOADED, 0L))
                InstallStatus.FAILED ->
                    finished.trySetResult(longArrayOf(0L, FAILED, state.installErrorCode().toLong()))
                InstallStatus.CANCELED -> finished.trySetResult(longArrayOf(0L, DECLINED, 0L))
                else -> {}
            }
        }
        return try {
            manager.registerListener(listener)
            val info = info(manager)
            when (info.installStatus()) {
                InstallStatus.DOWNLOADED -> return longArrayOf(0L, DOWNLOADED, 0L)
                InstallStatus.PENDING, InstallStatus.DOWNLOADING -> {
                    Log.i(TAG, "update download: already under way, waiting for it")
                    return Tasks.await(finished.task, DOWNLOAD_TIMEOUT_MIN, TimeUnit.MINUTES)
                }
                else -> {}
            }
            if (info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE ||
                !info.isUpdateTypeAllowed(FLEXIBLE)
            ) {
                Log.i(TAG, "update download: no flexible update offered (availability ${info.updateAvailability()})")
                return longArrayOf(0L, NONE, 0L)
            }
            val consent = TaskCompletionSource<Int>()
            activity.runOnUiThread {
                try {
                    manager.startUpdateFlow(info, activity, FLEXIBLE)
                        .addOnSuccessListener { consent.trySetResult(it) }
                        .addOnFailureListener { consent.trySetException(it) }
                } catch (e: Exception) {
                    consent.trySetException(e)
                }
            }
            val answer = Tasks.await(consent.task, CONSENT_TIMEOUT_MIN, TimeUnit.MINUTES)
            when (answer) {
                Activity.RESULT_OK -> {
                    Log.i(TAG, "update download: accepted, downloading")
                    Tasks.await(finished.task, DOWNLOAD_TIMEOUT_MIN, TimeUnit.MINUTES)
                }
                Activity.RESULT_CANCELED -> {
                    Log.i(TAG, "update download: declined on Play's sheet")
                    longArrayOf(0L, DECLINED, 0L)
                }
                else -> {
                    // ActivityResult.RESULT_IN_APP_UPDATE_FAILED (1): Play's flow failed.
                    Log.w(TAG, "update download: Play's flow ended with result $answer")
                    longArrayOf(0L, FAILED, 0L)
                }
            }
        } catch (e: Exception) {
            longArrayOf(errorOf("update download", e), FAILED, 0L)
        } finally {
            manager.unregisterListener(listener)
        }
    }

    /**
     * Opens EmuDome's page in Google Play, where the user taps «Aggiorna» (Trello #215: an update
     * installed while EmuDome is in front ends the app with no window on some phones; from the
     * store's page EmuDome is in the background while Play installs). True when a page opened.
     */
    @JvmStatic
    fun openStore(activity: Activity): Boolean {
        val pkg = activity.packageName
        val store = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$pkg"))
        val web = Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$pkg"))
        return try {
            activity.startActivity(store)
            true
        } catch (e: ActivityNotFoundException) {
            Log.w(TAG, "no Play Store app for market://: ${e.message}; opening the web page")
            try {
                activity.startActivity(web)
                true
            } catch (e2: ActivityNotFoundException) {
                Log.w(TAG, "no app opens the Play page: ${e2.message}")
                false
            }
        }
    }

    /**
     * Installs the downloaded version: Play restarts the app (this normally never returns). 0
     * when Play was asked, else Play's `InstallErrorCode` or [OTHER_FAILURE].
     */
    @JvmStatic
    fun complete(activity: Activity): Long {
        // Play's immediate flow (Trello #215): Play shows its own full-screen install and restarts
        // the app itself. A restart asked by `completeUpdate()` from our process ends with no window
        // on some phones, so that call is only the fallback where the immediate flow is not offered.
        return try {
            val manager = managerFor(activity)
            val info = info(manager)
            if (!info.isUpdateTypeAllowed(IMMEDIATE)) {
                Log.i(TAG, "update complete: no immediate update offered, completeUpdate()")
                Tasks.await(manager.completeUpdate(), COMPLETE_TIMEOUT_S, TimeUnit.SECONDS)
                return 0L
            }
            Log.i(TAG, "update complete: Google Play's full-screen install, Play restarts the app")
            val answer = TaskCompletionSource<Int>()
            activity.runOnUiThread {
                try {
                    manager.startUpdateFlow(info, activity, IMMEDIATE)
                        .addOnSuccessListener { answer.trySetResult(it) }
                        .addOnFailureListener { answer.trySetException(it) }
                } catch (e: Exception) {
                    answer.trySetException(e)
                }
            }
            when (Tasks.await(answer.task, DOWNLOAD_TIMEOUT_MIN, TimeUnit.MINUTES)) {
                Activity.RESULT_OK -> 0L
                else -> {
                    Log.w(TAG, "update complete: Play's full-screen install was not finished")
                    OTHER_FAILURE
                }
            }
        } catch (e: Exception) {
            errorOf("update complete", e)
        }
    }

    /** Play's `InstallErrorCode` of a failure, logged with its message; [OTHER_FAILURE] otherwise. */
    private fun errorOf(step: String, e: Exception): Long {
        val cause = if (e is ExecutionException) e.cause ?: e else e
        return when (cause) {
            is InstallException -> {
                Log.w(TAG, "$step: Google Play error ${cause.errorCode}: ${cause.message}")
                cause.errorCode.toLong()
            }
            is ApiException -> {
                Log.w(TAG, "$step: Google Play status ${cause.statusCode}: ${cause.message}")
                OTHER_FAILURE
            }
            else -> {
                Log.w(TAG, "$step: ${cause.javaClass.name}: ${cause.message}")
                OTHER_FAILURE
            }
        }
    }
}
