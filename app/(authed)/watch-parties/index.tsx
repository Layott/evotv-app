import * as React from "react";
import { Image, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/providers";
import { getMyParties } from "@/lib/api/watch-parties";

/** Your open parties. A new one starts from a live channel, a video or an episode. */
export default function WatchPartiesScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const mine = useQuery({ queryKey: ["parties", user?.id ?? null], queryFn: getMyParties, enabled: Boolean(user) });
  return (
    <>
      <Stack.Screen options={{ title: "Watch parties" }} />
      <ScrollView
        className="flex-1 bg-background"
        contentContainerStyle={{ padding: 16, gap: 8 }}
        refreshControl={<RefreshControl refreshing={mine.isRefetching} onRefresh={() => void mine.refetch()} />}
      >
        {mine.isError ? (
          <>
            <Text className="text-sm text-muted-foreground">Your parties did not load.</Text>
            <Button className="h-12" onPress={() => mine.refetch()}>
              Try again
            </Button>
          </>
        ) : !mine.data ? (
          <Skeleton className="h-20 w-full" />
        ) : mine.data.length === 0 ? (
          <>
            <Text className="text-sm text-muted-foreground">
              You are not in a party. Press Watch together on a live channel, video or episode, or open an invite link a
              friend sent you.
            </Text>
            <Button className="h-12" onPress={() => router.push("/(public)/home" as never)}>
              Find something to watch
            </Button>
          </>
        ) : (
          mine.data.map((p) => (
            <Pressable
              key={p.token}
              onPress={() => router.push(`/watch-parties/${p.token}` as never)}
              className="flex-row items-center gap-3 rounded-xl bg-card p-3"
            >
              <View className="h-14 w-24 overflow-hidden rounded-lg bg-muted">
                {p.thumbnailUrl ? (
                  <Image source={{ uri: p.thumbnailUrl }} className="h-full w-full" resizeMode="cover" />
                ) : null}
              </View>
              <View className="flex-1">
                <Text className="font-semibold text-foreground" numberOfLines={1}>
                  {p.name}
                </Text>
                <Text className="text-sm text-muted-foreground" numberOfLines={1}>
                  {p.isHost ? "You are hosting" : `Hosted by ${p.hostName}`}, {p.memberCount} watching
                </Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </>
  );
}
