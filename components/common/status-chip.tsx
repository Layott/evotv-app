import * as React from "react";
import { Text, View, type ViewProps } from "react-native";

import { cn } from "@/lib/utils";

/**
 * The one place a chip or notice gets its colour. Every tone is an opaque fill
 * with text that contrasts it: a see-through tint with pale text reads as glow.
 * Kept in step with components/ui/status-chip.tsx on the web.
 */
export const CHIP_TONES = {
  neutral: { fill: "bg-muted", text: "text-foreground" },
  positive: { fill: "bg-brand-400", text: "text-ink" },
  danger: { fill: "bg-red-600", text: "text-white" },
  warning: { fill: "bg-amber-400", text: "text-ink" },
} as const;

export type ChipTone = keyof typeof CHIP_TONES;

export function StatusChip({
  tone = "neutral",
  className,
  children,
  ...props
}: ViewProps & { tone?: ChipTone; children: React.ReactNode }) {
  return (
    <View
      className={cn("flex-row items-center gap-1 self-start rounded-md px-2 py-0.5", CHIP_TONES[tone].fill, className)}
      {...props}
    >
      <Text className={cn("text-xs font-semibold", CHIP_TONES[tone].text)}>{children}</Text>
    </View>
  );
}
