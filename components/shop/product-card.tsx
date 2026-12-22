import * as React from "react";
import { StatusChip } from "@/components/common/status-chip";
import { useTokens } from "@/lib/theme/tokens";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";

import type { Product } from "@/lib/types";
import { ImageWithFallback } from "@/components/common/image-with-fallback";
import { Price } from "@/components/ui/price";

export function formatNgn(n: number): string {
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `₦${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (n >= 1_000) return `₦${Math.round(n / 1_000)}K`;
  return `₦${n.toLocaleString()}`;
}

export function ProductCard({ product }: { product: Product }) {
  const palette = useTokens();
  const router = useRouter();
  const image = product.images[0];
  return (
    <Pressable
      onPress={() => router.push(`/shop/${product.id}`)}
      className="overflow-hidden rounded-2xl border border-border bg-card active:opacity-80"
      style={{ flex: 1 }}
    >
      <View
        style={{
          aspectRatio: 1,
          backgroundColor: palette.subtle,
          position: "relative",
        }}
      >
        <ImageWithFallback
          source={image}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          fallbackLabel={product.name}
          tintSeed={product.id}
        />
      </View>
      <View className="flex-1 p-3">
        <Text
          className="text-sm font-semibold text-foreground"
          numberOfLines={2}
        >
          {product.name}
        </Text>
        <View className="mt-2 flex-row flex-wrap gap-1.5">
          <StatusChip className="capitalize">{product.category}</StatusChip>
          {product.featured ? <StatusChip tone="positive">Featured</StatusChip> : null}
        </View>
        <Price
          ngn={product.priceNgn}
          style={{
            marginTop: 8,
            fontSize: 16,
            fontWeight: "700",
            color: "#67e8f9",
          }}
        />
      </View>
    </Pressable>
  );
}

export default ProductCard;
