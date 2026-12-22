import { api, ApiError } from "./_client";

/**
 * Reviews (R90). The Reviews model lives on the backend: the average, the count,
 * who may write and what is hidden are all decided there. The app only asks.
 */

export type ReviewTargetType =
  | "show"
  | "episode"
  | "vod"
  | "stream"
  | "event"
  | "product"
  | "plan";

/** The server's cap, mirrored so the keyboard stops where the API would refuse. */
export const REVIEW_BODY_MAX = 2000;

export interface Review {
  id: string;
  rating: number;
  body: string;
  createdAt: string;
  updatedAt: string;
  verified: boolean;
  mine: boolean;
  author: { name: string | null; handle: string | null; image: string | null };
}

export interface ReviewSummary {
  average: number | null;
  count: number;
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
}

export interface ReviewViewer {
  signedIn: boolean;
  canReview: boolean;
  reason?: string;
  mine?: { id: string; rating: number; body: string } | null;
}

export interface ReviewsPage {
  summary: ReviewSummary;
  items: Review[];
  nextCursor: string | null;
  viewer: ReviewViewer;
}

interface Envelope<T> {
  status: "ok";
  data: T;
}

/**
 * The `x-bot-check` value for a new review (R68). The one place this app gets
 * it: point it at the solver in `lib/bot-check.ts` once that lands. Until then
 * no header is sent and the server answers BOT_CHECK_REQUIRED.
 */
async function getBotCheckHeader(): Promise<string | null> {
  return null;
}

export async function listReviews(
  targetType: ReviewTargetType,
  targetId: string,
  cursor?: string | null,
): Promise<ReviewsPage> {
  const res = await api<Envelope<ReviewsPage>>("/api/reviews", {
    query: { targetType, targetId, cursor },
  });
  return res.data;
}

export async function createReview(input: {
  targetType: ReviewTargetType;
  targetId: string;
  rating: number;
  body: string;
}): Promise<Review> {
  const botCheck = await getBotCheckHeader();
  const res = await api<Envelope<Review>>("/api/reviews", {
    method: "POST",
    body: input,
    headers: botCheck ? { "x-bot-check": botCheck } : undefined,
  });
  return res.data;
}

export async function updateReview(
  id: string,
  input: { rating: number; body: string },
): Promise<void> {
  await api(`/api/reviews/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: input,
  });
}

export async function deleteReview(id: string): Promise<void> {
  await api(`/api/reviews/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** A plain sentence for a refusal. Server codes, never its raw text (R44). */
export function reviewErrorMessage(err: unknown): string {
  const code =
    err instanceof ApiError && err.body && typeof err.body === "object"
      ? (err.body as { code?: string }).code
      : undefined;
  switch (code) {
    case "AUTH_REQUIRED":
      return "Sign in again, then try once more.";
    case "VALIDATION_FAILED":
      return "Pick a rating from 1 to 5 and keep the text under 2000 characters.";
    case "REVIEW_NOT_ELIGIBLE":
      return "This account cannot review this yet.";
    case "REVIEW_EXISTS":
      return "You have already reviewed this.";
    case "REVIEW_NOT_FOUND":
      return "That review is no longer there.";
    case "RATE_LIMITED":
      return "Too many tries. Wait a few minutes, then try again.";
    case "BOT_CHECK_REQUIRED":
    case "BOT_CHECK_FAILED":
      return "We could not check this request. Try again.";
    default:
      return "Check your connection and try again.";
  }
}
