/**
 * Android: every window of the app refuses screenshots and screen recording (FLAG_SECURE).
 *
 * The JavaScript block in `lib/security/screen-capture.ts` covers only the window it is called from. expo-video
 * opens fullscreen in a second Activity, which would stay recordable, so the flag is also set as each Activity is
 * created. Native, so it arrives with a new build, not with an over-the-air update.
 */
const { withMainApplication } = require("@expo/config-plugins");

const MARK = "FLAG_SECURE";
const ANCHOR = "super.onCreate()";

const BLOCK = `super.onCreate()
    // No screenshots or recording, on every screen including the fullscreen player.
    registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
      override fun onActivityCreated(activity: android.app.Activity, savedInstanceState: android.os.Bundle?) {
        activity.window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
      }
      override fun onActivityStarted(activity: android.app.Activity) {}
      override fun onActivityResumed(activity: android.app.Activity) {}
      override fun onActivityPaused(activity: android.app.Activity) {}
      override fun onActivityStopped(activity: android.app.Activity) {}
      override fun onActivitySaveInstanceState(activity: android.app.Activity, outState: android.os.Bundle) {}
      override fun onActivityDestroyed(activity: android.app.Activity) {}
    })`;

function addSecureFlag(contents) {
  if (contents.includes(MARK)) return contents;
  if (!contents.includes(ANCHOR)) {
    // A build that silently shipped without the block would look protected and not be.
    throw new Error("with-secure-screen: MainApplication has no super.onCreate() to attach to");
  }
  return contents.replace(ANCHOR, BLOCK);
}

module.exports = function withSecureScreen(config) {
  return withMainApplication(config, (cfg) => {
    cfg.modResults.contents = addSecureFlag(cfg.modResults.contents);
    return cfg;
  });
};
module.exports.addSecureFlag = addSecureFlag;
