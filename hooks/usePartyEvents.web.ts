/** The party's live feed in the browser build, which signs in with the cookie. */
import * as React from "react";

import { partyEventsUrl, type PartyFrame } from "@/lib/api/watch-parties";

export function usePartyEvents(token: string, enabled: boolean, onFrame: (frame: PartyFrame) => void) {
  const handler = React.useRef(onFrame);
  handler.current = onFrame;

  React.useEffect(() => {
    if (!enabled) return;
    const source = new EventSource(partyEventsUrl(token), { withCredentials: true });
    source.onmessage = (event) => {
      try {
        handler.current(JSON.parse(event.data) as PartyFrame);
      } catch {
        /* a broken frame is skipped */
      }
    };
    return () => source.close();
  }, [token, enabled]);
}
