import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";

import { StatusChip } from "@/components/common/status-chip";
import type { Vod } from "@/lib/types";

function fmtDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0)
    return `${h}:${m.toString().padStart(2, "0")}:${s
      .toString()
      .padStart(2, "0")}`;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function relTime(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function VodRelated({ vods }: { vods: Vod[] }) {
  const router = useRouter();
  if (!vods || vods.length === 0) return null;
  return (
    <View>
      <Text className="text-lg font-semibold text-foreground mb-3">
        Related VODs
      </Text>
      <View className="gap-3">
        {vods.map((v) => (
          <Pressable
            key={v.id}
            onPress={() => router.push(`/vod/${v.id}`)}
            className="overflow-hidden rounded-lg border border-border bg-card active:opacity-80"
          >
            <View className="relative" style={{ aspectRatio: 16 / 9 }}>
              <Image
                source={v.thumbnailUrl}
                style={{ width: "100%", height: "100%" }}
                contentFit="cover"
              />
            </View>
            <View className="px-3 py-2">
              <Text
                className="text-sm font-medium text-foreground"
                numberOfLines={2}
              >
                {v.title}
              </Text>
              {v.isPremium ? <StatusChip className="mt-1">Premium</StatusChip> : null}
              <Text
                className="mt-1 text-xs text-muted-foreground"
                numberOfLines={1}
              >
                {`${fmtDuration(v.durationSec)} · `}
                {typeof v.viewCount === "number"
                  ? `${compact(v.viewCount)} views · `
                  : ""}
                {relTime(v.publishedAt)}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default VodRelated;
