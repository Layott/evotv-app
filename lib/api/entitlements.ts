import type { TierId } from "./subs";
import { api } from "./_client";

/** What the server says this account may do. Screens ask it, never the role name. */
export interface Entitlements {
  premiumContent: boolean;
  /** Plans the account already carries (staff, comped). Absent from older backends. */
  includedPlans?: TierId[];
}

export function getMyEntitlements(): Promise<Entitlements> {
  return api<Entitlements>("/api/me/entitlements");
}
