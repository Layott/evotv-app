/**
 * Where to go once signed in, when signing in was asked for by an invite. Kept in memory, so it survives the
 * sign-up, code and onboarding screens and the Google deep link. Only a watch party invite is accepted (R85).
 */
const RETURNABLE = /^\/watch-parties\/[A-Za-z0-9_-]{16,64}$/;
const KEEP_MS = 15 * 60_000;
const HOME = "/(public)/home";

let pending: { path: string; at: number } | null = null;

export function setReturnPath(path: string): void {
  pending = RETURNABLE.test(path) ? { path, at: Date.now() } : null;
}

export function clearReturnPath(): void {
  pending = null;
}

/** The invite that asked for the sign-in, or home. */
export function afterSignIn(): never {
  const path = pending && Date.now() - pending.at < KEEP_MS ? pending.path : HOME;
  return path as never;
}
