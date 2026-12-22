import * as React from "react";
import type { VideoPlayer } from "expo-video";

import { claimSeat, releaseSeat } from "@/lib/api/playback";
import { SEAT_BEAT_MS, SEAT_RELEASE_AFTER_MS } from "@/lib/playback-model";

/**
 * Players on this install that are playing. A screen is one device, so it is freed only when none is left: a
 * player going away must not free the screen another one is using.
 */
const playingNow = new Set<symbol>();

/**
 * Holds this device's screen while `player` plays, and brings back the account code to draw over it.
 *
 * Refused: the player is paused and `refused` holds the server's sentence. A request that fails is not a refusal.
 */
export function useScreenSeat(player: VideoPlayer) {
  const [refused, setRefused] = React.useState<string | null>(null);
  const [code, setCode] = React.useState<string | null>(null);

  React.useEffect(() => {
    let stopped = false;
    let held = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    let releaseTimer: ReturnType<typeof setTimeout> | null = null;
    let lastBeat = 0;
    const holder = Symbol("player");

    const stopBeating = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };

    const release = () => {
      stopBeating();
      if (!held) return;
      held = false;
      playingNow.delete(holder);
      if (playingNow.size === 0) void releaseSeat().catch(() => {});
    };

    const beat = async () => {
      held = true;
      lastBeat = Date.now();
      playingNow.add(holder);
      try {
        const answer = await claimSeat();
        if (stopped) return;
        if (!answer.ok) {
          held = false;
          playingNow.delete(holder);
          stopBeating();
          setRefused(answer.message);
          player.pause();
          return;
        }
        setRefused(null);
        setCode(answer.code);
      } catch {
        // A missed beat frees the screen after a minute at worst.
      }
    };

    const onPlaying = (isPlaying: boolean) => {
      if (releaseTimer) clearTimeout(releaseTimer);
      releaseTimer = null;
      if (!isPlaying) {
        releaseTimer = setTimeout(release, SEAT_RELEASE_AFTER_MS);
      } else if (!timer) {
        timer = setInterval(() => void beat(), SEAT_BEAT_MS);
        void beat();
      }
    };

    const sub = player.addListener("playingChange", (e) => onPlaying(e.isPlaying));
    /*
     * React Native stops JavaScript timers while another Activity is in front, which is what fullscreen is on
     * Android: the interval alone let the screen go stale a minute into fullscreen. The player's own time events
     * come from native code and keep arriving, so they carry the refresh there.
     */
    player.timeUpdateEventInterval = 5;
    const tick = player.addListener("timeUpdate", () => {
      if (timer && player.playing && Date.now() - lastBeat >= SEAT_BEAT_MS) void beat();
    });
    if (player.playing) onPlaying(true);

    return () => {
      stopped = true;
      sub.remove();
      tick.remove();
      if (releaseTimer) clearTimeout(releaseTimer);
      release();
    };
  }, [player]);

  return { refused, code };
}
