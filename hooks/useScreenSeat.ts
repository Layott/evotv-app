import * as React from "react";
import type { VideoPlayer } from "expo-video";

import { claimSeat, releaseSeat } from "@/lib/api/playback";
import { SEAT_BEAT_MS, SEAT_RELEASE_AFTER_MS } from "@/lib/playback-model";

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

    const stopBeating = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };

    const release = () => {
      stopBeating();
      if (!held) return;
      held = false;
      void releaseSeat().catch(() => {});
    };

    const beat = async () => {
      held = true;
      try {
        const answer = await claimSeat();
        if (stopped) return;
        if (!answer.ok) {
          held = false;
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
    if (player.playing) onPlaying(true);

    return () => {
      stopped = true;
      sub.remove();
      if (releaseTimer) clearTimeout(releaseTimer);
      release();
    };
  }, [player]);

  return { refused, code };
}
