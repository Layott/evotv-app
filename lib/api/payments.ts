import { api } from "./_client";
import type { TierId } from "./subs";

export interface InitPlanCheckoutInput {
  plan: TierId;
  /** Charge the card every month. Card only. */
  autoRenew: boolean;
}

export interface InitCheckoutResult {
  provider: string;
  redirectUrl?: string;
  reference: string;
  accessCode?: string;
  amountNgn: number;
}

/** POST /api/payments/init - auth required. Starts a plan upgrade. */
export function initPlanCheckout(
  input: InitPlanCheckoutInput,
): Promise<InitCheckoutResult> {
  return api<InitCheckoutResult>("/api/payments/init", {
    method: "POST",
    body: input,
  });
}

/** GET /api/payments/verify/[ref] - verifies a Paystack callback. */
export function verifyPayment(reference: string): Promise<{
  ok: boolean;
  amountNgn?: number;
  status?: string;
}> {
  return api(`/api/payments/verify/${encodeURIComponent(reference)}`);
}
