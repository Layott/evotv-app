import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/components/providers";
import { canMultiStream } from "@/lib/api/multi-stream";

/** False until the server says otherwise, so nobody is shown a way in they cannot use. */
export function useCanMultiStream(): boolean {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ["multi-stream", "can", user?.id ?? null],
    queryFn: canMultiStream,
    enabled: Boolean(user),
    staleTime: 60_000,
  });
  return Boolean(user && data);
}
