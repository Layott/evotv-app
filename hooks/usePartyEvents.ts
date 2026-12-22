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
        // The library reconnects after the server closes the feed cleanly, as it does on a deploy.
        pollingInterval: 5000,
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
      source.addEventListener("error", (event) => {
        if (cancelled) return;
        const failed = source;
        const status = "xhrStatus" in event ? event.xhrStatus : 0;
        if (status >= 400 && status < 500) {
          // Refused: removed, ended or signed out. Closed a tick later, or the library schedules another try.
          setTimeout(() => failed?.close(), 0);
        } else if (status < 200) {
          // The network dropped, which the library does not retry.
          failed?.close();
          timer = setTimeout(() => void connect(), backoff);
          backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
        }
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
