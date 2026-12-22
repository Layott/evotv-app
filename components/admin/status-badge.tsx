import * as React from "react";
import { CHIP_TONES, type ChipTone } from "@/components/common/status-chip";
import { Text, View } from "react-native";

import { cn } from "@/lib/utils";

/**
 * `violet` is gone on purpose.
 *
 * Its four call sites were labelling a kind rather than a state: an ad's type,
 * a content type, "Episode", a streamer type. Colour on this platform is meant
 * to carry meaning - live, paid, failed, blocked - and a kind has no state to
 * report, so it takes `neutral` and the word does the work. Violet on dark is
 * also the exact palette the no-vibecoded-look rule names.
 */
type Tone = "emerald" | "amber" | "red" | "blue" | "neutral";

/** The admin names for the shared chip tones. */
const toneClasses: Record<Tone, ChipTone> = {
  emerald: "positive",
  amber: "warning",
  red: "danger",
  blue: "neutral",
  neutral: "neutral",
};

export interface StatusBadgeProps {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
  dot?: boolean;
}

export function StatusBadge({
  tone = "neutral",
  children,
  className,
  dot,
}: StatusBadgeProps) {
  const t = CHIP_TONES[toneClasses[tone]];
  return (
    <View
      className={cn(
        "flex-row items-center self-start rounded-md px-2 py-0.5",
        t.fill,
        className,
      )}
    >
      {dot ? (
        <View className={cn("mr-1.5 h-1.5 w-1.5 rounded-full", t.text.replace("text-", "bg-"))} />
      ) : null}
      <Text className={cn("text-xs font-medium", t.text)}>
        {children as React.ReactNode}
      </Text>
    </View>
  );
}
