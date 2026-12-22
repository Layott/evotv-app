import * as React from "react";

import { api } from "@/lib/api/_client";
import { sameVideo, tokenOf, withToken } from "@/lib/playback-src";

const RENEW_GAP_MS = 30_000;

/** The address to play, and a way to renew it when the server refuses it (a long pause). */
export function usePlaybackSrc(incoming: string): [string, () => Promise<boolean>] {
  const [held, setHeld] = React.useState(incoming);
  const src = sameVideo(held, incoming) ? held : incoming;
  if (src !== held) setHeld(src);
  const last = React.useRef(0);

  const renew = React.useCallback(async () => {
    const token = tokenOf(src);
    if (!token || Date.now() - last.current < RENEW_GAP_MS) return false;
    last.current = Date.now();
    try {
      const res = await api<{ data?: { token?: string } }>("/api/playback/renew", { query: { t: token } });
      const next = res.data?.token;
      if (!next || next === token) return false;
      setHeld(withToken(src, next));
      return true;
    } catch {
      return false;
    }
  }, [src]);

  return [src, renew];
}
