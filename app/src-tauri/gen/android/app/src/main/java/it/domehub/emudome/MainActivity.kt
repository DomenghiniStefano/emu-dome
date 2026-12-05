package it.domehub.emudome

import android.content.Intent
import android.os.Bundle
import android.util.Log
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import it.domehub.emudome.platform.SystemBridge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // The activity's life in logcat (Trello #215: after Google Play's restart the new process
    // ended itself two seconds in; these lines say how the activity was started and ended).
    Log.i(TAG, "activity created (restored ${savedInstanceState != null}, intent ${intent?.action}, flags 0x${Integer.toHexString(intent?.flags ?: 0)})")
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  override fun onNewIntent(intent: Intent) {
    Log.i(TAG, "activity new intent (${intent.action}, flags 0x${Integer.toHexString(intent.flags)})")
    super.onNewIntent(intent)
  }

  override fun onDestroy() {
    Log.i(TAG, "activity destroyed (finishing $isFinishing, changing configurations $isChangingConfigurations)")
    if (isFinishing) SystemBridge.reopenAfterUpdate(this)
    super.onDestroy()
  }

  // No zoom in the WebView, whatever the page says: the touch controls and the native game surface
  // under it are placed at zoom 1 (index.html's viewport says the same; this holds if it changes).
  override fun onWebViewCreate(webView: WebView) {
    webView.settings.setSupportZoom(false)
    webView.settings.builtInZoomControls = false
    webView.settings.displayZoomControls = false
  }

  private companion object {
    const val TAG = "EmuDome"
  }
}
