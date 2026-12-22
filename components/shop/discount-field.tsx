import * as React from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { useCartQuote } from "./use-cart-quote";

export function DiscountField({ cart }: { cart: ReturnType<typeof useCartQuote> }) {
  const [typed, setTyped] = React.useState("");
  const applied = cart.quote?.discountCode;

  return (
    <View className="mt-4 gap-2">
      {applied ? (
        <View className="min-h-11 flex-row items-center justify-between gap-3 rounded-xl bg-muted px-3">
          <Text className="text-sm text-foreground">Code {applied} applied</Text>
          <Button variant="ghost" className="h-11" onPress={() => cart.apply("")}>
            Remove
          </Button>
        </View>
      ) : (
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Input
              accessibilityLabel="Discount code"
              placeholder="Discount code"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={32}
              value={typed}
              onChangeText={setTyped}
              onSubmitEditing={() => typed.trim() && cart.apply(typed)}
              className="h-11 border-0 bg-muted"
            />
          </View>
          <Button
            variant="secondary"
            className="h-11"
            disabled={cart.checking || !typed.trim()}
            onPress={() => cart.apply(typed)}
          >
            Apply
          </Button>
        </View>
      )}
      {cart.refusal ? (
        <Text accessibilityRole="alert" className="text-sm" style={{ color: "#f87171" }}>
          {cart.refusal}
        </Text>
      ) : null}
      {cart.error ? (
        <View className="flex-row items-center justify-between gap-3">
          <Text className="flex-1 text-sm" style={{ color: "#f87171" }}>
            {cart.error}
          </Text>
          <Button variant="ghost" className="h-11" onPress={cart.retry}>
            Retry
          </Button>
        </View>
      ) : null}
    </View>
  );
}
