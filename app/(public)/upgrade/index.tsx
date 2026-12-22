import * as React from "react";
import { useTokens } from "@/lib/theme/tokens";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "@/components/icons";

import { isOnSale, listTiers, type Tier } from "@/lib/api/subs";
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
 * This was three columns with a "Most popular" flag on the middle one, which
 * is the pricing-table shape the no-vibecoded-look rule bans by name, and it
 * was also dishonest in two ways.
 *
 * The flag claimed a fact nobody has measured: there is no data on which plan
 * sells, so "most popular" was decoration wearing the clothes of evidence.
 *
 * And the ladder flattened two different decisions into one row. Supporter and
 * Premium are a viewer choosing how much of the ads to remove. Pro is a creator
 * buying analytics, an ingest slot and API access - a different person, a
 * different reason, eight times the price. Putting them side by side asks a
 * viewer to compare a plan that is not for them, which is exactly what makes a
 * three-tier table read as a template rather than a page about this product.
 *
 * So the page is ordered by who is reading it: Premium climbs the selling ladder
 * (R93), then the smaller viewer plans as full-width rows, then a separate
 * section for creators. No columns, no flag, no checkmarks.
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
      a: "No. Chat is free on every stream. Premium also lifts slow mode.",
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
        className="mt-1 h-11 w-full bg-secondary"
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
  const tiersQ = useQuery({ queryKey: ["tiers"], queryFn: () => listTiers() });

  const tiers = tiersQ.data ?? [];
  const premium = tiers.find((t) => t.id === "premium" && isOnSale(t));
  // Split by who the plan is for rather than by price. Anything that is not
  // free, not Premium and not the creator plan is a viewer plan, so a new
  // middle tier appears here on its own without a code change.
  const otherPlans = tiers.filter(
    (t) => isOnSale(t) && t.id !== "pro" && t.id !== "premium",
  );
  const creatorPlan = tiers.find((t) => t.id === "pro" && isOnSale(t));

  const goToCheckout = (planId: string) => {
    router.push(`/(authed)/checkout?plan=${planId}` as never);
  };

  return (
    <>
      <Stack.Screen options={{ title: "Upgrade" }} />
      <ScrollView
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
              <PremiumLadder tier={premium} onBuy={() => goToCheckout(premium.id)} />
            </View>

            <Text className="text-xs text-muted-foreground text-center mt-4 px-6">
              Paystack handles the payment. Cancel any time.
            </Text>

            {otherPlans.length > 0 ? (
              <View className="px-4 pt-12 gap-3">
                <Text className="text-base font-semibold text-foreground">
                  A smaller plan
                </Text>
                {otherPlans.map((t) => (
                  <PlanRow key={t.id} tier={t} onPress={() => goToCheckout(t.id)} />
                ))}
              </View>
            ) : null}

            {/* Creators, kept apart on purpose. Same data, different reader. */}
            {creatorPlan ? (
              <View className="px-4 pt-12 gap-3">
                <Text className="text-base font-semibold text-foreground">
                  Streaming on EVO TV?
                </Text>
                <Text className="text-sm text-muted-foreground leading-5">
                  {creatorPlan.tagline}
                </Text>
                <PlanRow
                  tier={creatorPlan}
                  onPress={() => goToCheckout(creatorPlan.id)}
                />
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
