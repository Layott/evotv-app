import * as React from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { Radio, RotateCcw, SkipBack } from "@/components/icons";
import { LiveBadge } from "@/components/common/live-dot";

/**
 * Live rewind controls under the player (22 December 2026: "Build it all"), the app twin of the website's bar.
 *
 * Live: "From the start" and "30 s" back. Rewound: how far behind live, and "Go live". The screen swaps the player
 * between the live feed and the broadcast's recording; this only draws the buttons. Tap targets are 44 points.
 */

function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h > 0 ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(r).padStart(2, "0")}`;
}

export function RewindBar({
  mode,
  onAirSec,
  behindSec,
  opening,
  onFromStart,
  onBack30,
  onGoLive,
  iconColor,
}: {
  mode: "live" | "rewound";
  /** How long the broadcast has been recorded, seconds. */
  onAirSec: number;
  /** Rewound only: how far behind live the viewer is. */
  behindSec: number;
  opening: boolean;
  onFromStart: () => void;
  onBack30: () => void;
  onGoLive: () => void;
  iconColor: string;
}) {
  if (mode === "rewound") {
    return (
      <View className="flex-row items-center gap-3 bg-card px-4 py-2.5">
        <Text className="flex-1 text-xs text-muted-foreground">
          Watching from earlier, <Text className="font-semibold text-foreground">{clock(behindSec)}</Text> behind live
        </Text>
        <Pressable
          onPress={onGoLive}
          accessibilityRole="button"
          accessibilityLabel="Go live"
          className="h-11 flex-row items-center gap-1.5 rounded-md bg-red-600 px-4"
        >
          <Radio color="#FFFFFF" size={16} />
          <Text className="text-sm font-semibold text-white">Go live</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View className="flex-row items-center gap-2 bg-card px-4 py-2.5">
      <Pressable
        onPress={onFromStart}
        disabled={opening}
        accessibilityRole="button"
        accessibilityLabel="Watch this broadcast from the start"
        className="h-11 flex-row items-center gap-1.5 rounded-md bg-secondary px-3"
      >
        <SkipBack color={iconColor} size={16} />
        <Text className="text-sm font-medium text-foreground">From the start</Text>
      </Pressable>
      <Pressable
        onPress={onBack30}
        disabled={opening}
        accessibilityRole="button"
        accessibilityLabel="Go back 30 seconds"
        className="h-11 flex-row items-center gap-1.5 rounded-md bg-secondary px-3"
      >
        <RotateCcw color={iconColor} size={16} />
        <Text className="text-sm font-medium text-foreground">30 s</Text>
      </Pressable>
      <View className="flex-1 items-end">
        {opening ? (
          <ActivityIndicator size="small" />
        ) : (
          <View className="flex-row items-center gap-2">
            <LiveBadge />
            <Text className="text-xs text-muted-foreground">on air {clock(onAirSec)}</Text>
          </View>
        )}
      </View>
    </View>
  );
}
