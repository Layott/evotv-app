import * as React from "react";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useTokens } from "@/lib/theme/tokens";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "@/components/icons";

import { isOnSale, listTiers, premiumPlan, type Tier } from "@/lib/api/subs";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { formatNgn, PremiumLadder } from "@/components/premium/premium-ladder";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

/**
 * Upgrade.
 *
 * One main offer, Premium, climbing the selling ladder (R93). The other plans
 * are full-width rows underneath, one tap from the top. No columns, no flag, no
 * checkmarks.
 */

/**
 * The questions. The two about money are answered in the server's own words, so
 * the app never says something the server has stopped doing; an older server
 * sends none, and those questions are left out.
 */
function faqFor(premium: Tier | undefined) {
  const money = [
    { q: "Can I cancel anytime?", a: premium?.promises?.cancel },
    {
      q: "Which payment methods work?",
      a: premium?.renewal
        ? `Renewing automatically: ${premium.renewal.onNote} Without it: ${premium.renewal.offNote}`
        : undefined,
    },
  ];
  return [
    ...money.filter((f): f is { q: string; a: string } => Boolean(f.a)),
    {
      q: "What happens to my account if I stop paying?",
      a: "Nothing is deleted. You drop back to Free, keep your follows, watch history and profile, and the ads come back.",
    },
    {
      q: "Do I need to pay to chat?",
      a: "No. Chat is free on every stream. Supporter and above also lift slow mode.",
    },
    {
      q: "Can I change plans?",
      a: "Yes. Moving up starts as soon as you pay, your old plan is not charged again and its unused days are not refunded. Moving down is paid today and starts when the plan you have paid for ends. With Renew automatically on, the next charge is a month from today.",
    },
  ];
}

/**
 * One plan, full width.
 *
 * The price and the name share a line because they are one fact, and the
 * feature list sits under them as plain sentences. Its button is the quiet one:
 * the page's main action is Premium's.
 */
function PlanRow({ tier, onPress }: { tier: Tier; onPress: () => void }) {
  return (
    <View className="rounded-2xl bg-card p-5 gap-3">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text className="text-lg font-bold text-foreground">{tier.name}</Text>
        <View className="flex-row items-baseline gap-1">
          <Text className="text-2xl font-bold text-foreground">
            {formatNgn(tier.priceNgn)}
          </Text>
          <Text className="text-xs text-muted-foreground">/month</Text>
        </View>
      </View>

      <View className="gap-1.5">
        {tier.features.map((f) => (
          <Text key={f} className="text-sm text-muted-foreground leading-5">
            {f}
          </Text>
        ))}
      </View>

      <Button
        className="mt-1 h-12 w-full bg-secondary"
        textClassName="text-foreground font-semibold"
        onPress={onPress}
      >
        {tier.cta}
      </Button>
    </View>
  );
}

export default function UpgradeScreen() {
  const palette = useTokens();
  const router = useRouter();
  const { includedPlans, loading: checking } = useEntitlements();
  const tiersQ = useQuery({ queryKey: ["tiers"], queryFn: () => listTiers() });

  const tiers = tiersQ.data ?? [];
  const premium = premiumPlan(tiers);
  // Nothing the account already carries is offered for money.
  const otherPlans = tiers.filter(
    (t) => isOnSale(t) && t.id !== premium?.id && !includedPlans.includes(t.id) && !checking,
  );
  const scroller = React.useRef<ScrollView>(null);
  const othersAt = React.useRef(0);

  const goToCheckout = (planId: string) => {
    router.push(`/(authed)/checkout?plan=${planId}` as never);
  };

  return (
    <>
      <Stack.Screen options={{ title: "Upgrade" }} />
      <ScrollView
        ref={scroller}
        className="flex-1 bg-background"
        contentContainerStyle={{ paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="px-4 pt-4">
          <Pressable
            onPress={() => router.back()}
            className="flex-row items-center gap-1 active:opacity-70"
          >
            <ArrowLeft size={13} color={palette.muted} />
            <Text className="text-xs text-muted-foreground">Back</Text>
          </Pressable>
        </View>

        {/* `isPending`, not `isLoading`. In React Query v5 `isLoading` is
            `isPending && isFetching`, so between two retries of a failing
            request all three of isLoading, isError and data are falsy at once
            and the page fell straight through to the success branch with an
            empty array: no plans, no spinner, no error, just a heading and an
            FAQ. Caught by loading the screen against an origin the API does not
            allow, which is what a phone on a bad connection looks like. */}
        {tiersQ.isPending ? (
          <View className="items-center py-16">
            <Spinner size="large" />
          </View>
        ) : tiersQ.isError || !premium ? (
          <View className="px-4 pt-10 gap-3">
            <Text className="text-base font-semibold text-foreground">
              Plans are not loading
            </Text>
            <Text className="text-sm text-muted-foreground leading-5">
              We could not reach the server. Everything on EVO TV is still free
              to watch while this is down.
            </Text>
            <Button
              className="bg-secondary self-start"
              textClassName="text-foreground font-semibold"
              onPress={() => tiersQ.refetch()}
            >
              Try again
            </Button>
          </View>
        ) : (
          <>
            <View className="px-4 pt-6">
              <PremiumLadder
                tier={premium}
                onBuy={() => goToCheckout(premium.id)}
                aside={
                  otherPlans.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => scroller.current?.scrollTo({ y: othersAt.current })}
                      className="min-h-11 justify-center active:opacity-70"
                    >
                      <Text className="text-sm font-semibold text-brand">
                        {otherPlans.map((t) => `${t.name} ${formatNgn(t.priceNgn)}`).join(" or ")}
                      </Text>
                    </Pressable>
                  ) : null
                }
              />
            </View>

            <Text className="text-xs text-muted-foreground text-center mt-4 px-6">
              Paystack handles the payment. Cancel any time.
            </Text>

            {otherPlans.length > 0 ? (
              <View
                className="px-4 pt-12 gap-3"
                onLayout={(e) => {
                  othersAt.current = e.nativeEvent.layout.y;
                }}
              >
                <Text className="text-base font-semibold text-foreground">Other plans</Text>
                {otherPlans.map((t) => (
                  <PlanRow key={t.id} tier={t} onPress={() => goToCheckout(t.id)} />
                ))}
              </View>
            ) : null}
          </>
        )}

        <View className="px-4 pt-12 gap-3">
          <Text className="text-base font-semibold text-foreground">
            Frequently asked
          </Text>
          <View className="rounded-2xl bg-card px-4">
            <Accordion type="single" collapsible>
              {faqFor(premium).map((f, i) => (
                <AccordionItem key={f.q} value={`q-${i}`}>
                  <AccordionTrigger>{f.q}</AccordionTrigger>
                  <AccordionContent>{f.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </View>
        </View>
      </ScrollView>
    </>
  );
}
