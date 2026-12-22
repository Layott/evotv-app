import * as React from "react";
import { NeedsAccount } from "@/components/common/needs-account";
import { ApiError } from "@/lib/api/_client";
import { useTokens } from "@/lib/theme/tokens";
import {
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Flag, X } from "@/components/icons";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner-native";

import {
  submitReport,
  type ReportCategory,
  type ReportTargetType,
} from "@/lib/api/reports";
import { Button } from "@/components/ui/button";

const CATEGORY_OPTIONS: { value: ReportCategory; label: string }[] = [
  { value: "spam", label: "Spam" },
  { value: "abuse", label: "Abuse / harassment" },
  { value: "copyright", label: "Copyright" },
  { value: "impersonation", label: "Impersonation" },
  { value: "illegal", label: "Illegal content" },
  { value: "csam", label: "CSAM" },
  { value: "other", label: "Other" },
];

// The server's words stay in the log; the screen says what to do (R44).
const REFUSALS: Record<number, string> = {
  401: "Sign in to report this.",
  404: "That is no longer there.",
  409: "You have already reported this.",
  422: "Pick a category and try again.",
  429: "Too many reports just now. Wait a few minutes.",
};

function refusal(err: unknown): string {
  const known = err instanceof ApiError ? REFUSALS[err.status] : undefined;
  return known ?? "Your report was not sent. Try again.";
}

interface ReportButtonProps {
  targetType: ReportTargetType;
  targetId: string;
  /** Optional render override for the trigger. Defaults to a Flag icon + "Report" label. */
  trigger?: (open: () => void) => React.ReactNode;
}

export function ReportButton({
  targetType,
  targetId,
  trigger,
}: ReportButtonProps) {
  const palette = useTokens();
  const [open, setOpen] = React.useState(false);
  const [category, setCategory] = React.useState<ReportCategory | null>(null);
  const [details, setDetails] = React.useState("");

  const mutation = useMutation({
    mutationFn: () =>
      submitReport({
        targetType,
        targetId,
        category: category!,
        details: details.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success("Report submitted", {
        description: "Our team will review it shortly.",
      });
      setOpen(false);
      setCategory(null);
      setDetails("");
    },
    onError: (err) => {
      toast.error(refusal(err));
    },
  });

  const openModal = () => setOpen(true);

  return (
    <NeedsAccount>
      {trigger ? (
        trigger(openModal)
      ) : (
        <Pressable
          onPress={openModal}
          accessibilityLabel="Report content"
          className="h-12 flex-row items-center gap-1.5 rounded-md bg-card px-3"
        >
          <Flag size={12} color={palette.muted} />
          <Text className="text-xs text-muted-foreground">Report</Text>
        </Pressable>
      )}

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          onPress={() => setOpen(false)}
          className="flex-1 justify-end bg-black/60"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="max-h-[85%] rounded-t-2xl bg-background p-5"
          >
            <View className="mb-4 flex-row items-center justify-between">
              <Text className="text-lg font-semibold text-foreground">
                Report this {targetType.replace("_", " ")}
              </Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={8}>
                <X size={20} color={palette.muted} />
              </Pressable>
            </View>

            <Text className="mb-2 text-xs text-muted-foreground">Category</Text>
            <View className="mb-4 flex-row flex-wrap gap-1.5">
              {CATEGORY_OPTIONS.map((c) => (
                <Pressable
                  key={c.value}
                  onPress={() => setCategory(c.value)}
                  className={`min-h-12 justify-center rounded-md px-3 ${
                    category === c.value ? "bg-brand" : "bg-card"
                  }`}
                >
                  <Text
                    className={`text-xs ${
                      category === c.value ? "font-semibold text-black" : "text-foreground"
                    }`}
                  >
                    {c.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text className="mb-1.5 text-xs text-muted-foreground">
              Details (optional)
            </Text>
            <TextInput
              value={details}
              onChangeText={setDetails}
              placeholder="What did you see? Add timestamps or links if relevant."
              placeholderTextColor={palette.muted}
              multiline
              numberOfLines={4}
              maxLength={2000}
              className="rounded-md bg-card p-3 text-sm text-foreground"
              style={{ minHeight: 90, textAlignVertical: "top" }}
            />

            <Button
              onPress={() => mutation.mutate()}
              disabled={!category || mutation.isPending}
              className="mt-4 h-12 bg-brand"
            >
              <Text className="text-sm font-semibold text-black">
                {mutation.isPending ? "Sending…" : "Submit report"}
              </Text>
            </Button>
            <Text className="mt-2 text-center text-[11px] text-muted-foreground">
              Reports are reviewed by EVO TV staff. False reports may result in
              your own account being limited.
            </Text>
          </Pressable>
        </Pressable>
      </Modal>
    </NeedsAccount>
  );
}
