package it.domehub.emudome.platform

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResult
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Scope
import com.google.android.gms.tasks.Tasks
import java.security.KeyStore
import java.util.concurrent.TimeUnit

/**
 * Google Drive sign-in on Android (Trello #137): Google Identity Services' `AuthorizationClient`
 * (Google Play Services) hands out access tokens for the `drive.file` scope. No refresh token, no
 * browser, no client id in the app: Play Services matches the package and its signing certificate
 * to the Android OAuth client of EmuDome's Cloud project.
 *
 * Rust (crates/emudome-platform/src/cloud.rs) registers [nativeCloudAuthorized] and calls every
 * method from its own threads; [authorize] answers through that native method, the others return.
 * No token is ever logged or stored here: only whether a grant was given ([grantKept]).
 */
object CloudBridge {
    private const val TAG = "EmuDome"

    /** [nativeCloudAuthorized]'s codes, read by `cloud.rs` (`imp_flow::answer`). */
    const val OK = 0
    const val CANCELLED = 1
    const val NEEDS_CONSENT = 2
    const val UNAVAILABLE = 3
    const val FAILED = 4

    // `network`'s answer codes (`Network::from_code` in cloud.rs).
    private const val NETWORK_NONE = 0
    private const val NETWORK_UNMETERED = 1
    private const val NETWORK_METERED = 2

    private const val DRIVE_FILE = "https://www.googleapis.com/auth/drive.file"
    private const val CONSENT_KEY = "emudome-cloud-consent"
    private const val PREFS = "emudome-cloud"
    private const val GRANT_KEPT = "grantKept"

    /** The consent screen's launcher while it is shown (one at a time, UI thread only). */
    private var consent: ActivityResultLauncher<IntentSenderRequest>? = null

    /**
     * An authorization's answer: `request` as [authorize] got it, a code above, the access token
     * (only with [OK]) and a technical detail (with [UNAVAILABLE] and [FAILED]). Any thread.
     */
    @JvmStatic
    external fun nativeCloudAuthorized(request: Long, code: Int, token: String?, detail: String?)

    /**
     * Asks Play Services for an access token for `drive.file`. A grant given before answers at once
     * without showing anything; otherwise, when `interactive`, the system's consent is shown
     * (account choice and the scope), else the answer is [NEEDS_CONSENT]. Called from any thread,
     * never blocks it: the answer comes through [nativeCloudAuthorized].
     */
    @JvmStatic
    fun authorize(activity: Activity, interactive: Boolean, request: Long) {
        try {
            val availability = GoogleApiAvailability.getInstance()
            val status = availability.isGooglePlayServicesAvailable(activity)
            if (status != ConnectionResult.SUCCESS) {
                Log.w(TAG, "cloud authorize #$request: Google Play Services not usable ($status)")
                nativeCloudAuthorized(
                    request,
                    UNAVAILABLE,
                    null,
                    "Google Play Services: ${availability.getErrorString(status)} ($status)",
                )
                return
            }
            val authorization = AuthorizationRequest.builder()
                .setRequestedScopes(listOf(Scope(DRIVE_FILE)))
                .build()
            Identity.getAuthorizationClient(activity).authorize(authorization)
                .addOnSuccessListener { result ->
                    when {
                        !result.hasResolution() -> answerToken(request, result)
                        interactive -> showConsent(activity, result, request)
                        else -> {
                            Log.i(TAG, "cloud authorize #$request: consent needed, not interactive")
                            nativeCloudAuthorized(request, NEEDS_CONSENT, null, null)
                        }
                    }
                }
                .addOnFailureListener { e -> answerFailure(request, e) }
        } catch (e: Exception) {
            answerFailure(request, e)
        }
    }

    /** Shows the consent the authorization asked for, then reads its result. UI thread. */
    private fun showConsent(activity: Activity, result: AuthorizationResult, request: Long) {
        val owner = activity as? ComponentActivity
        val pending = result.pendingIntent
        if (owner == null || pending == null) {
            nativeCloudAuthorized(request, FAILED, null, "no consent screen (activity or intent missing)")
            return
        }
        activity.runOnUiThread {
            try {
                // A consent still shown belongs to an older request, which Rust already let go.
                consent?.unregister()
                // Registered without a lifecycle owner and unregistered by hand, like the pickers
                // (SystemBridge.showPicker): the activity is not recreated on rotation.
                val launcher = owner.activityResultRegistry.register(
                    CONSENT_KEY,
                    ActivityResultContracts.StartIntentSenderForResult(),
                ) { answer ->
                    consent?.unregister()
                    consent = null
                    consentAnswered(activity, request, answer)
                }
                consent = launcher
                Log.i(TAG, "cloud authorize #$request: consent shown")
                launcher.launch(IntentSenderRequest.Builder(pending.intentSender).build())
            } catch (e: Exception) {
                answerFailure(request, e)
            }
        }
    }

    private fun consentAnswered(activity: Activity, request: Long, answer: ActivityResult) {
        val data = answer.data
        if (data == null) {
            Log.i(TAG, "cloud authorize #$request: consent closed (result ${answer.resultCode})")
            nativeCloudAuthorized(request, CANCELLED, null, null)
            return
        }
        try {
            val result = Identity.getAuthorizationClient(activity).getAuthorizationResultFromIntent(data)
            answerToken(request, result)
        } catch (e: ApiException) {
            // Only the user closing or refusing the consent is CANCELLED. Google refusing the
            // request comes back with RESULT_CANCELED too (status 8, INTERNAL_ERROR, when the
            // package and its signing SHA-1 are not registered for the OAuth client): FAILED with
            // its status as the detail (logged, never shown), so the user is not told they
            // refused something they never saw.
            if (e.statusCode == CommonStatusCodes.CANCELED) {
                Log.i(TAG, "cloud authorize #$request: consent refused (result ${answer.resultCode})")
                nativeCloudAuthorized(request, CANCELLED, null, null)
            } else {
                val status = CommonStatusCodes.getStatusCodeString(e.statusCode)
                val detail = "$status (${e.statusCode}): ${e.message}"
                Log.w(TAG, "cloud authorize #$request: consent failed (result ${answer.resultCode}), $detail")
                nativeCloudAuthorized(request, FAILED, null, detail)
            }
        } catch (e: Exception) {
            answerFailure(request, e)
        }
    }

    private fun answerToken(request: Long, result: AuthorizationResult) {
        val token = result.accessToken
        if (token.isNullOrEmpty()) {
            nativeCloudAuthorized(request, FAILED, null, "authorized without an access token")
        } else {
            Log.i(TAG, "cloud authorize #$request: token received")
            nativeCloudAuthorized(request, OK, token, null)
        }
    }

    private fun answerFailure(request: Long, e: Exception) {
        val code = if (e is ApiException) {
            when (e.statusCode) {
                CommonStatusCodes.CANCELED -> CANCELLED
                CommonStatusCodes.SIGN_IN_REQUIRED, CommonStatusCodes.RESOLUTION_REQUIRED -> NEEDS_CONSENT
                // Play Services missing, too old, disabled or not genuine (ConnectionResult's codes
                // as an ApiException carries them; ConnectionResult.API_UNAVAILABLE is 16, which
                // is CANCELED here, so it is left out).
                CommonStatusCodes.API_NOT_CONNECTED,
                ConnectionResult.SERVICE_MISSING,
                ConnectionResult.SERVICE_VERSION_UPDATE_REQUIRED,
                ConnectionResult.SERVICE_DISABLED,
                ConnectionResult.SERVICE_INVALID,
                -> UNAVAILABLE
                else -> FAILED
            }
        } else {
            FAILED
        }
        val detail = if (e is ApiException) {
            "${CommonStatusCodes.getStatusCodeString(e.statusCode)} (${e.statusCode}): ${e.message}"
        } else {
            e.toString()
        }
        Log.w(TAG, "cloud authorize #$request: code $code, $detail")
        nativeCloudAuthorized(request, code, null, detail)
    }

    /**
     * Forgets a cached access token Drive refused, so the next [authorize] gets a new one. Blocks
     * (at most 30 s): never on the UI thread. Best effort: a failure is logged only.
     */
    @JvmStatic
    fun clearToken(context: Context, token: String) {
        try {
            val request = ClearTokenRequest.builder().setToken(token).build()
            Tasks.await(Identity.getAuthorizationClient(context).clearToken(request), 30, TimeUnit.SECONDS)
            Log.i(TAG, "cloud token cleared")
        } catch (e: Exception) {
            Log.w(TAG, "cloud token not cleared: ${e.javaClass.name}: ${e.message}")
        }
    }

    /**
     * Opens [url] in the app that handles it (Google Drive's app for a Drive folder, else the
     * browser): «Apri in Google Drive». False when nothing could open it. Any thread.
     */
    @JvmStatic
    fun openUrl(activity: Activity, url: String): Boolean {
        return try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            activity.startActivity(intent)
            true
        } catch (e: Exception) {
            Log.w(TAG, "link not opened: ${e.javaClass.name}: ${e.message}")
            false
        }
    }

    /** Whether a grant was given on this device: a flag in the app's private preferences. */
    @JvmStatic
    fun grantKept(context: Context): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(GRANT_KEPT, false)

    /** Keeps (or forgets) that a grant was given; false when the preferences were not written. */
    @JvmStatic
    fun keepGrant(context: Context, kept: Boolean): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(GRANT_KEPT, kept).commit()

    /**
     * The system's root certificates (DER), for the HTTP client of the sync: `AndroidCAStore`'s
     * `system:` entries only, never certificates the user added (`user:`).
     */
    @JvmStatic
    fun rootCertificates(): Array<ByteArray> {
        val store = KeyStore.getInstance("AndroidCAStore")
        store.load(null)
        return store.aliases().toList()
            .filter { it.startsWith("system:") }
            .mapNotNull { store.getCertificate(it)?.encoded }
            .toTypedArray()
    }

    /**
     * The active network's state as a code (`Network::from_code` in `cloud.rs`): 0 none (no active
     * network, or one that does not reach the internet: airplane mode, Wi-Fi off and no data), 1
     * unmetered (Wi-Fi, wired), 2 metered (mobile data, a metered hotspot). For «Solo con Wi-Fi»
     * (`cloud.swifi`) and for skipping the sync at once with no network. Needs
     * `ACCESS_NETWORK_STATE` (a normal permission).
     */
    @JvmStatic
    fun network(context: Context): Int {
        val manager = context.getSystemService(ConnectivityManager::class.java) ?: return NETWORK_NONE
        val caps = manager.getNetworkCapabilities(manager.activeNetwork) ?: return NETWORK_NONE
        if (!caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) ||
            !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        ) {
            return NETWORK_NONE
        }
        return if (caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)) {
            NETWORK_UNMETERED
        } else {
            NETWORK_METERED
        }
    }

    /** The device's name as the user set it (Android 7.1+), else its maker and model. */
    @JvmStatic
    fun deviceName(context: Context): String {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N_MR1) {
            val name = Settings.Global.getString(context.contentResolver, Settings.Global.DEVICE_NAME)
            if (!name.isNullOrBlank()) return name
        }
        return "${Build.MANUFACTURER} ${Build.MODEL}"
    }
}
