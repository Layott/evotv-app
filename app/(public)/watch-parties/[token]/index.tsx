import * as React from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, Text, TextInput, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner-native";

import { ArrowLeft, Send, Share2, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/providers";
import { PartyPlayer, type Received } from "@/components/parties/party-player";
import { usePartyEvents } from "@/hooks/usePartyEvents";
import { useStreamHeartbeat } from "@/hooks/useStreamHeartbeat";
import { useTokens } from "@/lib/theme/tokens";
import { newerState } from "@/lib/parties-sync";
import { ApiError } from "@/lib/api/_client";
import {
  endRoom,
  getPartyMessages,
  getRoom,
  inviteLink,
  joinRoom,
  leaveRoom,
  LOCK_SENTENCE,
  removeGuest,
  sendPartyChat,
  type PartyFrame,
  type PartyMessage,
  type PartyRoom,
} from "@/lib/api/watch-parties";

const say = (err: unknown) => toast.error(err instanceof Error ? err.message : "That did not work. Try again.");

/** The watch party room, and what an invite shows before you are in it. */
export default function WatchPartyScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const key = React.useMemo(() => ["party", token, user?.id ?? null], [token, user?.id]);
  const room = useQuery({
    queryKey: key,
    queryFn: () => getRoom(token ?? ""),
    enabled: Boolean(token) && !isLoading,
    refetchInterval: 30_000,
  });
  const [joining, setJoining] = React.useState(false);
  const refetch = React.useCallback(() => void queryClient.invalidateQueries({ queryKey: key }), [queryClient, key]);

  const join = async () => {
    setJoining(true);
    try {
      queryClient.setQueryData(key, await joinRoom(token ?? ""));
    } catch (err) {
      say(err);
      refetch();
    } finally {
      setJoining(false);
    }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace("/(public)/home" as never));
  const data = room.data;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1 bg-background">
        <View className="flex-row items-center px-2 pt-10">
          <Pressable onPress={back} accessibilityLabel="Back" className="h-11 w-11 items-center justify-center">
            <BackIcon />
          </Pressable>
          <Text className="flex-1 text-base font-semibold text-foreground" numberOfLines={1}>
            {data?.name ?? "Watch party"}
          </Text>
        </View>
        {!data && room.isError ? (
          <View className="gap-3 px-4 pt-6">
            <Text className="text-lg font-bold text-foreground">
              {room.error instanceof ApiError && room.error.status === 404
                ? "That watch party does not exist"
                : "The party did not load"}
            </Text>
            <Button className="h-12" onPress={() => room.refetch()}>
              Try again
            </Button>
          </View>
        ) : !data || joining ? (
          <View className="gap-3 px-4 pt-3">
            {joining ? <Text className="text-sm text-muted-foreground">Joining</Text> : null}
            <Skeleton className="aspect-video w-full" />
            <Skeleton className="h-6 w-1/2" />
          </View>
        ) : data.viewer.isMember ? (
          <Room data={data} refetch={refetch} />
        ) : (
          <Invite data={data} onJoin={join} />
        )}
      </KeyboardAvoidingView>
    </>
  );
}

function BackIcon() {
  const t = useTokens();
  return <ArrowLeft size={20} color={t.fg} />;
}

function Invite({ data, onJoin }: { data: PartyRoom; onJoin: () => void }) {
  const router = useRouter();
  const { media, viewer } = data;
  const full = data.memberCount >= data.maxMembers;
  const lock = media.locked && media.locked !== "sign_in" ? LOCK_SENTENCE[media.locked] : null;
  return (
    <View className="flex-1">
      <ScrollView className="flex-1">
        {media.thumbnailUrl ? (
          <Image source={{ uri: media.thumbnailUrl }} className="aspect-video w-full" resizeMode="cover" />
        ) : null}
        <View className="gap-2 px-4 pt-4">
          <Text className="text-sm text-muted-foreground">Watch party hosted by {data.host.name}</Text>
          <Text className="text-xl font-bold text-foreground">{media.title}</Text>
          <Text className="text-sm text-muted-foreground">
            {data.memberCount} of {data.maxMembers} watching. Everyone watches on their own screen, in step with the
            host, on their own plan.
          </Text>
          {lock || media.isPremium ? (
            <Text className="rounded-lg bg-card p-3 text-sm text-foreground">
              {lock ?? "This is premium content. You need your own plan to watch it; joining does not open it."}
            </Text>
          ) : null}
          {data.ended ? <Text className="font-semibold text-foreground">This watch party has ended.</Text> : null}
          {viewer.removed ? (
            <Text className="font-semibold text-foreground">The host removed you from this watch party.</Text>
          ) : null}
        </View>
      </ScrollView>
      {data.ended || viewer.removed ? null : (
        <View className="px-4 pb-8 pt-3">
          {!viewer.signedIn ? (
            <Button className="h-12" onPress={() => router.push("/(auth)/login" as never)}>
              Sign in to join
            </Button>
          ) : (
            <Button className="h-12" onPress={onJoin} disabled={full && !viewer.isHost}>
              {full && !viewer.isHost ? "This party is full" : "Join the party"}
            </Button>
          )}
        </View>
      )}
    </View>
  );
}

function Room({ data, refetch }: { data: PartyRoom; refetch: () => void }) {
  const { token, media, viewer } = data;
  const router = useRouter();
  const t = useTokens();
  const focused = useIsFocused();
  const [received, setReceived] = React.useState<Received | null>(() =>
    data.sync ? { state: data.sync, at: Date.now() } : null,
  );
  const [messages, setMessages] = React.useState<PartyMessage[] | null>(null);
  const [text, setText] = React.useState("");
  const [confirming, setConfirming] = React.useState(false);
  const scroll = React.useRef<ScrollView>(null);
  const opened = React.useRef(false);
  useStreamHeartbeat(media.id, focused && media.type === "stream");

  const add = React.useCallback((incoming: PartyMessage[]) => {
    setMessages((prev) => {
      const list = prev ?? [];
      const fresh = incoming.filter((m) => !list.some((x) => x.id === m.id));
      return [...list, ...fresh].slice(-200);
    });
  }, []);
  const loadChat = React.useCallback(() => {
    getPartyMessages(token).then(add).catch(say);
  }, [token, add]);
  React.useEffect(loadChat, [loadChat]);

  usePartyEvents(token, focused, (frame: PartyFrame) => {
    if (frame.type === "hello") {
      if (frame.sync) setReceived({ state: frame.sync, at: Date.now() });
      if (opened.current) {
        loadChat();
        refetch();
      }
      opened.current = true;
    } else if (frame.type === "sync") {
      const next = { playing: frame.playing, positionSec: frame.positionSec, seq: frame.seq };
      setReceived((prev) => {
        const state = newerState(prev?.state ?? null, next);
        return state === next ? { state, at: Date.now() } : prev;
      });
    } else if (frame.type === "message") {
      add([frame.message]);
    } else {
      refetch();
    }
  });

  const invite = () => {
    const url = inviteLink(token);
    void Share.share({ message: `Watch ${media.title} with me on EVO TV: ${url}` }).catch(say);
  };

  const leave = async () => {
    if (viewer.isHost && !confirming) {
      setConfirming(true);
      return;
    }
    try {
      await (viewer.isHost ? endRoom(token) : leaveRoom(token));
      if (router.canGoBack()) router.back();
      else router.replace("/(public)/home" as never);
    } catch (err) {
      say(err);
    }
  };

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    try {
      add([await sendPartyChat(token, body)]);
    } catch (err) {
      setText(body);
      say(err);
    }
  };

  return (
    <View className="flex-1">
      {media.src && focused ? (
        <PartyPlayer
          key={media.id}
          token={token}
          media={{ ...media, src: media.src }}
          isHost={viewer.isHost}
          received={received}
        />
      ) : (
        <View className="aspect-video w-full items-center justify-center bg-card px-6">
          <Text className="text-center text-sm font-semibold text-foreground">
            {media.locked ? LOCK_SENTENCE[media.locked] : ""}
          </Text>
        </View>
      )}

      <View className="gap-2 px-4 pt-3">
        <Text className="text-sm text-muted-foreground">
          {viewer.isHost ? "You are hosting." : `Hosted by ${data.host.name}.`}
          {media.isLive ? " Everyone is at the live edge." : ""} {data.members.length} of {data.maxMembers} watching.
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-2">
            {data.members.map((m) => (
              <View key={m.userId} className="h-11 flex-row items-center gap-1 rounded-full bg-card pl-4 pr-1">
                <Text className="pr-3 text-sm text-foreground">
                  {m.name}
                  {m.isHost ? " (host)" : ""}
                  {m.here ? "" : " (away)"}
                </Text>
                {viewer.isHost && !m.isHost ? (
                  <Pressable
                    accessibilityLabel={`Remove ${m.name}`}
                    className="h-11 w-11 items-center justify-center"
                    onPress={() => removeGuest(token, m.userId).then(refetch).catch(say)}
                  >
                    <X size={14} color={t.muted} />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>

      <ScrollView
        ref={scroll}
        className="flex-1 px-4 pt-3"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        {messages === null ? (
          <Text className="text-sm text-muted-foreground">Loading chat</Text>
        ) : messages.length === 0 ? (
          <Text className="text-sm text-muted-foreground">Nobody has said anything yet.</Text>
        ) : (
          messages.map((m) => (
            <Text key={m.id} className="pb-2 text-sm text-foreground">
              <Text className="font-semibold">{m.userName} </Text>
              {m.body}
            </Text>
          ))
        )}
      </ScrollView>

      <View className="gap-2 px-4 pb-6 pt-2">
        <View className="flex-row items-center gap-2">
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={send}
            maxLength={300}
            placeholder="Say something"
            placeholderTextColor={t.muted}
            accessibilityLabel="Message"
            className="h-12 flex-1 rounded-md bg-card px-3 text-foreground"
          />
          <Pressable accessibilityLabel="Send" onPress={send} className="h-12 w-12 items-center justify-center rounded-md bg-secondary">
            <Send size={18} color={t.fg} />
          </Pressable>
        </View>
        <View className="flex-row gap-2">
          {viewer.isHost ? (
            <Button className="h-12 flex-1" onPress={invite}>
              <Share2 size={16} color={t.bg} />
              Invite friends
            </Button>
          ) : null}
          <Button variant="secondary" className={viewer.isHost ? "h-12" : "h-12 flex-1"} onPress={leave}>
            {viewer.isHost ? (confirming ? "Tap again to end" : "End party") : "Leave"}
          </Button>
        </View>
      </View>
    </View>
  );
}
