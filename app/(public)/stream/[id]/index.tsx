import * as React from "react";
import { NeedsAccount } from "@/components/common/needs-account";
import { useTokens } from "@/lib/theme/tokens";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Eye, Lock, MessageSquare, Info, Play, Film, ThumbsUp } from "@/components/icons";
import { format } from "date-fns";

import { getStreamById, getStreamDvr } from "@/lib/api/streams";
import { RewindBar } from "@/components/stream/rewind-bar";
import { ChannelVideos, useChannelVideos } from "@/components/stream/channel-videos";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HLSPlayer } from "@/components/stream/hls-player";
import { WatchTogether } from "@/components/parties/watch-together";
import { LiveChat } from "@/components/stream/live-chat";
import { ChannelOverlayHost } from "@/components/stream/channel-overlay-host";
import { getMainChannel } from "@/lib/api/channel";
import { ReportButton } from "@/components/common/report-button";
import { ReviewsSection } from "@/components/reviews/ReviewsSection";
import { BuyAccess, LockedForSale } from "@/components/access/BuyAccess";
import { useAuth } from "@/components/providers";
import { useStreamHeartbeat } from "@/hooks/useStreamHeartbeat";
import { useCanMultiStream } from "@/hooks/useCanMultiStream";
import type { Stream } from "@/lib/types";
import { LiveBadge } from "@/components/common/live-dot";

/** `HH:MM` on the device's clock, which is the channel's clock in Lagos. */
function clock(iso: string): string {
  return format(new Date(iso), "HH:mm");
}

function formatViewers(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(count);
}

/**
 * Threshold above which we switch to the desktop two-column layout
 * (player + chat sidebar). Below this we fall back to the stacked
 * mobile layout with chat in a tab. Native always stacks because the
 * device viewport is the only viewport.
 */
const WIDE_BREAKPOINT = 1024;

export default function StreamScreen() {
  const palette = useTokens();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const streamId = id ?? "";
  const { isFollowing, toggleFollow } = useAuth();
  const canWatchSeveral = useCanMultiStream();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === "web" && width >= WIDE_BREAKPOINT;

  const qc = useQueryClient();
  const { data: stream, isLoading, isError } = useQuery({
    queryKey: ["stream", streamId],
    queryFn: () => getStreamById(streamId),
    enabled: streamId.length > 0,
    // Refetched while live so the screen notices the broadcast ending rather
    // than sitting on a dead player until the viewer backs out.
    //
    // It used to be here for viewerCount, which is now stripped server-side for
    // everyone but staff, so for most viewers this is only tracking isLive. Not
    // worth a second, count-only cadence for the few who do see the number.
    refetchInterval: (query) => (query.state.data?.isLive ? 30_000 : false),
  });

  const channelHandle = React.useMemo(() => {
    if (!stream) return "";
    return stream.streamerName.toLowerCase().replace(/\s+/g, "");
  }, [stream]);

  const followed = stream ? isFollowing("streamer", stream.id) : false;

  // Bump the count immediately after the first heartbeat lands instead of
  // waiting up to 30s for the next refetchInterval tick.
  const onHeartbeatAck = React.useCallback(() => {
    qc.invalidateQueries({ queryKey: ["stream", streamId] });
  }, [qc, streamId]);
  useStreamHeartbeat(stream?.id, !!stream?.isLive, onHeartbeatAck);

  /*
   * What is on and what follows, for the on-air cards.
   *
   * Only while something is actually live: a recording has no "up next", and
   * asking for the guide on every VOD open would be a request per screen for
   * an answer nothing draws.
   */
  const guide = useQuery({
    queryKey: ["channel", "main"],
    queryFn: () => getMainChannel(),
    enabled: !!stream?.isLive,
    staleTime: 60_000,
  });

  /*
   * Live rewind and replays (22 December 2026: "Build it all"). Two players, never both: the live feed as it has
   * always been, and the broadcast's own recording opened where the viewer picked. "Go live" swaps back. The
   * server says when rewind exists (never on the 24/7 channel, never signed out), the same answer the website gets.
   */
  const [rewound, setRewound] = React.useState<{ url: string; start: number } | null>(null);
  /*
   * The screen stays mounted under anything pushed on top of it, and so did its player: opening a past broadcast
   * from the Videos tab played the replay over the live channel, both with sound. The player exists only while
   * this screen is the one in front.
   */
  const focused = useIsFocused();
  const [opening, setOpening] = React.useState(false);
  const [positionSec, setPositionSec] = React.useState(0);
  const dvr = useQuery({
    queryKey: ["stream", stream?.id ?? "", "dvr"],
    queryFn: () => getStreamDvr(stream!.id),
    enabled: !!stream?.isLive && !stream?.isMainChannel,
    refetchInterval: 30_000,
  });
  // The recording grows a second a second; count it up between answers rather than asking again.
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!dvr.data?.available) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [dvr.data?.available]);
  const recordedSec = dvr.data?.available
    ? (dvr.data.durationSec ?? 0) + Math.max(0, (now - dvr.dataUpdatedAt) / 1000)
    : 0;
  // A broadcast that ends while rewound leaves the viewer on the recording, which is now the replay.
  React.useEffect(() => {
    if (stream && !stream.isLive && rewound) setRewound(null);
  }, [stream, rewound]);

  const rewindTo = React.useCallback(
    async (target: number) => {
      if (!stream || opening) return;
      setOpening(true);
      try {
        const fresh = await getStreamDvr(stream.id);
        if (!fresh.available || !fresh.url) return;
        // Never open on a segment that may not have landed yet.
        const latest = Math.max(0, (fresh.durationSec ?? 0) - 6);
        const start = Math.min(Math.max(0, target), latest);
        setPositionSec(start);
        setRewound({ url: fresh.url, start });
      } finally {
        setOpening(false);
      }
    },
    [stream, opening],
  );

  const videos = useChannelVideos(stream?.id ?? "", {
    isLive: !!stream?.isLive,
    endedAt: stream?.endedAt ?? null,
  });

  if (isLoading) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <View className="flex-1 bg-background">
          <View className="aspect-video w-full">
            <Skeleton className="h-full w-full rounded-none" />
          </View>
          <View className="px-4 py-4 gap-3">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-1/3" />
            <View className="flex-row items-center gap-3 mt-2">
              <Skeleton className="h-10 w-10 rounded-full" />
              <Skeleton className="h-4 w-1/2" />
            </View>
          </View>
        </View>
      </>
    );
  }

  if (isError || !stream) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <View className="flex-1 bg-background items-center justify-center px-6">
          <Empty className="border-0">
            <EmptyHeader>
              <EmptyTitle>Stream not found</EmptyTitle>
              <EmptyDescription>
                This stream may have ended or the link is invalid.
              </EmptyDescription>
            </EmptyHeader>
            <Button variant="outline" onPress={() => router.back()}>
              <ArrowLeft color={palette.fg} size={16} />
              <Text className="text-foreground text-sm font-medium">Go back</Text>
            </Button>
          </Empty>
        </View>
      </>
    );
  }

  /*
   * A guest with the link. The API withholds the manifest URL from a signed-out
   * caller, so there is nothing to play; without this the screen rendered an
   * empty player stuck at 0:00, which reads as a broken stream rather than as a
   * wall. Everything else on the page stays visible on purpose, because the
   * point is to ask someone to sign in, not to hide that the channel exists.
   */
  const gated = Boolean(stream.requiresAuth) && !stream.hlsUrl;
  // One of our channels, off air: its feed is gone, so the player area offers the broadcast that was missed.
  const offAirChannel = !stream.isLive && !stream.isMainChannel && stream.ingestKind === "rtmp";
  const latestReplay = videos.data?.replays[0];
  const replayOfThis = latestReplay && stream.startedAt && latestReplay.publishedAt === stream.startedAt;

  // Nothing is written per show: the words come straight off the guide, so a
  // programme added this afternoon is announced tonight with nothing redrawn.
  const onNow = guide.data?.onNow ?? null;
  const upNext = guide.data?.upNext ?? [];
  const nowNext = {
    now: onNow ? { title: onNow.title, subtitle: onNow.subtitle } : null,
    next: upNext[0]
      ? {
          title: upNext[0].title,
          startLabel: clock(upNext[0].airsAt),
          airsAt: upNext[0].airsAt,
          subtitle: upNext[0].subtitle,
          durationMin: upNext[0].durationMin,
          pillar: upNext[0].pillar,
          posterUrl: upNext[0].thumbnailUrl || undefined,
        }
      : null,
    lineup: upNext.slice(0, 4).map((row) => ({
      startLabel: clock(row.airsAt),
      title: row.title,
    })),
  };

  const playerBlock = (
    <View className="relative bg-black">
      {stream.requiresPurchase && !stream.requiresAuth ? (
        <LockedForSale />
      ) : gated ? (
        <View className="aspect-video w-full items-center justify-center bg-black">
          {stream.thumbnailUrl ? (
            <Image
              source={{ uri: stream.thumbnailUrl }}
              className="absolute inset-0 h-full w-full opacity-30"
              resizeMode="cover"
            />
          ) : null}
          <Lock color={palette.fg} size={24} />
          <Text className="mt-3 text-base font-semibold text-foreground">
            Sign in to watch
          </Text>
          <Text className="mt-1 px-8 text-center text-xs text-muted-foreground">
            Watching EVO TV needs a free account.
          </Text>
          <Button
            className="mt-4"
            onPress={() => router.push("/(auth)/login")}
          >
            <Text className="text-sm font-semibold text-background">
              Sign in
            </Text>
          </Button>
        </View>
      ) : offAirChannel ? (
        <View className="aspect-video w-full items-center justify-center bg-black px-8">
          {(latestReplay?.thumbnailUrl || stream.thumbnailUrl) ? (
            <Image
              source={{ uri: latestReplay?.thumbnailUrl || stream.thumbnailUrl }}
              className="absolute inset-0 h-full w-full opacity-30"
              resizeMode="cover"
            />
          ) : null}
          <Text className="text-base font-semibold text-foreground">
            {stream.endedAt ? "This broadcast has ended" : "Not currently live"}
          </Text>
          {latestReplay ? (
            <Pressable
              onPress={() => router.push(`/vod/${latestReplay.id}`)}
              accessibilityRole="button"
              className="mt-4 h-12 flex-row items-center gap-2 rounded-md bg-brand px-5"
            >
              <Play color="#05191B" size={16} />
              <Text className="text-sm font-semibold text-background">
                {replayOfThis ? "Watch the replay" : "Watch the latest broadcast"}
              </Text>
            </Pressable>
          ) : videos.isLoading ? null : (
            <Text className="mt-1 text-center text-xs text-muted-foreground">
              Check the schedule for what is on next.
            </Text>
          )}
        </View>
      ) : !focused ? (
        <View className="aspect-video w-full bg-black">
          {stream.thumbnailUrl ? (
            <Image source={{ uri: stream.thumbnailUrl }} className="h-full w-full opacity-60" resizeMode="cover" />
          ) : null}
        </View>
      ) : rewound ? (
        <HLSPlayer
          key={`rewound-${rewound.start}-${rewound.url}`}
          src={rewound.url}
          poster={stream.thumbnailUrl}
          // A recording: the platform player's own scrub bar and skip buttons are the point here.
          isLive={false}
          premium={stream.isPremium}
          startAtSec={rewound.start}
          onProgress={setPositionSec}
          progressIntervalMs={1000}
        />
      ) : (
        <HLSPlayer
          key="live"
          src={stream.hlsUrl}
          poster={stream.thumbnailUrl}
          // Removes seeking. Without it the platform player offers a scrub bar
          // and skip buttons on a broadcast that has no beginning.
          isLive={stream.isLive}
          premium={stream.isPremium}
        />
      )}
      <Pressable
        onPress={() => router.back()}
        className="absolute left-3 top-12 h-9 w-9 rounded-full bg-black/60 items-center justify-center"
        hitSlop={10}
      >
        <ArrowLeft color="#FFFFFF" size={20} />
      </Pressable>
      {/* The channel's own furniture: a lower third while a programme runs and
          a full-screen card before the next one starts. Timings come from the
          dashboard, so the app and the site announce the same thing. */}
      {stream.isLive ? <ChannelOverlayHost nowNext={nowNext} /> : null}
    </View>
  );

  const rewindBar =
    stream.isLive && !gated && dvr.data?.available ? (
      <RewindBar
        mode={rewound ? "rewound" : "live"}
        onAirSec={recordedSec}
        behindSec={Math.max(0, recordedSec - positionSec)}
        opening={opening}
        // The live feed sits about 20 s behind its edge, so 30 s back is 50 s from the recording's end.
        onFromStart={() => void rewindTo(0)}
        onBack30={() => void rewindTo(recordedSec - 50)}
        onGoLive={() => setRewound(null)}
        iconColor={palette.fg}
      />
    ) : null;

  const channelVideos = (
    <ChannelVideos
      streamId={stream.id}
      isLive={stream.isLive}
      endedAt={stream.endedAt}
      recorded={!stream.isMainChannel}
    />
  );

  const headerBlock = (
    <View className="px-4 pt-4 pb-3 gap-2 border-b border-border">
      <Text className="text-base font-semibold text-foreground" numberOfLines={2}>
        {stream.title}
      </Text>
      {canWatchSeveral && stream.isLive ? (
        <Pressable
          onPress={() => router.push(`/multi-stream?add=${encodeURIComponent(stream.id)}`)}
          accessibilityRole="button"
          className="h-12 items-center justify-center self-start rounded-md bg-secondary px-5 active:opacity-80"
        >
          <Text className="text-sm font-semibold text-foreground">Watch several</Text>
        </Pressable>
      ) : null}
      <View className="flex-row items-center gap-3">
        {stream.isLive ? <LiveBadge /> : null}
        {typeof stream.viewerCount === "number" ? (
          <View className="flex-row items-center gap-1">
            <Eye color={palette.muted} size={14} />
            <Text className="text-xs text-muted-foreground">
              {formatViewers(stream.viewerCount)} watching
            </Text>
          </View>
        ) : null}
        {stream.tags.slice(0, 2).map((tag) => (
          <Badge key={tag} variant="outline">
            {tag}
          </Badge>
        ))}
      </View>

      <View className="mt-3 flex-row items-center justify-between">
        <View className="flex-row items-center gap-3 flex-1 mr-3">
          <Avatar className="h-10 w-10">
            <AvatarImage src={stream.streamerAvatarUrl} />
            <AvatarFallback>
              {stream.streamerName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <View className="flex-1">
            <Text
              className="text-sm font-semibold text-foreground"
              numberOfLines={1}
            >
              {stream.streamerName}
            </Text>
            <Text className="text-xs text-muted-foreground" numberOfLines={1}>
              @{channelHandle}
            </Text>
          </View>
        </View>
        <View className="flex-row items-center gap-2">
          {stream.isLive ? <WatchTogether targetType="stream" targetId={stream.id} /> : null}
          <ReportButton targetType="stream" targetId={stream.id} />
          <NeedsAccount action="follow">
            <Button
            variant={followed ? "outline" : "default"}
            size="sm"
            onPress={() => toggleFollow("streamer", stream.id)}
            className={followed ? "h-12" : "h-12 bg-brand"}
            textClassName={followed ? "" : "text-black font-semibold"}
          >
            {followed ? "Following" : "Follow"}
          </Button>
          </NeedsAccount>
        </View>
      </View>
    </View>
  );

  // In thumb reach, under the player. A long offer scrolls inside its own space so the tabs stay usable.
  const buyBlock = stream.paid ? (
    <ScrollView className="max-h-96 grow-0 px-4 pt-3" keyboardShouldPersistTaps="handled">
      <BuyAccess itemType="stream" itemId={stream.id} title={stream.title} />
    </ScrollView>
  ) : null;

  if (isWide) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <View className="flex-1 bg-background flex-row">
          <ScrollView
            className="flex-1"
            contentContainerClassName="pb-12"
            keyboardShouldPersistTaps="handled"
          >
            <View
              className="w-full mx-auto"
              style={{ maxWidth: 880 }}
            >
              {playerBlock}
              {rewindBar}
              {headerBlock}
              {buyBlock}
              <View className="pt-5">{channelVideos}</View>
              <View className="px-4 pt-5">
                <AboutContent stream={stream} />
              </View>
              <View className="px-4 pt-8">
                <ReviewsSection targetType="stream" targetId={stream.id} />
              </View>
            </View>
          </ScrollView>
          <View
            className="border-l border-border"
            style={{ width: 380 }}
          >
            <LiveChat streamId={stream.id} className="flex-1" />
          </View>
        </View>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View className="flex-1 bg-background">
        {playerBlock}
        {rewindBar}
        {stream.requiresPurchase ? buyBlock : null}
        {headerBlock}
        {stream.requiresPurchase ? null : buyBlock}

        <Tabs defaultValue="chat" className="flex-1">
          <View className="px-4 pt-3">
            <TabsList>
              <TabsTrigger value="chat">
                <MessageSquare color={palette.muted} size={14} />
                <Text className="text-sm font-medium text-foreground">Chat</Text>
              </TabsTrigger>
              <TabsTrigger value="videos">
                <Film color={palette.muted} size={14} />
                <Text className="text-sm font-medium text-foreground">Videos</Text>
              </TabsTrigger>
              <TabsTrigger value="about">
                <Info color={palette.muted} size={14} />
                <Text className="text-sm font-medium text-foreground">About</Text>
              </TabsTrigger>
              <TabsTrigger value="reviews">
                <ThumbsUp color={palette.muted} size={14} />
                <Text className="text-sm font-medium text-foreground">Reviews</Text>
              </TabsTrigger>
            </TabsList>
          </View>

          <TabsContent value="chat" className="mt-3">
            <LiveChat streamId={stream.id} />
          </TabsContent>

          <TabsContent value="videos" className="mt-3">
            <ScrollView className="flex-1" contentContainerClassName="pb-8">
              {channelVideos}
            </ScrollView>
          </TabsContent>

          <TabsContent value="about" className="mt-3">
            <ScrollView className="flex-1" contentContainerClassName="px-4 pb-8 gap-4">
              <AboutContent stream={stream} />
            </ScrollView>
          </TabsContent>

          <TabsContent value="reviews" className="mt-3">
            <ScrollView
              className="flex-1"
              contentContainerClassName="px-4 pb-8"
              keyboardShouldPersistTaps="handled"
            >
              <ReviewsSection targetType="stream" targetId={stream.id} />
            </ScrollView>
          </TabsContent>
        </Tabs>
      </View>
    </>
  );
}

function AboutContent({ stream }: { stream: Stream }) {
  return (
    <View className="gap-4">
      <View>
        <Text className="text-sm font-semibold text-foreground mb-1">
          Description
        </Text>
        <Text className="text-sm text-muted-foreground leading-5">
          {stream.description}
        </Text>
      </View>

      {stream.startedAt ? (
        <View>
          <Text className="text-sm font-semibold text-foreground mb-1">
            Started
          </Text>
          <Text className="text-sm text-muted-foreground">
            {format(new Date(stream.startedAt), "PPpp")}
          </Text>
        </View>
      ) : null}

      {stream.tags.length > 0 ? (
        <View>
          <Text className="text-sm font-semibold text-foreground mb-2">
            Tags
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {stream.tags.map((tag) => (
              <Badge key={tag} variant="outline">
                {tag}
              </Badge>
            ))}
          </View>
        </View>
      ) : null}

      <View>
        <Text className="text-sm font-semibold text-foreground mb-1">
          Language
        </Text>
        <Text className="text-sm text-muted-foreground uppercase">
          {stream.language}
        </Text>
      </View>
    </View>
  );
}
