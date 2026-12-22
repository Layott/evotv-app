import * as React from "react";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useTokens } from "@/lib/theme/tokens";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { BadgeCheck, Check, ShieldCheck } from "@/components/icons";
import { toast } from "sonner-native";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/components/providers";
import {
  CART_KEY,
  clearCart,
  getCart,
  pushLocalOrder,
  type CartLine,
} from "@/components/shop/cart-store";
import { syncRemove } from "@/lib/storage/persist";
import { DiscountField } from "@/components/shop/discount-field";
import { useCartQuote } from "@/components/shop/use-cart-quote";
import { getProductById } from "@/lib/api/products";
import { createOrder } from "@/lib/api/orders";
import { initPlanCheckout } from "@/lib/api/payments";
import { getPlanState, isOnSale, listTiers } from "@/lib/api/subs";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api/_client";
import * as WebBrowser from "expo-web-browser";
import { formatNgn } from "@/components/profile/ngn";
import type { Product } from "@/lib/types";

const NG_STATES = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
  "FCT Abuja",
];

interface ResolvedLine extends CartLine {
  product: Product;
  unit: number;
  subtotal: number;
  variantLabel: string | null;
}

interface ShippingFields {
  fullName: string;
  phone: string;
  address1: string;
  address2: string;
  city: string;
  state: string;
  country: string;
}

const PHONE_REGEX = /^\+234[0-9\s-]{7,}$/;

export default function CheckoutScreen() {
  const palette = useTokens();
  const router = useRouter();
  const { includedPlans } = useEntitlements();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ plan?: string }>();
  const isSubscription = !!params.plan;
  // The plan and its price come from the server's ladder; a plan that is not on
  // sale gets no pay button.
  const tiersQ = useQuery({
    queryKey: ["tiers"],
    queryFn: () => listTiers(),
    enabled: isSubscription,
  });
  const planTier = tiersQ.data?.find((t) => t.id === params.plan && isOnSale(t));
  // What this payment changes about a plan they already hold, in the server's
  // words. An older server sends none.
  const planQ = useQuery({
    queryKey: ["plan-change", params.plan],
    queryFn: () => getPlanState(params.plan),
    enabled: isSubscription && !!user,
  });
  const change = planQ.data?.change;

  const [lines, setLines] = React.useState<CartLine[]>([]);
  const [products, setProducts] = React.useState<Record<string, Product>>({});
  const [loading, setLoading] = React.useState(true);
  const [processing, setProcessing] = React.useState(false);
  // Ticked to start with (owner, 22 December 2026).
  const [autoRenew, setAutoRenew] = React.useState(true);

  const [fields, setFields] = React.useState<ShippingFields>({
    fullName: user?.displayName ?? "",
    phone: "+234 ",
    address1: "",
    address2: "",
    city: "",
    state: "Lagos",
    country: "Nigeria",
  });
  const [errors, setErrors] = React.useState<Partial<Record<keyof ShippingFields, string>>>({});

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const l = getCart();
      setLines(l);
      const entries = await Promise.all(
        l.map(async (x) => {
          const p = await getProductById(x.productId);
          return p ? ([x.productId, p] as const) : null;
        }),
      );
      if (cancelled) return;
      const map: Record<string, Product> = {};
      for (const e of entries) if (e) map[e[0]] = e[1];
      setProducts(map);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const resolved: ResolvedLine[] = lines
    .map((l) => {
      const p = products[l.productId];
      if (!p) return null;
      const variant = l.variantId
        ? p.variants.find((v) => v.id === l.variantId)
        : null;
      const unit = variant?.priceNgn ?? p.priceNgn;
      return {
        ...l,
        product: p,
        unit,
        subtotal: unit * l.qty,
        variantLabel: variant?.label ?? null,
      };
    })
    .filter((r): r is ResolvedLine => r !== null);

  const cart = useCartQuote(isSubscription ? [] : resolved);
  const { quote } = cart;
  const subtotal = isSubscription ? (planTier?.priceNgn ?? 0) : quote?.subtotalNgn;
  const shipping = isSubscription ? 0 : quote?.shippingNgn;
  const total = isSubscription ? subtotal : quote?.totalNgn;
  const money = (value: number | undefined) => (value === undefined ? "..." : formatNgn(value));
  // Reused while the same order is being retried, new as soon as it changes.
  const attempt = React.useRef({ body: "", key: "" });

  function validate(): boolean {
    if (isSubscription) return true;
    const next: Partial<Record<keyof ShippingFields, string>> = {};
    if (fields.fullName.trim().length < 2) next.fullName = "Full name required";
    if (!PHONE_REGEX.test(fields.phone.trim()))
      next.phone = "Format: +234 8XX XXX XXXX";
    if (fields.address1.trim().length < 3)
      next.address1 = "Address required";
    if (fields.city.trim().length < 2) next.city = "City required";
    if (fields.state.trim().length < 2) next.state = "State required";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function finishOrder() {
    if (!validate()) {
      toast.error("Fix shipping details first");
      return;
    }
    setProcessing(true);

    // Subscription path → POST /api/payments/init. Backend records the
    // plan upgrade attempt + initialises Paystack/mock. Returns the
    // hosted-page redirect URL; opening it confirms the upgrade and
    // bumps the user's role to `premium` once the provider callback
    // lands.
    if (isSubscription) {
      if (!planTier) return;
      try {
        const res = await initPlanCheckout({
          plan: planTier.id,
          // No box on screen (an older backend) means no monthly charge.
          autoRenew: Boolean(planTier.renewal) && autoRenew,
        });
        if (res.redirectUrl) {
          try {
            await WebBrowser.openBrowserAsync(res.redirectUrl);
          } catch {
            /* user dismissed - payment stays pending; they can retry */
          }
        }
        setProcessing(false);
        toast.success(`${planTier.name} upgrade started`);
        router.replace("/(public)/home");
      } catch (err) {
        setProcessing(false);
        if (err instanceof ApiError) {
          const body = err.body as { error?: string; code?: string } | null;
          const body409 = err.body as { message?: string } | null;
          if (body?.code === "TIER_NOT_ON_SALE") {
            toast.error("That plan is not available right now.");
          } else if (err.status === 401) {
            toast.error("Sign in again to upgrade");
          } else if (body?.code === "ALREADY_RENEWING" || body?.code === "CHECKOUT_PENDING") {
            toast.error(body409?.message ?? "You already renew every month. See Billing.");
          } else if (body?.code === "RENEWAL_STOP_FAILED") {
            toast.error("We could not reach Paystack. Nothing was charged.");
          } else if (body?.code === "PAYMENT_UNAVAILABLE") {
            toast.error("We could not reach Paystack. Nothing was charged.");
          } else if (err.status === 422) {
            toast.error(body?.error ?? "Invalid plan");
          } else {
            toast.error("Upgrade failed - please try again");
          }
          return;
        }
        toast.error("Network error - please try again");
      }
      return;
    }

    // Real /api/orders flow for product cart.
    try {
      const order = {
        discountCode: quote?.discountCode ?? undefined,
        items: resolved.map((r) => ({
          productId: r.product.id,
          variantId: r.variantId,
          qty: r.qty,
        })),
        shipping: {
          fullName: fields.fullName || user?.displayName || "Customer",
          phone: fields.phone,
          address1: fields.address1,
          address2: fields.address2 || undefined,
          city: fields.city,
          state: fields.state,
          country: fields.country || "Nigeria",
        },
      };
      const body = JSON.stringify(order);
      if (attempt.current.body !== body) {
        attempt.current = {
          body,
          key: `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`,
        };
      }
      const res = await createOrder({ ...order, idempotencyKey: attempt.current.key });

      // Cart is consumed once the order row is created, regardless of
      // payment outcome. If payment fails the user can pay from
      // /(authed)/order/[id] later.
      clearCart();
      syncRemove(CART_KEY);
      pushLocalOrder(res.order);

      if (res.redirectUrl) {
        // Mock provider: confirm-payment URL with `mock=1` - opening it
        // auto-completes the order. Paystack: redirects to their hosted
        // page. Both paths converge on /(authed)/order/[id] after.
        try {
          await WebBrowser.openBrowserAsync(res.redirectUrl);
        } catch {
          /* user dismissed the browser - order stays pending */
        }
      }

      setProcessing(false);
      toast.success("Order placed");
      router.replace(`/(authed)/order/${res.order.id}`);
    } catch (err) {
      setProcessing(false);
      if (err instanceof ApiError) {
        const body = err.body as { error?: string; code?: string } | null;
        if (body?.code?.startsWith("CODE_") || body?.code === "RATE_LIMITED") {
          // The server's own sentence says what is wrong with the code.
          toast.error(err.message);
          cart.retry();
        } else if (body?.code === "PAYMENT_UNAVAILABLE") {
          toast.error(err.message);
        } else if (err.status === 409 && body?.code === "out_of_stock") {
          toast.error("One of your items just sold out");
        } else if (err.status === 422) {
          toast.error(body?.error ?? "Invalid order");
        } else if (err.status === 401) {
          toast.error("Sign in again to place the order");
        } else {
          toast.error("Order failed - please try again");
        }
        return;
      }
      toast.error("Network error - please try again");
    }
  }

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ title: "Checkout" }} />
        <View className="flex-1 items-center justify-center bg-background">
          <Spinner size="large" />
        </View>
      </>
    );
  }

  // Staff and comped accounts are never asked to pay for what they have.
  if (isSubscription && planTier && includedPlans.includes(planTier.id)) {
    return (
      <>
        <Stack.Screen options={{ title: "Checkout" }} />
        <View className="flex-1 items-center justify-center bg-background px-4">
          <Text className="text-center text-xl font-bold text-foreground">
            Your account already includes {planTier.name}
          </Text>
          <Button
            onPress={() => router.replace("/")}
            className="mt-5 h-12 bg-brand"
            textClassName="text-black"
          >
            Back to home
          </Button>
        </View>
      </>
    );
  }

  // A link to a plan that is not sold must not offer a pay button.
  if (isSubscription && !planTier) {
    return (
      <>
        <Stack.Screen options={{ title: "Checkout" }} />
        <View className="flex-1 items-center justify-center bg-background px-4">
          {tiersQ.isPending ? (
            <Spinner size="large" />
          ) : (
            <>
              <Text className="text-center text-xl font-bold text-foreground">
                {tiersQ.isError
                  ? "Plans are not loading"
                  : "That plan is not available right now"}
              </Text>
              <Button
                onPress={() => router.replace("/(public)/upgrade")}
                className="mt-5 h-12 bg-brand"
                textClassName="text-black"
              >
                See Premium
              </Button>
            </>
          )}
        </View>
      </>
    );
  }

  if (!isSubscription && resolved.length === 0) {
    return (
      <>
        <Stack.Screen options={{ title: "Checkout" }} />
        <View className="flex-1 items-center justify-center bg-background px-4">
          <Text className="text-xl font-bold text-foreground">
            Your cart is empty
          </Text>
          <Text className="mt-1 text-sm text-muted-foreground">
            Add items before checking out.
          </Text>
          <Button
            onPress={() => router.replace("/(public)/shop")}
            className="mt-5 h-12 bg-brand"
            textClassName="text-black"
          >
            Go to shop
          </Button>
        </View>
      </>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{ title: planTier ? `Confirm ${planTier.name}` : "Checkout" }}
      />
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="pb-12"
        keyboardShouldPersistTaps="handled"
      >
        <View className="px-4 pt-5">
          <Text className="text-2xl font-bold text-foreground">
            {planTier ? `Confirm ${planTier.name}` : "Checkout"}
          </Text>
        </View>

        {/* Order summary first on mobile */}
        <View className="mt-4 px-4">
          <View className="rounded-2xl border border-border bg-card p-5">
            <Text className="text-base font-semibold text-foreground">
              Order summary
            </Text>
            <View className="mt-3">
              {isSubscription ? (
                <View className="flex-row items-center gap-3 py-3">
                  <View
                    className="h-14 w-14 items-center justify-center overflow-hidden rounded-lg bg-muted">
                    <BadgeCheck size={24} color={palette.brand} />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-foreground">
                      EVO TV {planTier?.name}
                    </Text>
                    <Text className="text-xs text-muted-foreground">
                      {autoRenew && planTier?.renewal
                        ? "Renews every month"
                        : `One payment for ${planTier?.periodDays} days`}
                    </Text>
                  </View>
                  <Text className="text-sm font-semibold text-foreground">
                    {money(subtotal)}
                  </Text>
                </View>
              ) : (
                resolved.map((r, i) => (
                  <View
                    key={`${r.productId}-${r.variantId ?? ""}`}
                    className={`flex-row items-center gap-3 py-3 ${
                      i > 0 ? "border-t border-border" : ""
                    }`}
                  >
                    <View className="h-14 w-14 overflow-hidden rounded-lg bg-muted">
                      <Image
                        source={r.product.images[0] ?? undefined}
                        style={{ width: "100%", height: "100%" }}
                        contentFit="cover"
                      />
                    </View>
                    <View className="min-w-0 flex-1">
                      <Text
                        className="text-sm font-semibold text-foreground"
                        numberOfLines={1}
                      >
                        {r.product.name}
                      </Text>
                      <Text className="text-xs text-muted-foreground">
                        {r.variantLabel ? `${r.variantLabel} · ` : ""}Qty {r.qty}
                      </Text>
                    </View>
                    <Text className="text-sm font-semibold text-foreground">
                      {formatNgn(r.subtotal)}
                    </Text>
                  </View>
                ))
              )}
            </View>

            <View className="mt-3 gap-2 border-t border-border pt-3">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm text-muted-foreground">Subtotal</Text>
                <Text className="text-sm text-foreground">
                  {money(subtotal)}
                </Text>
              </View>
              {!isSubscription && quote?.discountNgn ? (
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm text-muted-foreground">Discount</Text>
                  <Text className="text-sm" style={{ color: palette.brand }}>
                    -{formatNgn(quote.discountNgn)}
                  </Text>
                </View>
              ) : null}
              {!isSubscription ? (
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm text-muted-foreground">Shipping</Text>
                  <Text className="text-sm text-foreground">
                    {shipping === 0 ? (
                      <Text style={{ color: palette.brand }}>Free</Text>
                    ) : (
                      money(shipping)
                    )}
                  </Text>
                </View>
              ) : null}
              <View className="flex-row items-center justify-between border-t border-border pt-3">
                <Text className="text-base font-bold text-foreground">
                  Total
                </Text>
                <Text className="text-base font-bold text-foreground">
                  {money(total)}
                </Text>
              </View>
            </View>
            {!isSubscription ? <DiscountField cart={cart} /> : null}
          </View>
        </View>

        {isSubscription && planTier?.renewal ? (
          <View className="mt-4 px-4">
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: autoRenew }}
              accessibilityLabel={planTier.renewal.label}
              onPress={() => setAutoRenew((v) => !v)}
              className="min-h-11 flex-row items-start gap-3 rounded-2xl bg-card p-5"
            >
              <View
                className={`h-6 w-6 items-center justify-center rounded-md ${
                  autoRenew ? "bg-brand" : "bg-muted"
                }`}
              >
                {autoRenew ? <Check size={16} color="#000000" /> : null}
              </View>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-foreground">
                  {planTier.renewal.label}
                </Text>
                <Text className="text-xs leading-5 text-muted-foreground">
                  {autoRenew ? planTier.renewal.onNote : planTier.renewal.offNote}
                </Text>
              </View>
            </Pressable>
          </View>
        ) : null}

        {/* Shipping (cart only) */}
        {!isSubscription ? (
          <View className="mt-4 px-4">
            <View className="rounded-2xl border border-border bg-card p-5">
              <Text className="text-base font-semibold text-foreground">
                Shipping address
              </Text>

              <View className="mt-4 gap-3">
                <View className="gap-1.5">
                  <Label>Full name</Label>
                  <Input
                    value={fields.fullName}
                    onChangeText={(v) =>
                      setFields((s) => ({ ...s, fullName: v }))
                    }
                  />
                  {errors.fullName ? (
                    <Text className="text-xs" style={{ color: "#f87171" }}>
                      {errors.fullName}
                    </Text>
                  ) : null}
                </View>
                <View className="gap-1.5">
                  <Label>Phone</Label>
                  <Input
                    placeholder="+234 8XX XXX XXXX"
                    keyboardType="phone-pad"
                    value={fields.phone}
                    onChangeText={(v) =>
                      setFields((s) => ({ ...s, phone: v }))
                    }
                  />
                  {errors.phone ? (
                    <Text className="text-xs" style={{ color: "#f87171" }}>
                      {errors.phone}
                    </Text>
                  ) : null}
                </View>
                <View className="gap-1.5">
                  <Label>Address line 1</Label>
                  <Input
                    value={fields.address1}
                    onChangeText={(v) =>
                      setFields((s) => ({ ...s, address1: v }))
                    }
                  />
                  {errors.address1 ? (
                    <Text className="text-xs" style={{ color: "#f87171" }}>
                      {errors.address1}
                    </Text>
                  ) : null}
                </View>
                <View className="gap-1.5">
                  <Label>Address line 2 (optional)</Label>
                  <Input
                    value={fields.address2}
                    onChangeText={(v) =>
                      setFields((s) => ({ ...s, address2: v }))
                    }
                  />
                </View>
                <View className="flex-row gap-3">
                  <View className="flex-1 gap-1.5">
                    <Label>City</Label>
                    <Input
                      value={fields.city}
                      onChangeText={(v) =>
                        setFields((s) => ({ ...s, city: v }))
                      }
                    />
                    {errors.city ? (
                      <Text className="text-xs" style={{ color: "#f87171" }}>
                        {errors.city}
                      </Text>
                    ) : null}
                  </View>
                  <View className="flex-1 gap-1.5">
                    <Label>State</Label>
                    <Select
                      value={fields.state}
                      onValueChange={(v) =>
                        setFields((s) => ({ ...s, state: v }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {NG_STATES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </View>
                </View>
                <View className="gap-1.5">
                  <Label>Country</Label>
                  <Input
                    value={fields.country}
                    editable={false}
                    onChangeText={(v) =>
                      setFields((s) => ({ ...s, country: v }))
                    }
                  />
                </View>
              </View>
            </View>
          </View>
        ) : null}

        {/* Payment */}
        <View className="mt-4 px-4">
          <View className="rounded-2xl border border-border bg-card p-5">
            <Text className="text-base font-semibold text-foreground">
              Payment
            </Text>
            <View className="mt-4 rounded-xl border border-border bg-background p-4">
              <View className="flex-row items-center gap-3">
                <View
                  className="h-9 w-9 items-center justify-center rounded-lg"
                  style={{ backgroundColor: "#011B33" }}
                >
                  <Text
                    className="text-base font-extrabold"
                    style={{ color: "#00C3F7" }}
                  >
                    P
                  </Text>
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-foreground">
                    Pay with Paystack
                  </Text>
                  <Text className="text-xs text-muted-foreground">
                    {isSubscription && autoRenew && planTier?.renewal
                      ? "Card only."
                      : "Cards, bank transfer, USSD, Opay."}
                  </Text>
                </View>
              </View>
            </View>

            {isSubscription && change?.sentence ? (
              <View className="mt-3 gap-1">
                <Text className="text-sm leading-5 text-foreground">{change.sentence}</Text>
                {change.allowed ? null : (
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => router.push("/(authed)/settings/billing" as never)}
                    className="min-h-11 justify-center active:opacity-70"
                  >
                    <Text className="text-sm font-semibold text-brand">Open Billing</Text>
                  </Pressable>
                )}
              </View>
            ) : null}

            <View className="mt-4 gap-2">
              <Button
                onPress={finishOrder}
                disabled={
                  processing ||
                  (isSubscription ? change?.allowed === false : !quote || cart.checking)
                }
                className="h-12 bg-brand"
                textClassName="text-black"
              >
                {processing
                  ? "Processing..."
                  : `Pay ${money(total)} with Paystack`}
              </Button>
            </View>

            <View className="mt-3 flex-row items-center justify-center gap-1">
              <ShieldCheck size={12} color={palette.brand} />
              <Text className="text-[11px] text-muted-foreground">
                256-bit secure. No card data leaves Paystack.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </>
  );
}
