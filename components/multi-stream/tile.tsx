import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";

import { Volume2, VolumeX } from "@/components/icons";
import { ViewerMark } from "@/components/stream/viewer-mark";
import { useScreenSeat } from "@/hooks/useScreenSeat";
import { useStreamHeartbeat } from "@/hooks/useStreamHeartbeat";

const DOUBLE_TAP_MS = 300;

interface TileVideoProps {
  streamId: string;
  /** The URL at mount. The parent remounts this when the stream or its cap changes, not on a new ticket. */
  url: string;
  muted: boolean;
  paused: boolean;
  onTap: () => void;
  onDoubleTap: () => void;
}

/** One stream in the grid, with a player of its own: two views cannot share one. */
export function TileVideo({ streamId, url, muted, paused, onTap, onDoubleTap }: TileVideoProps) {
  const [uri] = React.useState(url);
  const [failed, setFailed] = React.useState(false);
  const source = React.useMemo(() => ({ uri }), [uri]);
  const player = useVideoPlayer(source, (p) => {
    p.muted = muted;
    p.loop = false;
  });
  useStreamHeartbeat(streamId, !paused);
  // Every tile on this phone is the same device, so together they hold one of the plan's screens.
  const seat = useScreenSeat(player);

  React.useEffect(() => {
    player.muted = muted;
  }, [player, muted]);

  React.useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [player, paused]);

  React.useEffect(() => {
    const sub = player.addListener("statusChange", (event) => {
      if (event.status === "error") setFailed(true);
      else if (event.status === "readyToPlay") setFailed(false);
    });
    return () => sub.remove();
  }, [player]);

  const lastTap = React.useRef(0);
  const press = () => {
    const now = Date.now();
    const second = now - lastTap.current < DOUBLE_TAP_MS;
    lastTap.current = second ? 0 : now;
    // The first tap moves the sound at once; a second one only changes the size.
    if (second) onDoubleTap();
    else onTap();
  };

  return (
    <View className="aspect-video w-full bg-black">
      <VideoView
        player={player}
        style={{ width: "100%", height: "100%" }}
        contentFit="contain"
        nativeControls={false}
        allowsFullscreen={false}
        allowsPictureInPicture={false}
      />
      <Pressable
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={muted ? "Turn on this stream's sound" : "Sound is on for this stream"}
        className="absolute inset-0"
      >
        <View
          className={`absolute left-2 top-2 flex-row items-center gap-1.5 rounded-md px-2 py-1 ${muted ? "" : "bg-brand"}`}
          style={muted ? { backgroundColor: "rgba(0,0,0,0.7)" } : undefined}
        >
          {muted ? <VolumeX size={13} color="#FFFFFF" /> : <Volume2 size={13} color="#05191B" />}
          <Text className={`text-[11px] font-bold ${muted ? "text-white" : "text-background"}`}>
            {muted ? "Muted" : "Sound on"}
          </Text>
        </View>
      </Pressable>
      {seat.code ? <ViewerMark code={seat.code} /> : null}
      {seat.refused ? (
        <View
          className="absolute inset-0 items-center justify-center px-4"
          style={{ backgroundColor: "rgba(0,0,0,0.92)" }}
        >
          <Text className="text-center text-sm text-white">{seat.refused}</Text>
        </View>
      ) : failed ? (
        <View
          className="absolute inset-0 items-center justify-center px-4"
          style={{ backgroundColor: "rgba(0,0,0,0.85)" }}
        >
          <Text className="text-center text-sm text-white">This stream cannot be played right now.</Text>
          <Pressable
            onPress={() => {
              setFailed(false);
              player.replace(source);
              if (!paused) player.play();
            }}
            accessibilityRole="button"
            className="mt-3 h-12 justify-center rounded-md bg-brand px-5"
          >
            <Text className="text-sm font-semibold text-background">Try again</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
