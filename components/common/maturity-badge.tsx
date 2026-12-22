import * as React from "react";
import { Text, View } from "react-native";

import type { MaturityRating } from "@/lib/types";
import { MATURITY_LABELS } from "@/lib/types";

/**
 * The one maturity label (Kids, PG, Teen, Mature): a solid neutral fill, the
 * same for every rating. It sits in a text row, never on top of artwork.
 * Renders nothing when `rating` is undefined.
 */
interface MaturityBadgeProps {
  rating?: MaturityRating;
}

export function MaturityBadge({ rating }: MaturityBadgeProps) {
  if (!rating) return null;
  return (
    <View className="rounded-md bg-secondary px-2 py-0.5">
      <Text className="text-foreground" style={{ fontSize: 10, fontWeight: "500" }}>
        {MATURITY_LABELS[rating]}
      </Text>
    </View>
  );
}

export default MaturityBadge;
