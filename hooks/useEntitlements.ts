import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/components/providers";
import { getMyEntitlements } from "@/lib/api/entitlements";

/**
 * The signed-in viewer's entitlements. `loading` is true only while a signed-in
 * account is still waiting, so a screen decides nothing until it knows (R26).
 */
export function useEntitlements() {
  const { user, isAuthenticated } = useAuth();
  const q = useQuery({
    queryKey: ["entitlements", user?.id],
    queryFn: getMyEntitlements,
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
  return {
    loading: isAuthenticated && q.isPending,
    premiumContent: q.data?.premiumContent ?? false,
    includedPlans: q.data?.includedPlans ?? [],
  };
}
