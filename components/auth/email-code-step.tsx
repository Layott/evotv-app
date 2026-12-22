import * as React from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/components/providers";
import { authErrorSentence } from "@/lib/auth/errors";
import { useTokens } from "@/lib/theme/tokens";
import { cn } from "@/lib/utils";

const RESEND_COOLDOWN = 30;
const LENGTH = 6;

/** Enough of the address to recognise it, not enough to read off a shared screen. */
function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  if (!name || !domain) return email;
  const head = name.slice(0, Math.min(3, name.length));
  return `${head}${"*".repeat(Math.max(1, name.length - head.length))}@${domain}`;
}

/** The last step of creating an account: the 6 digit code from the email. */
export function EmailCodeStep({
  email,
  onVerified,
  onChangeEmail,
}: {
  email: string;
  onVerified: () => void | Promise<void>;
  onChangeEmail: () => void;
}) {
  const palette = useTokens();
  const insets = useSafeAreaInsets();
  const { verifyEmailCode, resendEmailCode } = useAuth();
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [cooldown, setCooldown] = React.useState(RESEND_COOLDOWN);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const submit = async () => {
    if (busy || code.length !== LENGTH) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await verifyEmailCode(email, code);
      // Stays busy while the next screen loads.
      void onVerified();
    } catch (err) {
      setError(authErrorSentence(err));
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(null);
    setNotice(null);
    setCooldown(RESEND_COOLDOWN);
    try {
      await resendEmailCode(email);
      setCode("");
      setNotice("A new code is on its way.");
    } catch (err) {
      setCooldown(0);
      setError(authErrorSentence(err));
    }
  };

  const waiting = busy || cooldown > 0;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1 }}
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="grow px-6"
        contentContainerStyle={{
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 16,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="grow items-center justify-center pb-8">
          <Text className="text-center text-2xl font-bold text-foreground">
            Enter your code
          </Text>
          <Text className="mt-2 text-center text-sm text-muted-foreground">
            We sent a 6 digit code to{" "}
            <Text className="font-semibold text-foreground">
              {maskEmail(email)}
            </Text>
            . It expires in 10 minutes.
          </Text>
        </View>

        <View className="gap-3">
          <View>
            <View className="flex-row justify-center gap-2">
              {Array.from({ length: LENGTH }, (_, i) => (
                <View
                  key={i}
                  className={cn(
                    "h-[52px] w-11 items-center justify-center rounded-lg",
                    i === Math.min(code.length, LENGTH - 1)
                      ? "bg-secondary"
                      : "bg-card",
                  )}
                >
                  <Text className="text-xl font-semibold text-foreground">
                    {code[i] ?? ""}
                  </Text>
                </View>
              ))}
            </View>
            {/* Lies over the boxes, unseen, so a tap types and a long press pastes. */}
            <TextInput
              accessibilityLabel="6 digit code"
              value={code}
              onChangeText={(raw) => {
                setCode(raw.replace(/\D/g, "").slice(0, LENGTH));
                setError(null);
              }}
              onSubmitEditing={() => void submit()}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              autoFocus
              editable={!busy}
              caretHidden
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
                opacity: 0.02,
                color: "transparent",
              }}
            />
          </View>

          {error ? (
            <Text
              accessibilityLiveRegion="polite"
              className="text-center text-sm"
              style={{ color: palette.danger }}
            >
              {error}
            </Text>
          ) : notice ? (
            <Text
              accessibilityLiveRegion="polite"
              className="text-center text-sm text-muted-foreground"
            >
              {notice}
            </Text>
          ) : null}

          <Button
            onPress={() => void submit()}
            disabled={busy || code.length !== LENGTH}
            className="h-[48px] w-full rounded-xl bg-brand"
          >
            {busy ? <Spinner color={palette.bg} /> : null}
            <Text className="text-base font-semibold" style={{ color: palette.bg }}>
              {busy ? "Checking..." : "Verify and continue"}
            </Text>
          </Button>

          <View className="flex-row flex-wrap justify-between">
            <Pressable
              onPress={() => void resend()}
              disabled={waiting}
              accessibilityRole="button"
              className="h-[48px] justify-center px-2"
            >
              <Text
                className={cn(
                  "text-sm font-semibold",
                  waiting ? "text-muted-foreground" : "text-brand",
                )}
              >
                {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
              </Text>
            </Pressable>
            <Pressable
              onPress={onChangeEmail}
              disabled={busy}
              accessibilityRole="button"
              className="h-[48px] justify-center px-2"
            >
              <Text className="text-sm font-semibold text-brand">
                Use a different email
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
