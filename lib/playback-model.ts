/** The rules of a playing screen. The same numbers as `lib/playback/model.ts` on the website. */

export const SEAT_BEAT_MS = 20_000;
/** A pause shorter than this is a rebuffer, not somebody stopping: keep the screen. */
export const SEAT_RELEASE_AFTER_MS = 5_000;
export const SCREEN_LIMIT = "SCREEN_LIMIT";

/** Where the account code may sit, as percentages of the picture, clear of the live badge and the controls. */
export const MARK_SPOTS: ReadonlyArray<{ top: number; left: number }> = [
  { top: 16, left: 6 },
  { top: 16, left: 68 },
  { top: 34, left: 38 },
  { top: 52, left: 8 },
  { top: 52, left: 66 },
  { top: 66, left: 36 },
];

/** The next spot, never the one it is on. `random` is in [0, 1). */
export function nextMarkSpot(current: number, random: number): number {
  return (current + 1 + Math.floor(random * (MARK_SPOTS.length - 1))) % MARK_SPOTS.length;
}

const MARK_MIN_MS = 20_000;
const MARK_MAX_MS = 40_000;

/** The code moves every 20 to 40 seconds. */
export const nextMarkDelayMs = (random: number): number =>
  MARK_MIN_MS + Math.floor(random * (MARK_MAX_MS - MARK_MIN_MS + 1));

/** What the native fullscreen player needs to draw the same moving code, decided here so it is not said twice. */
export const fullscreenMark = (code: string) => ({
  code,
  tops: MARK_SPOTS.map((s) => s.top),
  lefts: MARK_SPOTS.map((s) => s.left),
  minMs: MARK_MIN_MS,
  maxMs: MARK_MAX_MS,
});
