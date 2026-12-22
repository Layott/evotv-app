import * as React from "react";
import {
  AppState,
  Image,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { TileVideo } from "@/components/multi-stream/tile";
import { withToken } from "@/lib/playback-src";
import { ArrowLeft, Maximize, Plus, Volume2, VolumeX, X } from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/providers";
import {
  getMultiStream,
  getMultiStreamTiles,
  type DeviceClass,
  type MultiStreamHome,
  type Tile,
} from "@/lib/api/multi-stream";
import {
  addStream,
  bringIn,
  clampLayout,
  EMPTY_LAYOUT,
  giveSound,
  isMuted,
  removeStream,
  restoreLayout,
  serializeLayout,
  swapStream,
  toggleBig,
  type Layout,
} from "@/lib/multi-stream/layout";
import { persist } from "@/lib/storage/persist";
import { useTokens } from "@/lib/theme/tokens";

const STORAGE_KEY = "evotv.multiStream";
const REFRESH_MS = 30_000;
/** A tile counts as off screen when less than this share of it shows. */
const VISIBLE_SHARE = 0.25;

/** A new ticket for the same stream must not restart its picture. */
const baseOf = (url: string) => withToken(url, "");

export default function MultiStreamScreen() {
  const palette = useTokens();
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const { add } = useLocalSearchParams<{ add?: string }>();
  const { width, height } = useWindowDimensions();
  const device: DeviceClass = Math.min(width, height) >= 600 ? "desktop" : "phone";

  const focused = useIsFocused();
  const [active, setActive] = React.useState(AppState.currentState !== "background");
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setActive(s === "active"));
    return () => sub.remove();
  }, []);

  const home = useQuery({
    queryKey: ["multi-stream", "home", user?.id ?? null],
    queryFn: getMultiStream,
    enabled: !authLoading,
    refetchInterval: focused && active ? REFRESH_MS : false,
  });
  const access = home.data?.access;
  const limit = home.data?.limits[device] ?? 0;

  const [layout, setLayout] = React.useState<Layout>(EMPTY_LAYOUT);
  const [restored, setRestored] = React.useState(false);
  const [swapping, setSwapping] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (restored || !home.data?.access.allowed) return;
    let cancelled = false;
    const liveIds = home.data.live.map((s) => s.id);
    void persist.get<Layout>(STORAGE_KEY).then((saved) => {
      if (cancelled) return;
      setLayout(restoreLayout(saved ? serializeLayout(saved) : null, liveIds, limit));
      setRestored(true);
    });
    return () => {
      cancelled = true;
    };
  }, [restored, home.data, limit]);

  // The screen stays mounted as a tab, so "Watch several" can name a stream long after the first visit.
  React.useEffect(() => {
    if (!restored || !add || !home.data?.live.some((s) => s.id === add)) return;
    setLayout((l) => bringIn(l, add, limit));
    router.setParams({ add: undefined });
  }, [restored, add, home.data, limit, router]);

  React.useEffect(() => {
    if (restored) void persist.set(STORAGE_KEY, layout);
  }, [layout, restored]);

  React.useEffect(() => {
    if (limit > 0) setLayout((l) => clampLayout(l, limit));
  }, [limit]);

  const ids = layout.ids.slice(0, limit);
  const tiles = useQuery({
    queryKey: ["multi-stream", "tiles", user?.id ?? null, [...ids].sort().join(","), device],
    queryFn: () => getMultiStreamTiles(ids, device),
    enabled: Boolean(access?.allowed) && ids.length > 0,
    refetchInterval: focused && active ? REFRESH_MS : false,
    placeholderData: keepPreviousData,
  });

  // Where each tile sits, to pause the ones scrolled off screen.
  const [scrollY, setScrollY] = React.useState(0);
  const [viewHeight, setViewHeight] = React.useState(height);
  const [gridY, setGridY] = React.useState(0);
  const [spots, setSpots] = React.useState<Record<string, { y: number; h: number }>>({});
  const onScreen = (id: string) => {
    const spot = spots[id];
    if (!spot) return true;
    const top = gridY + spot.y - scrollY;
    const shown = Math.min(top + spot.h, viewHeight) - Math.max(top, 0);
    return shown >= spot.h * VISIBLE_SHARE;
  };
  const measure = (id: string) => (e: LayoutChangeEvent) => {
    const { y, height: h } = e.nativeEvent.layout;
    setSpots((s) => (s[id]?.y === y && s[id]?.h === h ? s : { ...s, [id]: { y, h } }));
  };

  const header = (
    <View className="flex-row items-center gap-2 px-3 pb-2 pt-12">
      <Pressable
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel="Back"
        className="h-12 w-12 items-center justify-center"
      >
        <ArrowLeft color={palette.fg} size={20} />
      </Pressable>
      <Text className="text-xl font-bold text-foreground">Watch several</Text>
    </View>
  );

  const screen = (children: React.ReactNode) => (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: false }} />
      {header}
      {children}
    </View>
  );

  if (authLoading || home.isLoading) {
    return screen(
      <View className="gap-3 px-4">
        <Skeleton className="aspect-video w-full" />
        <Skeleton className="aspect-video w-full" />
      </View>,
    );
  }

  if (!home.data) {
    return screen(
      <Notice title="Multi-stream did not load" text="Check your connection and try again.">
        <Primary label="Try again" onPress={() => void home.refetch()} />
      </Notice>,
    );
  }

  if (!access!.allowed) return screen(<Pitch home={home.data} onSignIn={() => router.push("/(auth)/login")} onPlan={() => router.push("/upgrade")} />);

  const live = home.data.live;
  const choices = live.filter((s) => !ids.includes(s.id));
  const room = ids.length < limit;
  const byId = new Map<string, Tile>((tiles.data ?? []).map((t) => [t.id, t]));
  // The big tile goes first. Order only: each tile keeps its own player.
  const ordered = layout.bigId ? [...ids].sort((a, b) => Number(b === layout.bigId) - Number(a === layout.bigId)) : ids;

  const pick = (id: string) => {
    if (swapping) {
      setLayout((l) => swapStream(l, swapping, id));
      setSwapping(null);
      return;
    }
    setLayout((l) => addStream(l, id, limit));
  };

  return screen(
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 12 }}
      scrollEventThrottle={100}
      onScroll={(e) => setScrollY(e.nativeEvent.contentOffset.y)}
      onLayout={(e) => setViewHeight(e.nativeEvent.layout.height)}
    >
      <Text className="text-sm text-muted-foreground">
        {ids.length < 2
          ? "Each stream you add uses about as much data again."
          : `${ids.length} streams use about ${ids.length} times the data of one. Only the big one goes above 480p.`}
      </Text>

      {ids.length > 0 ? (
        <View onLayout={(e) => setGridY(e.nativeEvent.layout.y)} className="flex-row flex-wrap justify-between gap-y-3">
          {ordered.map((id) => {
            const tile = byId.get(id);
            const big = layout.bigId === id;
            const sound = !isMuted(layout, id);
            const title = tile && tile.state !== "gone" ? tile.title : "Stream";
            const half = device === "desktop" && ids.length > 1 && !big;
            const url = tile?.state === "live" ? (big ? tile.hlsUrl : tile.cappedUrl) : "";
            return (
              <View
                key={id}
                onLayout={measure(id)}
                style={{ width: half ? "49%" : "100%" }}
                className="overflow-hidden rounded-xl bg-card"
              >
                {!tile ? (
                  tiles.isError ? (
                    <TileMessage text="This tile did not load.">
                      <Primary label="Try again" onPress={() => void tiles.refetch()} />
                    </TileMessage>
                  ) : (
                    <Skeleton className="aspect-video w-full rounded-none" />
                  )
                ) : tile.state === "live" ? (
                  focused ? (
                    <TileVideo
                      key={baseOf(url)}
                      streamId={id}
                      url={url}
                      muted={!sound}
                      paused={!active || !onScreen(id)}
                      onTap={() => setLayout((l) => giveSound(l, id))}
                      onDoubleTap={() => setLayout((l) => toggleBig(l, id))}
                    />
                  ) : (
                    <View className="aspect-video w-full bg-black" />
                  )
                ) : (
                  <TileMessage
                    text={tile.state === "locked" ? "This stream is for Premium members." : "This stream has ended."}
                  >
                    {choices.length > 0 ? (
                      <Primary label="Swap for another" onPress={() => setSwapping(id)} />
                    ) : (
                      <Text className="text-sm text-muted-foreground">Nothing else is live right now.</Text>
                    )}
                  </TileMessage>
                )}
                <View className="flex-row items-center gap-1 py-1 pl-3 pr-1">
                  <Text className="flex-1 text-sm font-semibold text-foreground" numberOfLines={1}>
                    {title}
                  </Text>
                  {tile?.state === "live" ? (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={sound ? "Sound is on for this stream" : "Turn on this stream's sound"}
                        accessibilityState={{ selected: sound }}
                        onPress={() => setLayout((l) => giveSound(l, id))}
                        className={`h-11 flex-row items-center gap-1.5 rounded-md px-3 ${sound ? "bg-brand" : "bg-muted"}`}
                      >
                        {sound ? <Volume2 size={16} color="#05191B" /> : <VolumeX size={16} color={palette.fg} />}
                        <Text className={`text-xs font-semibold ${sound ? "text-background" : "text-foreground"}`}>
                          {sound ? "Sound on" : "Muted"}
                        </Text>
                      </Pressable>
                      {ids.length > 1 ? (
                        <IconButton
                          label={big ? "Make this stream smaller" : "Make this stream the big one"}
                          onPress={() => setLayout((l) => toggleBig(l, id))}
                        >
                          <Maximize size={18} color={big ? palette.brand : palette.fg} />
                        </IconButton>
                      ) : null}
                    </>
                  ) : null}
                  <IconButton
                    label={`Remove ${title}`}
                    onPress={() => {
                      setSwapping(null);
                      setLayout((l) => removeStream(l, id));
                    }}
                  >
                    <X size={18} color={palette.fg} />
                  </IconButton>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {live.length === 0 ? (
        <Notice title="Nothing is live right now" text="Come back when a broadcast is on.">
          <Primary label="See the schedule" onPress={() => router.push("/schedule")} />
        </Notice>
      ) : choices.length === 0 ? null : !room && !swapping ? (
        <Text className="text-sm text-muted-foreground">
          This screen shows up to {limit} streams. Remove one to add another.
        </Text>
      ) : (
        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <Text className="text-lg font-semibold text-foreground">
              {swapping ? "Swap in" : ids.length === 0 ? "Pick what to watch" : "Add a stream"}
            </Text>
            {swapping ? (
              <Pressable onPress={() => setSwapping(null)} accessibilityRole="button" className="h-12 justify-center px-3">
                <Text className="text-sm font-semibold text-muted-foreground">Cancel</Text>
              </Pressable>
            ) : null}
          </View>
          {choices.map((s) => (
            <View key={s.id} className="flex-row items-center gap-3 rounded-xl bg-card p-2">
              {s.thumbnailUrl ? (
                <Image source={{ uri: s.thumbnailUrl }} style={{ width: 88, height: 50, borderRadius: 6 }} />
              ) : null}
              <View className="flex-1">
                <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>
                  {s.title}
                </Text>
                <Text className="text-xs text-muted-foreground" numberOfLines={1}>
                  {s.streamerName}
                </Text>
              </View>
              <Primary
                label={swapping ? "Swap" : "Add"}
                icon={<Plus size={16} color="#05191B" />}
                onPress={() => pick(s.id)}
              />
            </View>
          ))}
        </View>
      )}
    </ScrollView>,
  );
}

/** What it is, for anyone who cannot use it yet. Offers nothing to buy unless the plan is on sale. */
function Pitch({ home, onSignIn, onPlan }: { home: MultiStreamHome; onSignIn: () => void; onPlan: () => void }) {
  const { access, limits } = home;
  return (
    <Notice
      title={`Watch several live streams at once with ${access.planName}`}
      text={`Up to ${limits.phone} streams on a phone and ${limits.desktop} on a larger screen. Tap one to hear it, make it the big one, swap another in when a stream ends.`}
    >
      {!access.signedIn ? (
        <Primary label="Sign in" onPress={onSignIn} />
      ) : access.onSale ? (
        <Primary label={`See ${access.planName}`} onPress={onPlan} />
      ) : (
        <Text className="text-center text-sm font-semibold text-foreground">
          {access.planName} is not on sale yet. It is coming.
        </Text>
      )}
    </Notice>
  );
}

function Primary({ label, onPress, icon }: { label: string; onPress: () => void; icon?: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="h-12 flex-row items-center justify-center gap-2 rounded-md bg-brand px-5 active:opacity-80"
    >
      {icon}
      <Text className="text-sm font-semibold text-background">{label}</Text>
    </Pressable>
  );
}

function IconButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="h-12 w-12 items-center justify-center active:opacity-70"
    >
      {children}
    </Pressable>
  );
}

function Notice({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <View className="items-center gap-3 px-6 py-12">
      <Text className="text-center text-xl font-semibold text-foreground">{title}</Text>
      <Text className="text-center text-sm text-muted-foreground">{text}</Text>
      <View className="mt-2">{children}</View>
    </View>
  );
}

function TileMessage({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <View className="aspect-video w-full items-center justify-center gap-3 bg-background px-4">
      <Text className="text-center text-sm font-semibold text-foreground">{text}</Text>
      {children}
    </View>
  );
}
