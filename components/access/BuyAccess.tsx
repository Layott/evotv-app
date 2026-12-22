import * as React from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner-native";

import { Lock } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/providers";
import { buyOption, getItemSale, type BuyOption, type SaleItemType } from "@/lib/api/access";
import { useTokens } from "@/lib/theme/tokens";
import { formatDateOnly } from "@/lib/utils";

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

function describe(o: BuyOption): string {
  const length =
    o.accessDays === null ? "Yours to keep" : o.accessDays === 1 ? "Access for 1 day" : `Access for ${o.accessDays} days`;
  return `${o.label}. ${length}${o.includesReplay ? ", replay included" : ""}.`;
}

/**
 * Buying one video. Renders nothing for an item that is not sold. The first
 * option is the main button; the admin's order decides which that is.
 */
export function BuyAccess({ itemType, itemId, title }: { itemType: SaleItemType; itemId: string; title: string }) {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();

  const q = useQuery({
    queryKey: ["item-sale", itemType, itemId, isAuthenticated],
    queryFn: () => getItemSale(itemType, itemId),
    enabled: itemId.length > 0,
    refetchInterval: 60_000,
  });

  const buy = useMutation({
    mutationFn: async (optionId: string) => {
      const { redirectUrl } = await buyOption(optionId);
      await WebBrowser.openBrowserAsync(redirectUrl);
    },
    // Whether the money arrived is the server's to say: ask again for the item and its video.
    onSettled: () => void qc.invalidateQueries(),
    onError: (e: Error) => toast.error(e.message),
  });

  const sale = q.data;
  if (!sale?.paid) return null;

  if (sale.access) {
    return (
      <View className="rounded-xl bg-card px-4 py-3">
        <Text className="text-sm font-semibold text-foreground">
          {sale.access.grant === "member"
            ? "Included in your plan"
            : sale.access.grant === "staff"
              ? "Open to you as staff"
              : sale.access.expiresAt === null
                ? "Yours to keep"
                : `Your access ends on ${formatDateOnly(sale.access.expiresAt)}`}
        </Text>
      </View>
    );
  }

  const [main, ...others] = sale.options;
  const press = (optionId: string) =>
    isAuthenticated ? buy.mutate(optionId) : router.push("/(auth)/login");

  return (
    <View className="gap-3 rounded-2xl bg-card p-4">
      <Text className="text-lg font-bold text-foreground">Watch {title}</Text>
      <Text className="text-sm text-muted-foreground">
        {main ? "Pay once and watch it on your account, in the app or on the web." : "This replay is not sold on its own."}
        {sale.includedFor === "premium" ? " Premium and Premium Plus members watch it free." : ""}
        {sale.includedFor === "plus" ? " Premium Plus members watch it free." : ""}
      </Text>
      {main ? (
        <>
          <Button className="h-12 bg-brand" textClassName="text-black font-semibold" disabled={buy.isPending} onPress={() => press(main.id)}>
            {isAuthenticated ? `Buy for ${naira(main.priceNgn)}` : `Sign in to buy for ${naira(main.priceNgn)}`}
          </Button>
          <Text className="text-xs text-muted-foreground">{describe(main)}</Text>
          {others.map((o) => (
            <View key={o.id} className="flex-row items-center justify-between gap-3 rounded-xl bg-background px-3 py-2">
              <View className="flex-1">
                <Text className="text-sm font-semibold text-foreground">{naira(o.priceNgn)}</Text>
                <Text className="text-xs text-muted-foreground">{describe(o)}</Text>
              </View>
              <Button variant="secondary" className="h-11" disabled={buy.isPending} onPress={() => press(o.id)}>
                {isAuthenticated ? "Buy" : "Sign in to buy"}
              </Button>
            </View>
          ))}
          <Text className="text-xs text-muted-foreground">{sale.promises.once}</Text>
          <Text className="text-xs text-muted-foreground">
            {sale.promises.cancelled} {sale.promises.refund}
          </Text>
          <Button variant="ghost" onPress={() => router.push("/terms" as never)}>
            Terms
          </Button>
        </>
      ) : null}
    </View>
  );
}

/** What stands where the player would be, for an item this account has not bought. */
export function LockedForSale() {
  const palette = useTokens();
  return (
    <View className="aspect-video w-full items-center justify-center bg-black px-8">
      <Lock color={palette.muted} size={24} />
      <Text className="mt-3 text-center text-base font-semibold text-white">Buy access below to watch this.</Text>
    </View>
  );
}
