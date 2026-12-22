package com.mediaflow.mobile

import android.content.Intent
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.ReactApplication
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.mediaflow.mobile.engine.MediaFlowEngineModule
import com.mediaflow.mobile.engine.SharedIntentHolder
import expo.modules.ReactActivityDelegateWrapper

class MainActivity : ReactActivity() {

  // Must match the name JS registers: expo's registerRootComponent() registers "main".
  override fun getMainComponentName(): String = "main"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      ReactActivityDelegateWrapper(
          this,
          BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
          object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {},
      )

  override fun onCreate(savedInstanceState: Bundle?) {
    // null: don't restore stale view state after process death (React re-renders everything).
    super.onCreate(null)
    handleShareIntent(intent, notify = false)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    handleShareIntent(intent, notify = true)
  }

  /** Accepts links shared from other apps (YouTube, TikTok, browser → Share → MediaFlow). */
  private fun handleShareIntent(intent: Intent?, notify: Boolean) {
    if (intent?.action != Intent.ACTION_SEND || intent.type?.startsWith("text/") != true) return
    SharedIntentHolder.offer(intent.getStringExtra(Intent.EXTRA_TEXT))
    if (notify) {
      (application as ReactApplication).reactHost?.currentReactContext
          ?.emitDeviceEvent(MediaFlowEngineModule.EVENT_SHARE, null)
    }
  }
}
