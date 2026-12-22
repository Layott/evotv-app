/**
 * Keeping this player with the host's. The same rules as the website's lib/parties/sync.ts; the two repositories
 * share no package on purpose, so change both together.
 */
export interface SyncState {
  playing: boolean;
  positionSec: number;
  /** Rises with every host update. */
  seq: number;
}

export const DRIFT_LIMIT_SEC = 2;
export const HOST_TICK_MS = 5_000;
export const MAX_EXTRAPOLATE_SEC = 30;

/** Nothing heard from a playing host for too long. */
export const hostQuiet = (elapsedMs: number) => elapsedMs > MAX_EXTRAPOLATE_SEC * 1000;

export function newerState(current: SyncState | null, next: SyncState): SyncState {
  return current && next.seq <= current.seq ? current : next;
}

export function expectedPosition(state: SyncState, elapsedMs: number): number {
  if (!state.playing) return state.positionSec;
  return state.positionSec + Math.min(Math.max(0, elapsedMs) / 1000, MAX_EXTRAPOLATE_SEC);
}

export function correction(
  state: SyncState,
  elapsedMs: number,
  player: { positionSec: number; paused: boolean; durationSec: number },
): { seekTo?: number; play?: boolean; pause?: boolean } {
  let target = expectedPosition(state, elapsedMs);
  // A host who has gone quiet has stopped: playing on would only seek the guest back, over and over.
  const playing = state.playing && !hostQuiet(elapsedMs);
  const atEnd = player.durationSec > 0 && target >= player.durationSec - 0.5;
  if (atEnd) target = player.durationSec;
  const out: { seekTo?: number; play?: boolean; pause?: boolean } = {};
  if (Math.abs(player.positionSec - target) > DRIFT_LIMIT_SEC) out.seekTo = target;
  if (playing && player.paused && !atEnd) out.play = true;
  if (!playing && !player.paused) out.pause = true;
  return out;
}
