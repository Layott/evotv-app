import * as React from "react";
import { View } from "react-native";

import { HLSPlayer } from "@/components/stream/hls-player";
import { Button } from "@/components/ui/button";
import { correction, hostQuiet, HOST_TICK_MS, type SyncState } from "@/lib/parties-sync";
import type { PlayerControls } from "@/lib/player-controls";
import { sendHostState, type PartyRoom } from "@/lib/api/watch-parties";

/** The newest host state and when it reached this phone. */
export interface Received {
  state: SyncState;
  at: number;
}

const STEP_MS = 1000;

/**
 * The player inside a party. For a recording the host's player is read once a second and reported when it starts,
 * stops, jumps or every five seconds; a guest is moved to match. A guest who pauses is left alone until they ask
 * to catch up. A live broadcast has nothing to sync.
 */
export function PartyPlayer({
  token,
  media,
  isHost,
  received,
}: {
  token: string;
  media: PartyRoom["media"] & { src: string };
  isHost: boolean;
  received: Received | null;
}) {
  const controls = React.useRef<PlayerControls | null>(null);
  const receivedRef = React.useRef(received);
  receivedRef.current = received;
  const [behind, setBehind] = React.useState(false);
  const behindRef = React.useRef(false);
  // Frozen for this item: a fresh playback ticket on a refetch must not reload the picture.
  const [src] = React.useState(media.src);
  const onControls = React.useCallback((c: PlayerControls | null) => {
    controls.current = c;
  }, []);

  const setDetached = (value: boolean) => {
    behindRef.current = value;
    setBehind(value);
  };

  const follow = React.useCallback(() => {
    const player = controls.current;
    const now = receivedRef.current;
    if (!player || !now || behindRef.current || !player.ready()) return;
    const c = correction(now.state, Date.now() - now.at, {
      positionSec: player.position(),
      paused: !player.playing(),
      durationSec: player.duration(),
    });
    if (c.seekTo !== undefined) player.seek(c.seekTo);
    if (c.pause) player.pause();
    if (c.play) player.play();
  }, []);

  React.useEffect(() => {
    if (media.isLive) return;
    let was = { playing: false, position: 0, at: Date.now() };
    let sentAt = 0;
    let restored = false;
    const timer = setInterval(() => {
      const player = controls.current;
      if (!player || !player.ready()) return;
      const now = { playing: player.playing(), position: player.position(), at: Date.now() };
      if (isHost) {
        if (!restored) {
          // Back to where the party was before telling anybody anything.
          const state = receivedRef.current?.state;
          const at = state?.positionSec ?? 0;
          if (at > 1) player.seek(at);
          // This player starts on its own: a party left paused stays paused until the host presses play.
          if (state && !state.playing) player.pause();
          restored = true;
          was = { playing: state?.playing ?? now.playing, position: at, at: now.at };
          return;
        }
        const expected = was.position + (was.playing ? (now.at - was.at) / 1000 : 0);
        const jumped = Math.abs(now.position - expected) > 1.5;
        const due = now.playing && now.at - sentAt >= HOST_TICK_MS;
        if (now.playing !== was.playing || jumped || due) {
          sentAt = now.at;
          void sendHostState(token, now.playing, now.position).catch(() => {});
        }
      } else {
        // Only ever paused by the party while the host is paused, so this one was the guest.
        const heard = receivedRef.current;
        if (
          heard?.state.playing &&
          !hostQuiet(now.at - heard.at) &&
          was.playing &&
          !now.playing &&
          now.position < player.duration() - 1
        ) {
          setDetached(true);
        }
        follow();
      }
      was = { playing: player.playing(), position: player.position(), at: Date.now() };
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [token, isHost, media.isLive, follow]);

  // A new frame is followed at once, not on the next step.
  React.useEffect(() => {
    if (!isHost && !media.isLive) follow();
  }, [received, isHost, media.isLive, follow]);

  return (
    <View>
      <View className="bg-black">
        <HLSPlayer
          src={src}
          poster={media.thumbnailUrl}
          isLive={media.isLive}
          muted={false}
          onControls={onControls}
        />
      </View>
      {!media.isLive && !isHost && behind ? (
        <View className="px-4 pt-3">
          <Button
            className="h-12"
            onPress={() => {
              setDetached(false);
              controls.current?.play();
              follow();
            }}
          >
            Catch up with the host
          </Button>
        </View>
      ) : null}
    </View>
  );
}
