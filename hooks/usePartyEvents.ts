/**
 * The party's live feed, native. The feed is for members only, so it carries the session token.
 * Reconnects with a backoff; the server's first frame says where the host is, so nothing is missed.
 */
import * as React from "react";
import EventSource from "react-native-sse";

import { getToken } from "@/lib/api/_client";
import { partyEventsUrl, type PartyFrame } from "@/lib/api/watch-parties";

const MAX_BACKOFF_MS = 30_000;

export function usePartyEvents(token: string, enabled: boolean, onFrame: (frame: PartyFrame) => void) {
  const handler = React.useRef(onFrame);
  handler.current = onFrame;

  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let backoff = 1000;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let source: EventSource | null = null;

    const connect = async () => {
      const session = await getToken();
      if (cancelled) return;
      source = new EventSource(partyEventsUrl(token), {
        headers: session ? { Authorization: `Bearer ${session}` } : {},
        // The library's own reconnect is off: this one backs off.
        pollingInterval: 0,
      });
      source.addEventListener("open", () => {
        backoff = 1000;
      });
      source.addEventListener("message", (event) => {
        if (cancelled || !event.data) return;
        try {
          handler.current(JSON.parse(event.data) as PartyFrame);
        } catch {
          /* a broken frame is skipped */
        }
      });
      source.addEventListener("error", () => {
        if (cancelled) return;
        source?.close();
        timer = setTimeout(() => void connect(), backoff);
        backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
      });
    };
    void connect();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      source?.close();
    };
  }, [token, enabled]);
}
