import * as React from "react";
import { useEntitlements } from "@/hooks/useEntitlements";
import { Linking, Pressable, Text, View } from "react-native";

import { ReviewsSection } from "@/components/reviews/ReviewsSection";
import type { Tier } from "@/lib/api/subs";
import { formatDateOnly } from "@/lib/utils";

/**
 * The Premium selling ladder (R93): what you get, the price against things
 * already paid for, reviews, then the fears beside the button.
 *
 * Every price, comparison and promise comes from `/api/tiers`. A rung the
 * server does not send is not shown.
 */

export function formatNgn(n: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(n);
}

function BuyButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="h-12 items-center justify-center rounded-xl bg-brand active:opacity-80"
    >
      <Text className="text-base font-semibold text-primary-foreground">{label}</Text>
    </Pressable>
  );
}

export function PremiumLadder({
  tier,
  onBuy,
  aside,
}: {
  tier: Tier;
  onBuy: () => void;
  /** Shown under the headline: the way to the other plans. */
  aside?: React.ReactNode;
}) {
  const { premiumContent: has, loading } = useEntitlements();
  const button = has || loading ? null : <BuyButton label={tier.cta} onPress={onBuy} />;
  const promises = [
    tier.promises?.cancel,
    tier.promises?.refund,
    tier.promises?.reminder,
  ].filter((p): p is string => !!p);

  return (
    <View className="gap-10">
      <View className="gap-3">
        <Text className="text-2xl font-bold text-foreground">
          Watch EVO TV in HD with no ad breaks
        </Text>
        <View className="gap-1.5">
          {tier.features.map((f) => (
            <Text key={f} className="text-sm leading-5 text-muted-foreground">
              {f}
            </Text>
          ))}
        </View>
        {has ? (
          <Text className="text-sm font-semibold text-brand">You have Premium.</Text>
        ) : null}
        {aside}
      </View>

      <View className="gap-4">
        <View className="flex-row items-baseline gap-2">
          <Text className="text-3xl font-bold text-foreground">
            {formatNgn(tier.priceNgn)}
          </Text>
          <Text className="text-sm text-muted-foreground">
            for {tier.periodDays} days of {tier.name}
          </Text>
        </View>
        {tier.comparisons && tier.comparisons.length > 0 ? (
          <View className="gap-3 rounded-2xl bg-card p-4">
            <Text className="text-sm font-semibold text-foreground">
              For comparison
            </Text>
            {tier.comparisons.map((c) => (
              <Pressable
                key={c.item}
                onPress={() => void Linking.openURL(c.sourceUrl)}
                accessibilityRole="link"
                className="min-h-11 justify-center active:opacity-70"
              >
                <View className="flex-row items-baseline justify-between gap-3">
                  <Text className="flex-1 text-sm text-foreground">{c.item}</Text>
                  <Text className="text-sm font-semibold text-foreground">
                    {formatNgn(c.priceNgn)}
                  </Text>
                </View>
                <Text className="text-xs text-muted-foreground">
                  {c.source}, checked {formatDateOnly(c.checkedOn)}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {button}
      </View>

      <View className="gap-4">
        <ReviewsSection targetType="plan" targetId={tier.id} title="Premium reviews" />
        {button}
      </View>

      {promises.length > 0 ? (
        <View className="gap-4">
          <View className="gap-2">
            {promises.map((p) => (
              <Text key={p} className="text-sm leading-5 text-foreground">
                {p}
              </Text>
            ))}
          </View>
          {button}
        </View>
      ) : null}
    </View>
  );
}
