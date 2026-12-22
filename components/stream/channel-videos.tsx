import * as React from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";

import { getChannelVideos } from "@/lib/api/streams";
import type { Vod } from "@/lib/types";

/**
 * A channel's library, as the website shows it (22 December 2026): its past broadcasts, then the videos filed under
 * it, newest first. Same endpoint as the website, so the two always list the same videos.
 *
 * A replay appears a few seconds after a broadcast ends, so while one has just ended this asks again every 20
 * seconds; otherwise once a minute.
 */

const RECENT_END_MS = 10 * 60_000;

function duration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}

function aired(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric" }).format(
    new Date(iso),
  );
}

export function useChannelVideos(streamId: string, opts: { isLive: boolean; endedAt: string | null }) {
  const justEnded =
    !opts.isLive && opts.endedAt != null && Date.now() - new Date(opts.endedAt).getTime() < RECENT_END_MS;
  return useQuery({
    queryKey: ["stream", streamId, "videos", opts.isLive, opts.endedAt],
    queryFn: () => getChannelVideos(streamId),
    enabled: streamId.length > 0,
    refetchInterval: justEnded ? 20_000 : 60_000,
  });
}

function Row({ vods }: { vods: Vod[] }) {
  const router = useRouter();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-3 px-4">
      {vods.map((v) => (
        <Pressable
          key={v.id}
          onPress={() => router.push(`/vod/${v.id}`)}
          accessibilityRole="link"
          accessibilityLabel={v.title}
          style={{ width: 220 }}
        >
          <View className="aspect-video w-full overflow-hidden rounded-lg bg-card">
            {v.thumbnailUrl ? (
              <Image source={{ uri: v.thumbnailUrl }} className="h-full w-full" resizeMode="cover" />
            ) : null}
            <View className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5">
              <Text className="font-mono text-[11px] text-white">{duration(v.durationSec)}</Text>
            </View>
          </View>
          <Text className="mt-2 text-sm font-medium text-foreground" numberOfLines={2}>
            {v.title}
          </Text>
          <Text className="mt-0.5 text-xs text-muted-foreground">{aired(v.publishedAt)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function ChannelVideos({
  streamId,
  isLive,
  endedAt,
  recorded,
}: {
  streamId: string;
  isLive: boolean;
  endedAt: string | null;
  /** False for the 24/7 channel, which is never recorded, so it has no Past broadcasts. */
  recorded: boolean;
}) {
  const q = useChannelVideos(streamId, { isLive, endedAt });

  if (q.isError) {
    return (
      <View className="gap-2 px-4">
        <Text className="text-sm text-muted-foreground">This channel&apos;s videos could not be loaded.</Text>
        <Pressable onPress={() => void q.refetch()} className="h-10 self-start justify-center rounded-md bg-secondary px-4">
          <Text className="text-sm font-medium text-foreground">Try again</Text>
        </Pressable>
      </View>
    );
  }

  const replays = q.data?.replays ?? [];
  const uploads = q.data?.uploads ?? [];
  const loading = q.isLoading;

  return (
    <View className="gap-6 py-2">
      {recorded ? (
        <View className="gap-3">
          <Text className="px-4 text-base font-semibold text-foreground">Past broadcasts</Text>
          {loading ? (
            <View className="mx-4 aspect-video w-[220px] rounded-lg bg-card" />
          ) : replays.length > 0 ? (
            <Row vods={replays} />
          ) : (
            <Text className="px-4 text-sm text-muted-foreground">
              {isLive
                ? "This broadcast will be here in full shortly after it ends."
                : "No past broadcasts yet. When this channel finishes a broadcast, the whole of it appears here."}
            </Text>
          )}
        </View>
      ) : null}

      <View className="gap-3">
        <Text className="px-4 text-base font-semibold text-foreground">Videos</Text>
        {loading ? (
          <View className="mx-4 aspect-video w-[220px] rounded-lg bg-card" />
        ) : uploads.length > 0 ? (
          <Row vods={uploads} />
        ) : (
          <Text className="px-4 text-sm text-muted-foreground">No videos on this channel yet.</Text>
        )}
      </View>
    </View>
  );
}
