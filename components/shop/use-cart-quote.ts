import * as React from "react";
import { useQuery } from "@tanstack/react-query";

import { ApiError } from "@/lib/api/_client";
import { quoteCart, type CartQuote, type CreateOrderItem } from "@/lib/api/orders";
import { getDiscountCode, setDiscountCode } from "./cart-store";

/**
 * The cart's cost as the server works it out, with the code the buyer typed.
 * A refused code leaves the plain totals on screen and says why.
 */
export function useCartQuote(lines: CreateOrderItem[]) {
  const [code, setCode] = React.useState(getDiscountCode);
  const items = lines.map(({ productId, variantId, qty }) => ({ productId, variantId, qty }));

  const query = useQuery({
    queryKey: ["cart-quote", items, code],
    enabled: items.length > 0,
    retry: false,
    staleTime: 30_000,
    queryFn: async (): Promise<{ quote: CartQuote; refusal: string | null }> => {
      try {
        return { quote: await quoteCart(items, code || undefined), refusal: null };
      } catch (err) {
        if (!code || !(err instanceof ApiError)) throw err;
        return { quote: await quoteCart(items), refusal: err.message };
      }
    },
  });

  function apply(typed: string) {
    const next = typed.trim().toUpperCase();
    setDiscountCode(next);
    // The same code typed again is asked again.
    if (next === code) void query.refetch();
    else setCode(next);
  }

  return {
    quote: query.data?.quote ?? null,
    refusal: code ? (query.data?.refusal ?? null) : null,
    error: query.error ? "We could not work out your total. Check your connection." : null,
    retry: () => void query.refetch(),
    checking: query.isFetching,
    apply,
  };
}
