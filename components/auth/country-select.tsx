import * as React from "react";
import { Text, View } from "react-native";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";

export const AFRICAN_COUNTRIES = [
  { code: "NG", name: "Nigeria" },
  { code: "GH", name: "Ghana" },
  { code: "KE", name: "Kenya" },
  { code: "ZA", name: "South Africa" },
  { code: "EG", name: "Egypt" },
  { code: "MA", name: "Morocco" },
  { code: "SN", name: "Senegal" },
  { code: "CI", name: "Côte d'Ivoire" },
  { code: "CM", name: "Cameroon" },
  { code: "TZ", name: "Tanzania" },
  { code: "ET", name: "Ethiopia" },
  { code: "UG", name: "Uganda" },
  { code: "RW", name: "Rwanda" },
] as const;

export type CountryCode = (typeof AFRICAN_COUNTRIES)[number]["code"];

export interface CountrySelectProps {
  value: string;
  onValueChange: (v: string) => void;
}

export function CountrySelect({ value, onValueChange }: CountrySelectProps) {
  // Named here: the list is not mounted until opened, so the generic select
  // would show the bare code.
  const name = AFRICAN_COUNTRIES.find((c) => c.code === value)?.name;
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger className="h-[48px] w-full rounded-xl border-0 bg-card px-4">
        <Text className="text-base text-foreground">
          {name ?? "Select country"}
        </Text>
      </SelectTrigger>
      <SelectContent>
        {AFRICAN_COUNTRIES.map((c) => (
          <SelectItem key={c.code} value={c.code}>
            <View className="flex-row items-center gap-2">
              <Text className="font-mono text-xs text-muted-foreground">
                {c.code}
              </Text>
              <Text className="text-foreground">{c.name}</Text>
            </View>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
