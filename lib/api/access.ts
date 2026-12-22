import { api } from "./_client";

/**
 * Pay per view: what an item costs and whether this account may play it. The
 * server decides both and words the promises; the app writes no price, length or
 * rule of its own.
 */
export type SaleItemType = "stream" | "vod" | "episode";

export interface BuyOption {
  id: string;
  label: string;
  priceNgn: number;
  /** Null is access forever. */
  accessDays: number | null;
  includesReplay: boolean;
}

export interface ItemSale {
  paid: boolean;
  signedIn: boolean;
  includedFor: "none" | "plus" | "premium";
  options: BuyOption[];
  access: { grant: "purchase" | "member" | "staff"; expiresAt: string | null } | null;
  promises: { once: string; cancelled: string; refund: string };
}

export async function getItemSale(itemType: SaleItemType, itemId: string): Promise<ItemSale> {
  const res = await api<{ data: ItemSale }>("/api/purchases", { query: { itemType, itemId } });
  return res.data;
}

/** POST /api/purchases - auth required. Opens a one-off Paystack payment at the option's price. */
export async function buyOption(optionId: string): Promise<{ redirectUrl: string }> {
  const res = await api<{ data: { redirectUrl: string } }>("/api/purchases", {
    method: "POST",
    body: { optionId },
  });
  return res.data;
}
