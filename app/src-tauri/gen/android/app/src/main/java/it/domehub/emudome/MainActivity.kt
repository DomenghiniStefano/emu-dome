package it.domehub.emudome

import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import android.view.View
import android.view.ViewTreeObserver
import android.view.animation.PathInterpolator
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var webView: WebView? = null
  private var pagePainted = false
  private var paintAsked = false
  private val createdAt = SystemClock.uptimeMillis()

  override fun onCreate(savedInstanceState: Bundle?) {
    // The activity's life in logcat (Trello #215: after Google Play's restart the new process
    // ended itself two seconds in; these lines say how the activity was started and ended).
    Log.i(TAG, "activity created (restored ${savedInstanceState != null}, intent ${intent?.action}, flags 0x${Integer.toHexString(intent?.flags ?: 0)})")
    // Transparent bars with no scrim, whatever the system's dark mode: the page draws under them
    // (the `safe-*` tokens) and says which icons its ground needs (SystemBridge.setLightBars).
    // Light icons until then, for the startup splash's graphite.
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
      navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
    )
    super.onCreate(savedInstanceState)
    holdFirstDrawUntilPagePainted()
    raiseSplashIconOnExit()
  }

  override fun onNewIntent(intent: Intent) {
    Log.i(TAG, "activity new intent (${intent.action}, flags 0x${Integer.toHexString(intent.flags)})")
    super.onNewIntent(intent)
  }

  override fun onDestroy() {
    Log.i(TAG, "activity destroyed (finishing $isFinishing, changing configurations $isChangingConfigurations)")
    super.onDestroy()
  }

  // No zoom in the WebView, whatever the page says: the touch controls and the native game surface
  // under it are placed at zoom 1 (index.html's viewport says the same; this holds if it changes).
  override fun onWebViewCreate(webView: WebView) {
    this.webView = webView
    webView.settings.setSupportZoom(false)
    webView.settings.builtInZoomControls = false
    webView.settings.displayZoomControls = false
  }

  // The window draws nothing until the WebView has painted the page (its splash, index.html), so
  // the system splash (Android 12+) or the window's graphite (older) hands over to the page's first
  // frame with no empty WebView between them. A skipped draw asks again at the next frame, so the
  // check runs once per frame; after HOLD_MAX_MS the window draws whatever it has.
  private fun holdFirstDrawUntilPagePainted() {
    val content = findViewById<View>(android.R.id.content)
    content.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
      override fun onPreDraw(): Boolean {
        if (!pagePainted && SystemClock.uptimeMillis() - createdAt < HOLD_MAX_MS) {
          askWhenPainted(content)
          return false
        }
        if (!pagePainted) Log.i(TAG, "startup: the page did not paint in $HOLD_MAX_MS ms, the window draws anyway")
        content.viewTreeObserver.removeOnPreDrawListener(this)
        return true
      }
    })
  }

  // Once the page has loaded, the WebView says when that state is ready to draw.
  private fun askWhenPainted(content: View) {
    val view = webView ?: return
    val url = view.url
    if (paintAsked || view.progress < 100 || url == null || url == "about:blank") return
    paintAsked = true
    view.postVisualStateCallback(0, object : WebView.VisualStateCallback() {
      override fun onComplete(requestId: Long) {
        pagePainted = true
        content.invalidate()
      }
    })
  }

  // The system splash's icon is Domì asleep centred on the window; the page draws him higher, by half
  // the line of the name under his stage (onboarding.css `ed-splash--p`). As the system splash
  // leaves, the icon rises there, then the page is uncovered with Domì where the icon ended.
  private fun raiseSplashIconOnExit() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
    splashScreen.setOnExitAnimationListener { splash ->
      val icon = splash.iconView
      if (icon == null) {
        splash.remove()
      } else {
        icon.animate()
          .translationY(-SPLASH_RISE_DP * resources.displayMetrics.density)
          .setDuration(RISE_MS)
          .setInterpolator(PathInterpolator(0.23f, 1f, 0.32f, 1f))
          .withEndAction { splash.remove() }
          .start()
      }
    }
  }

  private companion object {
    const val TAG = "EmuDome"
    /** The longest the first draw waits for the page. */
    const val HOLD_MAX_MS = 2500L
    /** Half the name's line under the 200 px stage (52.63 x 1.2) less its 8 px rise into it. */
    const val SPLASH_RISE_DP = 27.58f
    /** `duration-panel` with the Kit's `ease-out` (tokens/motion.css). */
    const val RISE_MS = 250L
  }
}
