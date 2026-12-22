import * as React from "react";
import { Pressable, Text } from "react-native";
import { useRouter } from "expo-router";

import { useAuth } from "@/components/providers";

/**
 * A control only an account can use (R26). Signed out, `action` turns it into a
 * way in ("Sign in to follow"); without `action` nothing is drawn. Nothing is
 * decided until the session has loaded.
 */
export function NeedsAccount({ action, children }: { action?: string; children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  if (isLoading) return null;
  if (isAuthenticated) return <>{children}</>;
  if (!action) return null;
  return (
    <Pressable
      onPress={() => router.push("/(auth)/login" as never)}
      accessibilityRole="button"
      className="h-12 justify-center self-start rounded-md bg-muted px-4"
    >
      <Text className="text-sm font-semibold text-foreground">Sign in to {action}</Text>
    </Pressable>
  );
}
