import * as React from "react";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useTokens } from "@/lib/theme/tokens";
import { Pressable, ScrollView, Share, Text, View } from "react-native";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner-native";
import {
  ArrowLeft,
  BookmarkPlus,
  Clock,
  Eye,
  Lock,
  Share2,
  Unlock,
  ThumbsDown,
  ThumbsUp,
} from "@/components/icons";

import { getVodById, listRelatedVods } from "@/lib/api/vods";
import { getProgress, upsertProgress } from "@/lib/api/vod-progress";
import { toggleLike } from "@/lib/api/likes";
import {
  addBookmark as addBookmarkApi,
  getBookmark,
  removeBookmark as removeBookmarkApi,
} from "@/lib/api/watch-later";
import type { Vod } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { HLSPlayer } from "@/components/stream/hls-player";
import { WatchTogether } from "@/components/parties/watch-together";
import { VodRelated } from "@/components/vod/vod-related";
import { VodComments } from "@/components/vod/vod-comments";
import { ReportButton } from "@/components/common/report-button";
import { useAuth } from "@/components/providers";
import { PremiumLadder } from "@/components/premium/premium-ladder";
import { ReviewsSection } from "@/components/reviews/ReviewsSection";
import { BuyAccess, LockedForSale } from "@/components/access/BuyAccess";
import { listTiers, premiumPlan } from "@/lib/api/subs";

function relTime(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const s = Math.floor(diff / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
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

function formatClock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0)
    return `${h}:${m.toString().padStart(2, "0")}:${s
      .toString()
      .padStart(2, "0")}`;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

interface PaywallProps {
  vod: Vod;
  onUpgrade: () => void;
}

function PaywallOverlay({ vod, onUpgrade }: PaywallProps) {
  return (
    <View className="relative w-full" style={{ aspectRatio: 16 / 9 }}>
      <Image
        source={vod.thumbnailUrl}
        style={{ width: "100%", height: "100%", opacity: 0.4 }}
        contentFit="cover"
      />
      <View
        className="absolute inset-0 items-center justify-center px-6 gap-3"
        style={{ backgroundColor: "rgba(0,0,0,0.6)" }}
      >
        <View
          className="flex-row items-center gap-1 rounded-md px-2 py-0.5"
          style={{ backgroundColor: "#46E3CE" }}
        >
          <Lock size={11} color="#000" />
          <Text style={{ fontSize: 11, fontWeight: "700", color: "#000" }}>
            Premium VOD
          </Text>
        </View>
        <Text className="text-center text-xl font-bold text-white">
          {vod.title}
        </Text>
        <Text className="text-center text-sm text-neutral-300">
          Unlock archives and deep-dive VODs with EVO Premium.
        </Text>
        <Button
          onPress={onUpgrade}
          className="h-12 bg-brand"
          textClassName="text-black font-semibold"
        >
          <Unlock size={16} color="#000" />
          Upgrade with Paystack
        </Button>
      </View>
    </View>
  );
}

interface ChaptersProps {
  vod: Vod;
}

function VodChapters({ vod }: ChaptersProps) {
  const palette = useTokens();
  if (!vod.chapters || vod.chapters.length === 0) return null;
  return (
    <View className="rounded-xl border border-border bg-card p-3">
      <View className="flex-row items-center gap-2 mb-2">
        <Clock size={14} color={palette.muted} />
        <Text className="text-sm font-semibold text-foreground">Chapters</Text>
      </View>
      <View className="gap-1.5">
        {vod.chapters.map((c, i) => (
          <Pressable
            key={`${c.label}-${i}`}
            onPress={() =>
              toast(`Jump to ${c.label} at ${formatClock(c.startSec)}`)
            }
            className="flex-row items-center justify-between rounded px-2 py-1.5 active:bg-accent"
          >
            <Text
              className="text-sm text-foreground flex-1"
              numberOfLines={1}
            >
              {c.label}
            </Text>
            <Text
              className="text-xs text-muted-foreground"
              style={{ fontFamily: "monospace" }}
            >
              {formatClock(c.startSec)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function VodScreen() {
  const entitled = useEntitlements();
  const palette = useTokens();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { role } = useAuth();
  const vodId = id ?? "";

  const { data: vod, isLoading } = useQuery({
    queryKey: ["vod", vodId],
    queryFn: () => getVodById(vodId),
    enabled: vodId.length > 0,
  });
  // Asked only for a premium recording: it feeds the ladder under the paywall.
  const { data: tiers } = useQuery({
    queryKey: ["tiers"],
    queryFn: () => listTiers(),
    enabled: !!vod?.isPremium,
  });
  const premium = premiumPlan(tiers);
  const { data: related } = useQuery({
    queryKey: ["vod-related", vodId],
    queryFn: () => listRelatedVods(vodId, 6),
    enabled: vodId.length > 0,
  });

  const [liked, setLiked] = React.useState(false);
  const [disliked, setDisliked] = React.useState(false);
  const [likes, setLikes] = React.useState(0);
  const [dislikes, setDislikes] = React.useState(0);

  React.useEffect(() => {
    if (vod) setLikes(vod.likeCount);
  }, [vod]);

  const { isAuthenticated } = useAuth();
  const qc = useQueryClient();
  const bookmarkQ = useQuery({
    queryKey: ["vod-bookmark", vodId],
    queryFn: () => getBookmark(vodId),
    enabled: isAuthenticated && vodId.length > 0,
  });
  const saved = bookmarkQ.data?.bookmarked ?? false;

  const bookmarkMut = useMutation({
    mutationFn: () =>
      saved ? removeBookmarkApi(vodId) : addBookmarkApi(vodId),
    onMutate: () => {
      qc.setQueryData<{ bookmarked: boolean }>(["vod-bookmark", vodId], {
        bookmarked: !saved,
      });
    },
    onSuccess: (res) => {
      qc.setQueryData(["vod-bookmark", vodId], res);
      qc.invalidateQueries({ queryKey: ["library", "watch-later"] });
      toast.success(res.bookmarked ? "Saved to library" : "Removed from library");
    },
    onError: (_err, _vars) => {
      // Roll back optimistic flip.
      qc.setQueryData<{ bookmarked: boolean }>(["vod-bookmark", vodId], {
        bookmarked: saved,
      });
      toast.error("Couldn't update bookmark");
    },
  });

  // Continue-watching seek - fetch the user's last saved position so the
  // player can resume on mount. Silent null when unwatched or unauthed.
  const progressQ = useQuery({
    queryKey: ["vod-progress", vodId],
    enabled: isAuthenticated && vodId.length > 0,
    queryFn: () => getProgress(vodId),
  });
  // If the user is >=95% through, seek to 0 instead of stranding them on
  // the end-card. Otherwise resume at the saved position.
  const startAtSec = React.useMemo(() => {
    const pos = progressQ.data?.positionSec;
    if (typeof pos !== "number" || pos <= 0) return undefined;
    const dur = (progressQ.data as { durationSec?: number } | null)?.durationSec;
    if (typeof dur === "number" && dur > 0 && pos / dur >= 0.95) {
      return undefined;
    }
    return pos;
  }, [progressQ.data]);

  // Persist player position every 15s (driven by HLSPlayer's onProgress).
  // Silent on failure - losing one progress update is no big deal. Bumps
  // both the watch-history (library tab) + the continue-watching seek
  // path above. Hooks declared above the conditional early returns so
  // React's rules-of-hooks stay satisfied.
  const lastWrittenRef = React.useRef<number>(-1);
  const onPlayerProgress = React.useCallback(
    (positionSec: number) => {
      if (!isAuthenticated || !vodId) return;
      if (Math.abs(positionSec - lastWrittenRef.current) < 10) return;
      lastWrittenRef.current = positionSec;
      void upsertProgress(vodId, positionSec).catch(() => {});
    },
    [isAuthenticated, vodId],
  );

  // When the player reaches end, snap progress to the full duration so the
  // History tab marks the VOD as watched-through and continue-watching drops
  // it. Backend has no completed flag on vod_progress, just position.
  const onPlayerEnded = React.useCallback(() => {
    if (!isAuthenticated || !vodId) return;
    const dur = (vod as Vod | undefined)?.durationSec;
    if (typeof dur !== "number" || dur <= 0) return;
    lastWrittenRef.current = dur;
    void upsertProgress(vodId, dur).catch(() => {});
  }, [isAuthenticated, vodId, vod]);

  if (isLoading) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <View className="flex-1 bg-background">
          <Skeleton style={{ width: "100%", aspectRatio: 16 / 9 }} />
          <View className="px-4 py-4 gap-3">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-1/3" />
          </View>
        </View>
      </>
    );
  }

  if (!vod) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <View className="flex-1 items-center justify-center bg-background px-6">
          <Empty className="border-0">
            <EmptyHeader>
              <EmptyTitle>VOD not found</EmptyTitle>
              <EmptyDescription>
                This video may have been removed.
              </EmptyDescription>
            </EmptyHeader>
            <Button variant="outline" onPress={() => router.back()}>
              <ArrowLeft size={16} color={palette.fg} />
              <Text className="text-foreground text-sm font-medium">
                Go back
              </Text>
            </Button>
          </Empty>
        </View>
      </>
    );
  }

  // Sold on its own, the plan paywall does not apply: the server has already decided.
  const notBought = Boolean(vod.requiresPurchase);
  const paywalled = !vod.paid && vod.isPremium && !entitled.loading && !entitled.premiumContent;

  const onLike = async () => {
    if (!isAuthenticated) {
      toast.error("Sign in to like");
      return;
    }
    if (!vodId) return;
    // Optimistic
    const wasLiked = liked;
    setLiked(!wasLiked);
    setLikes((v) => v + (wasLiked ? -1 : 1));
    if (!wasLiked && disliked) {
      setDisliked(false);
      setDislikes((v) => Math.max(0, v - 1));
    }
    try {
      const res = await toggleLike("vod", vodId);
      // Trust server count.
      setLiked(res.liked);
      setLikes(res.count);
    } catch {
      // Roll back optimistic flip on failure.
      setLiked(wasLiked);
      setLikes((v) => v + (wasLiked ? 1 : -1));
      toast.error("Couldn't like");
    }
  };
  const onDislike = () => {
    // Backend has no dislike endpoint - keep local-only feedback gesture
    // (mirrored UX from YouTube). Doesn't persist.
    if (disliked) {
      setDisliked(false);
      setDislikes((v) => Math.max(0, v - 1));
    } else {
      setDisliked(true);
      setDislikes((v) => v + 1);
      if (liked) {
        setLiked(false);
        setLikes((v) => Math.max(0, v - 1));
      }
      toast("Feedback recorded");
    }
  };
  const onShare = async () => {
    try {
      await Share.share({ message: `Watch on EVO TV: ${vod.title}` });
    } catch {
      toast.error("Share failed");
    }
  };
  const onSave = () => {
    if (!isAuthenticated) {
      toast.error("Sign in to save VODs");
      return;
    }
    bookmarkMut.mutate();
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        className="flex-1 bg-background"
        contentContainerStyle={{ paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="relative bg-black">
          {notBought ? (
            <LockedForSale />
          ) : paywalled ? (
            <PaywallOverlay
              vod={vod}
              onUpgrade={() =>
                router.push(
                  (premium
                    ? `/(authed)/checkout?plan=${premium.id}`
                    : "/upgrade") as never,
                )
              }
            />
          ) : (
            <HLSPlayer
              // The ladder when there is one, the MP4 otherwise: an upload with only an MP4 had nothing to play here.
              src={vod.hlsUrl || vod.mp4Url}
              poster={vod.thumbnailUrl}
              premium={vod.isPremium}
              onProgress={onPlayerProgress}
              startAtSec={startAtSec}
              onEnded={onPlayerEnded}
            />
          )}
          <Pressable
            onPress={() => router.back()}
            accessibilityLabel="Back"
            className="absolute left-3 top-12 h-9 w-9 items-center justify-center rounded-full"
            style={{ backgroundColor: "rgba(0,0,0,0.6)" }}
            hitSlop={10}
          >
            <ArrowLeft size={20} color="#fff" />
          </Pressable>
        </View>

        <View className="px-4 pt-4 gap-4">
          {vod.paid ? <BuyAccess itemType="vod" itemId={vod.id} title={vod.title} /> : null}
          <View>
            <Text
              className="text-xl font-bold text-foreground leading-tight"
              numberOfLines={3}
            >
              {vod.title}
            </Text>
            <View className="mt-2 flex-row flex-wrap items-center gap-2">
              {typeof vod.viewCount === "number" ? (
                <>
                  <View className="flex-row items-center gap-1">
                    <Eye size={13} color={palette.muted} />
                    <Text className="text-xs text-muted-foreground">
                      {compact(vod.viewCount)} views
                    </Text>
                  </View>
                  <Text className="text-xs text-muted-foreground">·</Text>
                </>
              ) : null}
              <Text className="text-xs text-muted-foreground">
                {relTime(vod.publishedAt)}
              </Text>
              {vod.isPremium ? (
                <Badge className="bg-brand" textClassName="text-black">
                  Premium
                </Badge>
              ) : null}
            </View>
          </View>

          {/* Actions */}
          <View className="flex-row flex-wrap gap-2">
            <View
              className="flex-row items-center rounded-full border border-border bg-card overflow-hidden"
            >
              <Pressable
                onPress={onLike}
                className="flex-row items-center gap-1.5 px-3 py-1.5 active:opacity-70"
              >
                <ThumbsUp
                  size={14}
                  color={liked ? palette.brand : palette.fg}
                  weight={liked ? "fill" : "regular"}
                />
                <Text className="text-sm text-foreground">
                  {compact(likes)}
                </Text>
              </Pressable>
              <View className="h-5 w-px bg-border" />
              <Pressable
                onPress={onDislike}
                className="flex-row items-center gap-1.5 px-3 py-1.5 active:opacity-70"
              >
                <ThumbsDown
                  size={14}
                  color={disliked ? "#f87171" : palette.fg}
                  weight={disliked ? "fill" : "regular"}
                />
                {dislikes > 0 ? (
                  <Text className="text-sm text-foreground">
                    {compact(dislikes)}
                  </Text>
                ) : null}
              </Pressable>
            </View>
            <Button variant="outline" size="sm" className="h-12" onPress={onShare}>
              <Share2 size={14} color={palette.fg} />
              Share
            </Button>
            <Button
              variant={saved ? "default" : "outline"}
              size="sm"
              onPress={onSave}
              className={saved ? "h-12 bg-brand" : "h-12"}
              textClassName={saved ? "text-black font-semibold" : ""}
            >
              <BookmarkPlus
                size={14}
                color={saved ? "#000" : palette.fg}
              />
              {saved ? "Saved" : "Save"}
            </Button>
            <ReportButton targetType="vod" targetId={vod.id} />
            {paywalled ? null : <WatchTogether targetType="vod" targetId={vod.id} />}
          </View>

          {vod.description ? (
            <View className="rounded-lg border border-border bg-card p-3">
              <Text className="text-sm text-foreground leading-5">
                {vod.description}
              </Text>
            </View>
          ) : null}

          <VodChapters vod={vod} />

          {paywalled && premium ? (
            <PremiumLadder
              tier={premium}
              onBuy={() =>
                router.push(`/(authed)/checkout?plan=${premium.id}` as never)
              }
            />
          ) : null}

          <ReviewsSection targetType="vod" targetId={vod.id} title="Reviews of this video" />

          {/* The comment thread. It was commented out with "no backend
              comments endpoint yet", which stopped being true when the chat
              table started serving recordings. */}
          <VodComments vodId={vod.id} />

          {related && related.length > 0 ? <VodRelated vods={related} /> : null}

        </View>
      </ScrollView>
    </>
  );
}
