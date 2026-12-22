import { Redirect } from "expo-router";

/**
 * Old links land on the sign-in screen, whose code step is the one place a code
 * is entered, reached with the password.
 */
export default function VerifyEmailScreen() {
  return <Redirect href="/(auth)/login" />;
}
