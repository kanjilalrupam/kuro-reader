const { withMainActivity } = require("expo/config-plugins");

const block = `
  // KuroReader adaptive refresh
  private var requestedHz = 0f
  private val releaseRefresh = Runnable {
    if (requestedHz != 0f) {
      val params = window.attributes
      if (params.preferredRefreshRate == requestedHz) {
        params.preferredRefreshRate = 0f
        window.attributes = params
      }
      requestedHz = 0f
    }
  }

  private fun requestSmoothScrolling() {
    val display = window.decorView.display ?: return
    val params = window.attributes
    if (params.preferredRefreshRate != 0f || params.preferredDisplayModeId != 0) return
    val current = display.mode
    val peak = display.supportedModes.filter {
      it.physicalWidth == current.physicalWidth && it.physicalHeight == current.physicalHeight
    }.maxOfOrNull { it.refreshRate } ?: return
    if (peak <= 61f || getSystemService(android.os.PowerManager::class.java)?.isPowerSaveMode == true) return
    requestedHz = peak
    params.preferredRefreshRate = peak
    window.attributes = params
  }

  override fun dispatchTouchEvent(event: android.view.MotionEvent): Boolean {
    when (event.actionMasked) {
      android.view.MotionEvent.ACTION_DOWN -> {
        window.decorView.removeCallbacks(releaseRefresh)
        if (requestedHz == 0f) requestSmoothScrolling()
      }
      android.view.MotionEvent.ACTION_UP, android.view.MotionEvent.ACTION_CANCEL ->
        if (requestedHz != 0f) window.decorView.postDelayed(releaseRefresh, 1800L)
    }
    return super.dispatchTouchEvent(event)
  }

  override fun onPause() {
    window.decorView.removeCallbacks(releaseRefresh)
    releaseRefresh.run()
    super.onPause()
  }
  // End KuroReader adaptive refresh
`;

function transform(source) {
  const anchor = "class MainActivity : ReactActivity() {";
  if (!source.includes(anchor)) throw Error("Expected Expo Kotlin MainActivity");
  const clean = source.replace(/\r?\n  \/\/ KuroReader adaptive refresh[\s\S]*?\/\/ End KuroReader adaptive refresh\r?\n/, "");
  return clean.replace(anchor, anchor + block);
}

module.exports = config => withMainActivity(config, mod => {
  mod.modResults.contents = transform(mod.modResults.contents);
  return mod;
});
module.exports.transform = transform;
