/** The one place a refusal code from sign-in or sign-up becomes a sentence. */
import { ApiError } from "@/lib/api/_client";

const BOT = "We could not confirm you are a person. Try again.";
const EXISTS = "That email already has an account. Go back and sign in.";
const GOOGLE = "Google sign-in did not finish. Try again.";

const SENTENCES: Record<string, string> = {
  BOT_CHECK_REQUIRED: BOT,
  BOT_CHECK_FAILED: BOT,
  RATE_LIMITED: "Too many tries. Wait a minute, then try again.",
  VALIDATION_FAILED: "Check what you typed and try again.",
  TERMS_REQUIRED: "Accept the Terms and Privacy Policy to create an account.",
  INVALID_EMAIL: "Enter a valid email address.",
  INVALID_EMAIL_OR_PASSWORD: "That email and password do not match.",
  INVALID_PASSWORD: "That email and password do not match.",
  PASSWORD_TOO_SHORT: "Use at least 8 characters for your password.",
  PASSWORD_TOO_LONG: "That password is too long.",
  USER_ALREADY_EXISTS: EXISTS,
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: EXISTS,
  EMAIL_NOT_VERIFIED: "Verify your email first. Enter the code we sent you.",
  CODE_JUST_SENT: "We just sent a code. Wait 30 seconds, then ask again.",
  INVALID_OTP: "That code is not right. Check it and try again.",
  OTP_EXPIRED: "That code has expired. Request a new one.",
  TOO_MANY_ATTEMPTS: "Too many wrong codes. Request a new one.",
  ACCOUNT_SUSPENDED: "This account is suspended.",
  oauth_failed: GOOGLE,
  oauth_no_token: GOOGLE,
  session_load_failed: GOOGLE,
  social_unsupported_web: "Google sign-in works in the app, not in the browser.",
};

export function authErrorSentence(err: unknown): string {
  if (err instanceof ApiError) {
    const body = err.body as { code?: unknown; message?: unknown } | null;
    // The account block is thrown from a database hook, so it can arrive as
    // the message with no code of its own.
    for (const key of [body?.code, body?.message]) {
      if (typeof key === "string" && SENTENCES[key]) return SENTENCES[key];
    }
    if (err.status === 429) return SENTENCES.RATE_LIMITED!;
  } else if (err instanceof TypeError) {
    return "Could not reach EVO TV. Check your connection.";
  } else if (err instanceof Error && SENTENCES[err.message]) {
    return SENTENCES[err.message]!;
  }
  return "Something went wrong. Try again.";
}
