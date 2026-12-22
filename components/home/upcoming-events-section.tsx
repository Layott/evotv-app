import * as React from "react";
import { StatusChip } from "@/components/common/status-chip";
import { useTokens } from "@/lib/theme/tokens";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Calendar, Trophy } from "@/components/icons";

import type { EsportsEvent, Game } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { PressableScale } from "@/components/common/pressable-scale";

interface UpcomingEventsProps {
  events: EsportsEvent[];
  games: Game[];
  loading: boolean;
}

function formatNgn(n: number): string {
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `₦${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (n >= 1_000) return `₦${Math.round(n / 1_000)}K`;
  return `₦${n.toLocaleString()}`;
}

function SkeletonCard() {
  return <Skeleton style={{ height: 96, borderRadius: 12 }} />;
}

function formatDateShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function countdownLabel(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "Started";
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `In ${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `In ${hr}h`;
  const day = Math.floor(hr / 24);
  return `In ${day}d`;
}

export function UpcomingEvents({
  events,
  games,
  loading,
}: UpcomingEventsProps) {
  const palette = useTokens();
  const router = useRouter();
  const gameMap = React.useMemo(
    () => new Map(games.map((g) => [g.id, g])),
    [games],
  );

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between px-4">
        <Text className="text-xl font-semibold text-foreground">
          Upcoming Events
        </Text>
        <Pressable
          onPress={() => router.push("/events")}
          className="active:opacity-70"
        >
          <Text className="text-xs font-medium" style={{ color: palette.brand }}>
            See all
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <View className="gap-3 px-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : events.length === 0 ? (
        <View className="mx-4 rounded-xl border border-border bg-card p-6">
          <Text className="text-center text-sm text-muted-foreground">
            No upcoming events scheduled.
          </Text>
        </View>
      ) : (
        <View className="gap-3 px-4">
          {events.map((ev) => {
            const game = gameMap.get(ev.gameId);
            return (
              <PressableScale
                key={ev.id}
                onPress={() => router.push(`/events/${ev.id}`)}
                className="overflow-hidden rounded-xl border border-border bg-card"
              >
                <View
                  style={{ aspectRatio: 16 / 9 }}
                  className="relative overflow-hidden"
                >
                  <Image
                    source={ev.bannerUrl}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="cover"
                  />
                </View>

                <View className="gap-2 p-3">
                  <Text
                    className="text-sm font-semibold text-foreground"
                    numberOfLines={2}
                  >
                    {ev.title}
                  </Text>
                  <StatusChip tone={ev.tier === "s" ? "positive" : "neutral"}>Tier {ev.tier.toUpperCase()}</StatusChip>
                  <View className="flex-row items-center gap-2">
                    <Calendar size={12} color={palette.muted} />
                    <Text
                      style={{ fontSize: 11, color: palette.muted }}
                    >
                      {formatDateShort(ev.startsAt)}
                    </Text>
                    <Text
                      style={{ fontSize: 11, color: palette.muted }}
                    >
                      &middot;
                    </Text>
                    <Text style={{ fontSize: 11, color: palette.muted }}>
                      {countdownLabel(ev.startsAt)}
                    </Text>
                    {game ? (
                      <Text
                        style={{
                          marginLeft: "auto",
                          fontSize: 11,
                          color: palette.brand,
                        }}
                      >
                        {game.shortName}
                      </Text>
                    ) : null}
                  </View>
                  <View className="flex-row items-center gap-1">
                    <Trophy size={14} color="#fcd34d" />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "600",
                        color: "#fcd34d",
                      }}
                    >
                      {formatNgn(ev.prizePoolNgn)}
                    </Text>
                  </View>
                </View>
              </PressableScale>
            );
          })}
        </View>
      )}
    </View>
  );
}

export default UpcomingEvents;
export { UpcomingEvents as UpcomingEventsSection };
