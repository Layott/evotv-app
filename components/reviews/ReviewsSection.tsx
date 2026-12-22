import * as React from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";

import { RatingStar } from "@/components/icons";
import { ReportButton } from "@/components/common/report-button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/providers";
import {
  createReview,
  deleteReview,
  listReviews,
  REVIEW_BODY_MAX,
  reviewErrorMessage,
  updateReview,
  type Review,
  type ReviewsPage,
  type ReviewTargetType,
  type ReviewViewer,
} from "@/lib/api/reviews";
import { useTokens } from "@/lib/theme/tokens";
import { formatDateOnly } from "@/lib/utils";

/**
 * The reviews block for anything the app shows or sells (R90).
 *
 * Writes show at once and are rolled back with a sentence if the server
 * refuses. The average and count are never worked out here: they are the
 * server's, and arrive with the refetch.
 */

type Draft = { rating: number; body: string };
type Cache = InfiniteData<ReviewsPage, string | null>;
type Change =
  | { kind: "create"; draft: Draft }
  | { kind: "update"; id: string; draft: Draft }
  | { kind: "delete"; id: string };

const PENDING_ID = "pending";

/** What the server knew when it marked a review verified. */
const VERIFIED_LABEL: Record<ReviewTargetType, string> = {
  product: "Verified purchase",
  plan: "Verified member",
  show: "Watched it",
  episode: "Watched it",
  vod: "Watched it",
  stream: "Watched it",
  event: "Watched it",
};

/** What it takes to be allowed to write, in words. */
function howToQualify(targetType: ReviewTargetType): string {
  if (targetType === "product") return "Reviews open once you have bought this.";
  if (targetType === "plan") return "Reviews open once you have had Premium.";
  return "This account cannot review this yet.";
}

function applyChange(cache: Cache, change: Change): Cache {
  return {
    ...cache,
    pages: cache.pages.map((page) => {
      const mine: ReviewViewer["mine"] =
        change.kind === "delete"
          ? null
          : {
              id: change.kind === "update" ? change.id : PENDING_ID,
              ...change.draft,
            };
      return {
        ...page,
        // With the review gone the form is theirs again, not a refusal.
        viewer: { ...page.viewer, mine, canReview: change.kind === "delete" },
        items:
          change.kind === "delete"
            ? page.items.filter((r) => r.id !== change.id)
            : page.items,
      };
    }),
  };
}

function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
  const palette = useTokens();
  return (
    <View
      className="flex-row gap-0.5"
      accessible
      accessibilityLabel={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <View key={n} style={{ opacity: n <= rating ? 1 : 0.35 }}>
          <RatingStar size={size} color={n <= rating ? palette.brand : palette.muted} />
        </View>
      ))}
    </View>
  );
}

function ReviewForm({
  draft,
  onChange,
  onSubmit,
  onCancel,
  submitLabel,
  busy,
}: {
  draft: Draft;
  onChange: (next: Draft) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  submitLabel: string;
  busy: boolean;
}) {
  const palette = useTokens();
  const disabled = draft.rating === 0 || busy;
  return (
    <View className="gap-3 rounded-2xl bg-card p-4">
      <View className="flex-row gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => onChange({ ...draft, rating: n })}
            accessibilityRole="button"
            accessibilityLabel={`${n} ${n === 1 ? "star" : "stars"}`}
            accessibilityState={{ selected: draft.rating === n }}
            className="h-11 w-11 items-center justify-center"
          >
            <View style={{ opacity: n <= draft.rating ? 1 : 0.45 }}>
              <RatingStar
                size={28}
                color={n <= draft.rating ? palette.brand : palette.muted}
              />
            </View>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={draft.body}
        onChangeText={(body) => onChange({ ...draft, body })}
        placeholder="What did you think? You can leave this empty."
        placeholderTextColor={palette.muted}
        accessibilityLabel="Your review"
        multiline
        maxLength={REVIEW_BODY_MAX}
        textAlignVertical="top"
        className="min-h-24 rounded-xl bg-background p-3 text-sm text-foreground"
      />
      <Pressable
        onPress={onSubmit}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        className="h-12 items-center justify-center rounded-xl bg-brand active:opacity-80"
        style={{ opacity: disabled ? 0.5 : 1 }}
      >
        <Text className="text-sm font-semibold text-primary-foreground">
          {submitLabel}
        </Text>
      </Pressable>
      {onCancel ? (
        <Pressable
          onPress={onCancel}
          accessibilityRole="button"
          className="h-11 items-center justify-center active:opacity-70"
        >
          <Text className="text-sm text-muted-foreground">Cancel</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function TextAction({
  label,
  onPress,
  danger,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="h-11 min-w-11 justify-center active:opacity-70"
    >
      <Text
        className={`text-sm font-medium ${danger ? "text-destructive" : "text-foreground"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ReviewRow({
  review,
  canReport,
  verifiedLabel,
}: {
  review: Review;
  canReport: boolean;
  verifiedLabel: string;
}) {
  const name = review.author.name || review.author.handle || "EVO TV member";
  return (
    <View className="gap-2">
      <View className="flex-row items-center gap-3">
        <Avatar className="h-9 w-9">
          {review.author.image ? <AvatarImage src={review.author.image} /> : null}
          <AvatarFallback>{name.slice(0, 2).toUpperCase()}</AvatarFallback>
        </Avatar>
        <View className="flex-1">
          <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>
            {name}
          </Text>
          <View className="flex-row items-center gap-2">
            <Stars rating={review.rating} size={12} />
            <Text className="text-xs text-muted-foreground">
              {formatDateOnly(review.createdAt)}
            </Text>
            {review.verified ? (
              <Text className="text-xs font-medium text-brand">{verifiedLabel}</Text>
            ) : null}
          </View>
        </View>
      </View>
      {review.body ? (
        <Text className="text-sm leading-5 text-foreground">{review.body}</Text>
      ) : null}
      {canReport ? (
        <ReportButton
          targetType="review"
          targetId={review.id}
          trigger={(open) => (
            <Pressable
              onPress={open}
              accessibilityRole="button"
              accessibilityLabel={`Report the review by ${name}`}
              className="h-11 justify-center self-start active:opacity-70"
            >
              <Text className="text-xs text-muted-foreground">Report</Text>
            </Pressable>
          )}
        />
      ) : null}
    </View>
  );
}

type SectionProps = {
  targetType: ReviewTargetType;
  targetId: string;
  title?: string;
};

/** Keyed by the thing, so a draft typed for one never carries to the next. */
export function ReviewsSection(props: SectionProps) {
  return <ReviewsBlock key={`${props.targetType}:${props.targetId}`} {...props} />;
}

function ReviewsBlock({ targetType, targetId, title = "Reviews" }: SectionProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const { isAuthenticated } = useAuth();
  const prefix = ["reviews", targetType, targetId];
  // Signed in or not is part of the key: `viewer` differs between the two.
  const queryKey = [...prefix, isAuthenticated];

  const q = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => listReviews(targetType, targetId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: targetId.length > 0,
    refetchInterval: 60_000,
  });

  const [draft, setDraft] = React.useState<Draft>({ rating: 0, body: "" });
  const [editing, setEditing] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);

  const change = useMutation({
    mutationFn: async (c: Change) => {
      if (c.kind === "create") {
        await createReview({ targetType, targetId, ...c.draft });
      } else if (c.kind === "update") {
        await updateReview(c.id, c.draft);
      } else {
        await deleteReview(c.id);
      }
    },
    onMutate: async (c) => {
      setFailure(null);
      setEditing(false);
      setConfirming(false);
      await qc.cancelQueries({ queryKey });
      const before = qc.getQueryData<Cache>(queryKey);
      if (before) qc.setQueryData<Cache>(queryKey, applyChange(before, c));
      return { before };
    },
    onError: (err, c, context) => {
      if (context?.before) qc.setQueryData(queryKey, context.before);
      // The draft is still held, so nothing typed is lost.
      if (c.kind === "update") setEditing(true);
      const what =
        c.kind === "delete"
          ? "Your review was not deleted."
          : c.kind === "update"
            ? "Your change was not saved."
            : "Your review was not posted.";
      setFailure(`${what} ${reviewErrorMessage(err)}`);
    },
    onSuccess: (_data, c) => {
      if (c.kind !== "update") setDraft({ rating: 0, body: "" });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: prefix }),
  });

  if (targetId.length === 0) return null;

  const first = q.data?.pages[0];
  const summary = first?.summary;
  const viewer = first?.viewer;
  const mine = viewer?.mine ?? null;
  const others = (q.data?.pages ?? [])
    .flatMap((p) => p.items)
    .filter((r) => !r.mine && r.id !== mine?.id);

  return (
    <View className="gap-4">
      <Text className="text-base font-semibold text-foreground">{title}</Text>

      {q.isPending ? (
        <View className="gap-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-16 rounded-2xl" />
        </View>
      ) : !summary || !viewer ? (
        <View className="gap-1 rounded-2xl bg-card p-4">
          <Text className="text-sm text-muted-foreground">
            Reviews are not loading.
          </Text>
          <TextAction label="Try again" onPress={() => void q.refetch()} />
        </View>
      ) : (
        <>
          {summary.count > 0 && summary.average !== null ? (
            <View className="flex-row items-center gap-5 rounded-2xl bg-card p-4">
              <View className="items-center gap-1">
                <Text className="text-3xl font-bold text-foreground">
                  {summary.average.toFixed(1)}
                </Text>
                <Stars rating={Math.round(summary.average)} />
                <Text className="text-xs text-muted-foreground">
                  {summary.count} {summary.count === 1 ? "review" : "reviews"}
                </Text>
              </View>
              <View className="flex-1 gap-1.5">
                {(["5", "4", "3", "2", "1"] as const).map((n) => (
                  <View key={n} className="flex-row items-center gap-2">
                    <Text className="w-3 text-xs text-muted-foreground">{n}</Text>
                    <View className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                      <View
                        className="h-2 rounded-full bg-brand"
                        style={{
                          width: `${(summary.distribution[n] / summary.count) * 100}%`,
                        }}
                      />
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <Text className="text-sm text-muted-foreground">No reviews yet</Text>
          )}

          {failure ? (
            <View className="rounded-xl bg-card p-3" accessibilityLiveRegion="polite">
              <Text className="text-sm text-destructive">{failure}</Text>
            </View>
          ) : null}

          {!viewer.signedIn ? (
            <Pressable
              onPress={() => router.push("/(auth)/login")}
              accessibilityRole="button"
              className="h-12 items-center justify-center rounded-xl bg-secondary active:opacity-80"
            >
              <Text className="text-sm font-semibold text-foreground">
                Sign in to write a review
              </Text>
            </Pressable>
          ) : mine && editing ? (
            <ReviewForm
              draft={draft}
              onChange={setDraft}
              onSubmit={() => change.mutate({ kind: "update", id: mine.id, draft })}
              onCancel={() => setEditing(false)}
              submitLabel="Save review"
              busy={change.isPending}
            />
          ) : mine ? (
            <View className="gap-2 rounded-2xl bg-card p-4">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-semibold text-foreground">
                  Your review
                </Text>
                <Stars rating={mine.rating} />
              </View>
              {mine.body ? (
                <Text className="text-sm leading-5 text-foreground">{mine.body}</Text>
              ) : null}
              {mine.hidden ? (
                <Text className="text-xs text-muted-foreground">
                  A moderator has hidden this review, so it cannot be changed.
                </Text>
              ) : change.isPending ? (
                // One write at a time, so a rollback never restores a stale one.
                <Text className="text-xs text-muted-foreground">
                  {mine.id === PENDING_ID ? "Posting" : "Saving"}
                </Text>
              ) : confirming ? (
                <View className="flex-row items-center gap-5">
                  <Text className="flex-1 text-sm text-muted-foreground">
                    Delete your review?
                  </Text>
                  <TextAction
                    label="Delete"
                    danger
                    onPress={() => change.mutate({ kind: "delete", id: mine.id })}
                  />
                  <TextAction label="Keep" onPress={() => setConfirming(false)} />
                </View>
              ) : (
                <View className="flex-row gap-5">
                  <TextAction
                    label="Edit"
                    onPress={() => {
                      setDraft({ rating: mine.rating, body: mine.body });
                      setEditing(true);
                    }}
                  />
                  <TextAction label="Delete" danger onPress={() => setConfirming(true)} />
                </View>
              )}
            </View>
          ) : viewer.canReview ? (
            <ReviewForm
              draft={draft}
              onChange={setDraft}
              onSubmit={() => change.mutate({ kind: "create", draft })}
              submitLabel="Post review"
              busy={change.isPending}
            />
          ) : (
            <Text className="text-sm text-muted-foreground">
              {howToQualify(targetType)}
            </Text>
          )}

          {others.length > 0 ? (
            <View className="gap-6 pt-2">
              {others.map((r) => (
                <ReviewRow
                  key={r.id}
                  review={r}
                  canReport={viewer.signedIn}
                  verifiedLabel={VERIFIED_LABEL[targetType]}
                />
              ))}
            </View>
          ) : null}

          {q.hasNextPage ? (
            <Pressable
              onPress={() => void q.fetchNextPage()}
              disabled={q.isFetchingNextPage}
              accessibilityRole="button"
              className="h-11 items-center justify-center rounded-xl bg-secondary active:opacity-80"
            >
              <Text className="text-sm font-medium text-foreground">
                {q.isFetchingNextPage ? "Loading" : "More reviews"}
              </Text>
            </Pressable>
          ) : null}
        </>
      )}
    </View>
  );
}
