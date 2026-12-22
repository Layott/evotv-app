import * as React from "react";
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { z } from "zod";
import { toast } from "sonner-native";

import { Check, ChromeIcon, Mail } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  AFRICAN_COUNTRIES,
  CountrySelect,
} from "@/components/auth/country-select";
import { EmailCodeStep } from "@/components/auth/email-code-step";
import { PasswordStrengthMeter } from "@/components/auth/password-strength";
import { useAuth } from "@/components/providers";
import { ApiError } from "@/lib/api/_client";
import { getEmailStatus } from "@/lib/api/account";
import { getMyProfile } from "@/lib/api/me";
import { authErrorSentence } from "@/lib/auth/errors";
import {
  getLastSignInMethod,
  setLastSignInMethod,
  type SignInMethod,
} from "@/lib/auth/last-used";
import { afterSignIn } from "@/lib/return-path";
import { useTokens } from "@/lib/theme/tokens";
import { cn } from "@/lib/utils";

// Bundled, not fetched: the sign-in screen draws its own logo offline.
const EVO_LOGO = require("@/assets/brand/evo-tv-wordmark.png");
const SITE_URL = "https://evotv.co";

const emailSchema = z.string().trim().email("Enter a valid email");

const createSchema = z
  .object({
    handle: z
      .string()
      .min(3, "Handle must be at least 3 characters")
      .max(20, "Handle must be 20 characters or fewer")
      .regex(/^[a-zA-Z0-9_]+$/, "Letters, numbers, and underscores only"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string(),
    country: z
      .string()
      .refine((c) => AFRICAN_COUNTRIES.some((a) => a.code === c), {
        message: "Select a country",
      }),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: authErrorSentence(new Error("TERMS_REQUIRED")) }),
    }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

// "start" shows the two methods; the rest are the email path, same screen.
type Step = "start" | "email" | "password" | "create" | "code";
type Errors = Partial<Record<string, string>>;

/** `/login` and `/signup` both render this (R92). */
export function SignInScreen() {
  const palette = useTokens();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signIn, signUp, signInWithSocial } = useAuth();

  const [step, setStep] = React.useState<Step>("start");
  const [busy, setBusy] = React.useState<SignInMethod | null>(null);
  const [lastUsed, setLastUsed] = React.useState<SignInMethod | null>(null);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [handle, setHandle] = React.useState("");
  const [country, setCountry] = React.useState("NG");
  const [acceptTerms, setAcceptTerms] = React.useState(false);
  const [errors, setErrors] = React.useState<Errors>({});
  const [failure, setFailure] = React.useState<string | null>(null);

  React.useEffect(() => {
    void getLastSignInMethod().then(setLastUsed);
  }, []);

  const goTo = React.useCallback((next: Step) => {
    setErrors({});
    setFailure(null);
    setPassword("");
    setConfirmPassword("");
    setStep(next);
  }, []);

  // Android back walks up the steps before it leaves the screen.
  useFocusEffect(
    React.useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (step === "start") return false;
        // A request in flight would pull the screen forward again.
        if (busy) return true;
        goTo(step === "email" ? "start" : "email");
        return true;
      });
      return () => sub.remove();
    }, [step, busy, goTo]),
  );

  const run = async (method: SignInMethod, work: () => Promise<void>) => {
    setBusy(method);
    setFailure(null);
    try {
      await work();
    } catch (err) {
      // Closing the Google sheet is a choice, not a failure.
      if (!(err instanceof Error && err.message === "oauth_cancelled")) {
        setFailure(authErrorSentence(err));
      }
    } finally {
      setBusy(null);
    }
  };

  const withGoogle = () => {
    void run("google", async () => {
      const newAccount = await signInWithSocial("google");
      await setLastSignInMethod("google");
      toast.success("Welcome to EVO TV");
      // Only a new account is walked through onboarding. An old one may have
      // no onboarding stamp and must not be sent back.
      router.replace(newAccount ? "/(auth)/onboarding" : afterSignIn());
    });
  };

  const checkEmail = () => {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setErrors({ email: parsed.error.issues[0]?.message });
      return;
    }
    setEmail(parsed.data);
    void run("email", async () => {
      const exists = await getEmailStatus(parsed.data);
      goTo(exists ? "password" : "create");
    });
  };

  const submitPassword = () => {
    if (!password) {
      setErrors({ password: "Enter your password" });
      return;
    }
    setErrors({});
    void run("email", async () => {
      try {
        await signIn(email, password);
      } catch (err) {
        const code = err instanceof ApiError ? (err.body as { code?: string } | null)?.code : null;
        if (code !== "EMAIL_NOT_VERIFIED") throw err;
        // The server has just sent a code.
        goTo("code");
        return;
      }
      await setLastSignInMethod("email");
      toast.success("Welcome back to EVO TV");
      router.replace(afterSignIn());
    });
  };

  const submitCreate = () => {
    const parsed = createSchema.safeParse({
      handle,
      password,
      confirmPassword,
      country,
      acceptTerms,
    });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0])] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    void run("email", async () => {
      await signUp({ email, password, name: handle, handle, country });
      goTo("code");
    });
  };

  const onVerified = async () => {
    void setLastSignInMethod("email");
    toast.success("Email verified");
    // Somebody who only had to verify may have finished onboarding long ago.
    const profile = await getMyProfile().catch(() => null);
    router.replace(
      profile?.onboardedAt ? "/(public)/home" : "/(auth)/onboarding",
    );
  };

  if (step === "code") {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <EmailCodeStep
          email={email}
          onVerified={onVerified}
          onChangeEmail={() => {
            setEmail("");
            setCountry("NG");
            goTo("email");
          }}
        />
      </>
    );
  }

  const onBrand = palette.bg;
  const starting = step === "start";

  const primary = (label: string, busyLabel: string, onPress: () => void) => (
    <Button
      onPress={onPress}
      disabled={busy !== null}
      className="h-[48px] w-full rounded-xl bg-brand"
    >
      {busy === "email" ? <Spinner color={onBrand} /> : null}
      <Text className="text-base font-semibold" style={{ color: onBrand }}>
        {busy === "email" ? busyLabel : label}
      </Text>
    </Button>
  );

  const badged = (method: SignInMethod, button: React.ReactNode) => (
    <View>
      {button}
      {lastUsed === method ? (
        <View
          pointerEvents="none"
          className="absolute -top-2 right-3 rounded-md bg-secondary px-2 py-0.5"
        >
          <Text className="text-xs font-semibold text-foreground">
            Last used
          </Text>
        </View>
      ) : null}
    </View>
  );

  const field = (
    name: string,
    label: string,
    props: React.ComponentProps<typeof Input>,
  ) => (
    <View className="gap-1.5">
      <Text className="text-sm font-semibold text-foreground">{label}</Text>
      <Input
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        editable={busy === null}
        className="h-[48px] rounded-xl border-0 bg-card px-4"
        {...props}
      />
      {errors[name] ? (
        <Text className="text-xs" style={{ color: palette.danger }}>
          {errors[name]}
        </Text>
      ) : null}
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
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
          {/* Takes the spare height, so the buttons sit in thumb reach. */}
          <View className="grow items-center justify-center pb-8">
            <Image
              source={EVO_LOGO}
              accessibilityLabel="EVO TV"
              style={{ width: 200, height: starting ? 140 : 112 }}
              contentFit="cover"
            />
            <Text className="mt-2 text-center text-2xl font-bold text-foreground">
              {step === "password"
                ? "Welcome back"
                : step === "create"
                  ? "Create your account"
                  : "Sign in to EVO TV"}
            </Text>
            <Text className="mt-2 text-center text-sm text-muted-foreground">
              Esports, anime and lifestyle creators in one place.
            </Text>
          </View>

          <View className="gap-3">
            {step === "password" || step === "create" ? (
              <View className="flex-row items-center justify-between gap-3 rounded-xl bg-card pl-4">
                <Text
                  className="flex-1 text-sm text-foreground"
                  numberOfLines={1}
                >
                  {email}
                </Text>
                <Pressable
                  onPress={() => goTo("email")}
                  disabled={busy !== null}
                  accessibilityRole="button"
                  className="h-[48px] justify-center px-4"
                >
                  <Text className="text-sm font-semibold text-brand">
                    Change
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {step === "create" ? (
              <>
                {field("handle", "Handle", {
                  placeholder: "evopro",
                  autoComplete: "username",
                  value: handle,
                  onChangeText: setHandle,
                })}
                {field("password", "Password", {
                  placeholder: "At least 8 characters",
                  secureTextEntry: true,
                  autoComplete: "new-password",
                  value: password,
                  onChangeText: setPassword,
                })}
                <PasswordStrengthMeter password={password} />
                {field("confirmPassword", "Confirm password", {
                  placeholder: "Re-enter password",
                  secureTextEntry: true,
                  autoComplete: "new-password",
                  value: confirmPassword,
                  onChangeText: setConfirmPassword,
                })}
                <View className="gap-1.5">
                  <Text className="text-sm font-semibold text-foreground">
                    Country
                  </Text>
                  <CountrySelect value={country} onValueChange={setCountry} />
                  {errors.country ? (
                    <Text className="text-xs" style={{ color: palette.danger }}>
                      {errors.country}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={() => setAcceptTerms((v) => !v)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: acceptTerms }}
                  className="min-h-[48px] flex-row items-center gap-3"
                >
                  <View
                    className={cn(
                      "h-6 w-6 items-center justify-center rounded-md",
                      acceptTerms ? "bg-brand" : "bg-secondary",
                    )}
                  >
                    {acceptTerms ? <Check size={16} color={onBrand} /> : null}
                  </View>
                  <Text className="flex-1 text-sm text-muted-foreground">
                    I agree to the EVO TV terms and privacy policy.
                  </Text>
                </Pressable>
                {errors.acceptTerms ? (
                  <Text className="text-xs" style={{ color: palette.danger }}>
                    {errors.acceptTerms}
                  </Text>
                ) : null}
              </>
            ) : null}

            {step === "password" ? (
              <>
                {field("password", "Password", {
                  placeholder: "Enter your password",
                  secureTextEntry: true,
                  autoComplete: "password",
                  autoFocus: true,
                  value: password,
                  onChangeText: setPassword,
                  onSubmitEditing: submitPassword,
                })}
                <Pressable
                  onPress={() => router.push("/(auth)/forgot-password")}
                  accessibilityRole="link"
                  className="h-[44px] justify-center self-end"
                >
                  <Text className="text-sm font-semibold text-brand">
                    Forgot password?
                  </Text>
                </Pressable>
                {/* An account made with Google has no password. email-status
                    answers only whether the account exists, never how it signs
                    in, so the way out is offered to everyone on this step. */}
                <Pressable
                  onPress={withGoogle}
                  disabled={busy !== null}
                  accessibilityRole="button"
                  className="h-[44px] flex-row items-center justify-center"
                >
                  <Text className="text-sm text-muted-foreground">
                    Signed up with Google?{" "}
                  </Text>
                  <Text className="text-sm font-semibold text-brand">
                    Continue with Google
                  </Text>
                </Pressable>
              </>
            ) : null}

            {failure ? (
              <Text
                accessibilityLiveRegion="polite"
                className="text-center text-sm"
                style={{ color: palette.danger }}
              >
                {failure}
              </Text>
            ) : null}

            {/* Google first and biggest, until the email path takes over. */}
            {starting || step === "email" ? (
              badged("google",
                <Button
                  onPress={withGoogle}
                  disabled={busy !== null}
                  className={cn(
                    "w-full rounded-xl",
                    starting ? "h-[56px] bg-brand" : "h-[48px] bg-secondary",
                  )}
                >
                  {busy === "google" ? (
                    <Spinner color={starting ? onBrand : palette.fg} />
                  ) : (
                    <ChromeIcon
                      color={starting ? onBrand : palette.fg}
                      size={20}
                    />
                  )}
                  <Text
                    className="text-base font-semibold"
                    style={{ color: starting ? onBrand : palette.fg }}
                  >
                    Continue with Google
                  </Text>
                </Button>,
              )
            ) : null}

            {starting ? (
              badged("email",
                <Button
                  variant="secondary"
                  onPress={() => goTo("email")}
                  disabled={busy !== null}
                  className="h-[48px] w-full rounded-xl"
                >
                  <Mail color={palette.fg} size={18} />
                  <Text className="text-base font-semibold text-foreground">
                    Continue with email
                  </Text>
                </Button>,
              )
            ) : null}

            {step === "email" ? (
              <>
                {field("email", "Email", {
                  placeholder: "you@example.com",
                  autoComplete: "email",
                  keyboardType: "email-address",
                  autoFocus: true,
                  value: email,
                  onChangeText: setEmail,
                  onSubmitEditing: checkEmail,
                })}
                {primary("Continue", "Checking...", checkEmail)}
              </>
            ) : null}
            {step === "password"
              ? primary("Sign in", "Signing in...", submitPassword)
              : null}
            {step === "create"
              ? primary("Create account", "Creating account...", submitCreate)
              : null}

            <View className="flex-row justify-center gap-6">
              {(["Privacy", "Terms"] as const).map((page) => (
                <Pressable
                  key={page}
                  accessibilityRole="link"
                  onPress={() =>
                    void WebBrowser.openBrowserAsync(
                      `${SITE_URL}/${page.toLowerCase()}`,
                    )
                  }
                  className="h-[44px] justify-center px-2"
                >
                  <Text className="text-sm text-muted-foreground underline">
                    {page}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  );
}
