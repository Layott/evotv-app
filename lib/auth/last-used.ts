/** The method this handset signed in with last. Only the method name. */
import AsyncStorage from "@react-native-async-storage/async-storage";

export type SignInMethod = "google" | "email";

const KEY = "evotv.lastSignInMethod";

export async function getLastSignInMethod(): Promise<SignInMethod | null> {
  try {
    const value = await AsyncStorage.getItem(KEY);
    return value === "google" || value === "email" ? value : null;
  } catch {
    return null;
  }
}

export async function setLastSignInMethod(method: SignInMethod): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, method);
  } catch {
    // A missing badge is not worth failing a sign-in over.
  }
}
