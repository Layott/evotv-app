import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

/**
 * No screenshots or screen recording anywhere in the app (owner, 22 December 2026: "Everywhere").
 *
 * Android: the window is marked secure, so both come out black. iOS: a recording is covered by the module while the
 * screen is being captured; iOS does not let an app stop a screenshot.
 *
 * The module is native, so a build made before it was added does not have it. An over-the-air update reaches those
 * builds too: ask first, and only then load the package, which throws on import without its native half.
 */
export function blockScreenCapture(): void {
  if (Platform.OS === "web" || !requireOptionalNativeModule("ExpoScreenCapture")) return;
  const capture = require("expo-screen-capture") as typeof import("expo-screen-capture");
  void capture.preventScreenCaptureAsync().catch(() => {});
}
