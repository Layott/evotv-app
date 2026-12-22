import * as React from "react";
import { StatusChip, type ChipTone } from "@/components/common/status-chip";
import { useTokens } from "@/lib/theme/tokens";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { ChevronRight, Package } from "@/components/icons";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/components/providers";
import { listOrdersForUser } from "@/lib/api/orders";
import { readLocalOrders } from "@/components/shop/cart-store";
import { formatNgn, relativeTime } from "@/components/profile/ngn";
import type { Order, OrderStatus } from "@/lib/types";

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Pending",
  paid: "Paid",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

const STATUS_TONE: Record<OrderStatus, ChipTone> = {
  pending: "neutral",
  paid: "positive",
  processing: "neutral",
  shipped: "neutral",
  delivered: "positive",
  cancelled: "danger",
  refunded: "neutral",
};

export default function ProfileOrdersScreen() {
  const palette = useTokens();
  const router = useRouter();
  const { user } = useAuth();
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      const remote = await listOrdersForUser(user.id);
      const local = (readLocalOrders() as Order[]).filter(
        (o) => o.userId === user.id || !o.userId,
      );
      const map = new Map<string, Order>();
      for (const o of [...local, ...remote]) map.set(o.id, o);
      const combined = Array.from(map.values()).sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      if (cancelled) return;
      setOrders(combined);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ title: "Orders" }} />
        <View className="flex-1 items-center justify-center bg-background">
          <Spinner size="large" />
        </View>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "Orders" }} />
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="pb-12"
      >
        <View className="px-4 pt-5 pb-3">
          <View className="flex-row flex-wrap items-center justify-between gap-3">
            <View>
              <Text className="text-2xl font-bold text-foreground">
                Your orders
              </Text>
              <Text className="text-sm text-muted-foreground">
                {orders.length} total
              </Text>
            </View>
            <Button
              variant="outline"
              size="sm"
              onPress={() => router.push("/(public)/shop")}
            >
              <Text className="text-sm font-medium text-foreground">
                Keep shopping
              </Text>
            </Button>
          </View>
        </View>

        {orders.length === 0 ? (
          <View className="mx-4 items-center rounded-2xl bg-card p-10">
            <Package size={36} color={palette.muted} />
            <Text className="mt-3 text-base font-semibold text-foreground">
              No orders yet.
            </Text>
            <Button
              onPress={() => router.push("/(public)/shop")}
              className="mt-4 bg-brand"
              textClassName="text-black"
            >
              Browse shop
            </Button>
          </View>
        ) : (
          <View className="px-4">
            <View className="overflow-hidden rounded-2xl border border-border bg-card">
              {orders.map((o, idx) => {
                const count = o.items.reduce((sum, it) => sum + it.qty, 0);
                return (
                  <Pressable
                    key={o.id}
                    onPress={() =>
                      router.push(`/(authed)/profile/orders/${o.id}`)
                    }
                    className={`flex-row items-center gap-3 p-4 active:bg-muted/40 ${
                      idx > 0 ? "border-t border-border" : ""
                    }`}
                  >
                    <View
                      className="h-10 w-10 items-center justify-center rounded-lg"
                      style={{ backgroundColor: palette.subtle }}
                    >
                      <Package size={16} color={palette.brand} />
                    </View>
                    <View className="min-w-0 flex-1">
                      <View className="flex-row items-center gap-2">
                        <Text
                          className="font-mono text-xs text-foreground"
                          numberOfLines={1}
                        >
                          #{o.id.slice(-8).toUpperCase()}
                        </Text>
                        <StatusChip tone={STATUS_TONE[o.status]}>{STATUS_LABEL[o.status]}</StatusChip>
                      </View>
                      <Text
                        className="mt-0.5 text-xs text-muted-foreground"
                        numberOfLines={1}
                      >
                        {count} {count === 1 ? "item" : "items"} ·{" "}
                        {relativeTime(o.createdAt)}
                      </Text>
                    </View>
                    <Text className="text-sm font-semibold text-foreground">
                      {formatNgn(o.totalNgn)}
                    </Text>
                    <ChevronRight size={16} color={palette.muted} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    </>
  );
}
