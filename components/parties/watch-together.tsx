import * as React from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner-native";

import { Button } from "@/components/ui/button";
import { Users } from "@/components/icons";
import { useAuth } from "@/components/providers";
import { useTokens } from "@/lib/theme/tokens";
import { api } from "@/lib/api/_client";
import { listTiers } from "@/lib/api/subs";
import { startParty, type TargetType } from "@/lib/api/watch-parties";

/**
 * "Watch together". Hidden signed out. Premium Plus starts a party; anyone else is told what it needs, and offered
 * the plan only while it is on sale.
 */
export function WatchTogether({ targetType, targetId }: { targetType: TargetType; targetId: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const t = useTokens();
  const [prompt, setPrompt] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const entitlements = useQuery({
    queryKey: ["entitlements", user?.id ?? null],
    queryFn: () => api<{ hostWatchParty?: boolean }>("/api/me/entitlements"),
    enabled: Boolean(user),
    staleTime: 60_000,
  });
  const tiers = useQuery({ queryKey: ["tiers"], queryFn: listTiers, enabled: prompt });
  const plus = tiers.data?.find((tier) => tier.id === "plus");

  if (!user || !entitlements.data) return null;

  const onPress = async () => {
    if (!entitlements.data?.hostWatchParty) {
      setPrompt(true);
      return;
    }
    setStarting(true);
    try {
      const { token } = await startParty(targetType, targetId);
      router.push(`/watch-parties/${token}` as never);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start the party. Try again.");
    } finally {
      setStarting(false);
    }
  };

  return (
    <>
      <Button variant="secondary" className="h-12" onPress={onPress} disabled={starting}>
        <Users size={16} color={t.fg} />
        {starting ? "Starting" : "Watch together"}
      </Button>
      <Modal visible={prompt} transparent animationType="slide" onRequestClose={() => setPrompt(false)}>
        <Pressable className="flex-1 justify-end" style={{ backgroundColor: "rgba(0,0,0,0.6)" }} onPress={() => setPrompt(false)}>
          <Pressable className="gap-3 rounded-t-2xl bg-card px-5 pb-8 pt-5">
            <Text className="text-lg font-bold text-foreground">Hosting needs Premium Plus</Text>
            <Text className="text-sm text-muted-foreground">
              A Premium Plus member starts the party and up to 20 people watch in step. Anyone signed in can join with
              the invite link.
              {tiers.data && !plus?.onSale ? " Premium Plus is coming. There is nothing to buy yet." : ""}
            </Text>
            <View className="pt-2">
              <Button
                className="h-12"
                onPress={() => {
                  setPrompt(false);
                  if (plus?.onSale) router.push("/upgrade" as never);
                }}
              >
                {plus?.onSale ? "See Premium Plus" : "Got it"}
              </Button>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
