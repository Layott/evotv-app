import type { Subscription } from "@/lib/types";
import { api } from "./_client";

export type TierId = "free" | "supporter" | "premium" | "plus";

export interface Tier {
  id: TierId;
  name: string;
  priceNgn: number;
  periodDays: number;
  features: string[];
  /**
   * One line saying what the plan is for, and the label for its button.
   *
   * `/api/tiers` has returned both for a while; this type just never listed
   * them, so the upgrade screen invented its own from `features[0]` and a
   * price check. The words belong to whoever edits the ladder, not to the
   * screen rendering it.
   */
  tagline: string;
  cta: string;
  /** Whether it can be bought today. Absent from older backends. */
  onSale?: boolean;
  /** What the plan unlocks. Absent from older backends. */
  capabilities?: string[];
  /** Premium only, and absent from older backends (R93). */
  comparisons?: TierComparison[];
  promises?: { cancel?: string; refund?: string; reminder?: string };
  /** The words beside the "Renew automatically" box. Absent from older backends. */
  renewal?: { label: string; onNote: string; offNote: string };
}

export interface TierComparison {
  item: string;
  priceNgn: number;
  source: string;
  sourceUrl: string;
  checkedOn: string;
}

/**
 * A paid plan the server says can be bought. An older backend sends no
 * `onSale`, and only Premium is assumed for it.
 */
export function isOnSale(tier: Tier): boolean {
  return tier.priceNgn > 0 && (tier.onSale ?? tier.id === "premium");
}

/**
 * The plan that opens premium programmes: the cheapest on sale that says so.
 * An older backend sends no capabilities, and Premium is that plan.
 */
export function premiumPlan(tiers: Tier[] | undefined): Tier | undefined {
  return (tiers ?? [])
    .filter((t) => isOnSale(t) && (t.capabilities?.includes("premiumContent") ?? t.id === "premium"))
    .sort((a, b) => a.priceNgn - b.priceNgn)[0];
}

/** The plan charged next, and a lower plan queued after this one. */
export interface PlanState {
  subscription: Subscription | null;
  renewing?: { planName: string; priceNgn: number; nextChargeAt: string | null } | null;
  then?: { planName: string; from: string; until: string } | null;
  /** Only when a plan was asked about. */
  change?: { kind: string; sentence: string | null; allowed: boolean };
}

/** GET /api/subscriptions/me - auth required. With `plan`, what buying it would do. */
export function getPlanState(plan?: string): Promise<PlanState> {
  return api<PlanState>("/api/subscriptions/me", { query: plan ? { plan } : undefined });
}

/** GET /api/tiers - public, returns full tier ladder. */
export function listTiers(): Promise<Tier[]> {
  return api<Tier[]>("/api/tiers");
}

/** GET /api/subscriptions/me - auth required. */
export async function getActiveSubscription(
  _userId?: string,
): Promise<Subscription | null> {
  const res = await api<{ subscription: Subscription | null }>(
    "/api/subscriptions/me",
  );
  return res.subscription;
}

/** POST /api/subscriptions/cancel - auth required. Also turns off automatic renewal. */
export function cancelSubscription(_userId?: string): Promise<{ ok: true }> {
  return api<{ ok: true }>("/api/subscriptions/cancel", { method: "POST" });
}
