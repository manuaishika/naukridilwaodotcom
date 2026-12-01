"use client";

import { useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

/**
 * Hands the current session to the browser extension. The extension's content script
 * (which runs only on this site) listens for this window message and stores the tokens.
 * The message is posted to this same origin only.
 */
export function ConnectExtension() {
  const [state, setState] = useState<string | null>(null);
  return (
    <div className="card space-y-2">
      <button className="btn btn-primary" onClick={async () => {
        const { data } = await browserClient().auth.getSession();
        if (!data.session) return setState("You are signed out.");
        window.postMessage({
          source: "jobagent-web", type: "CONNECT",
          accessToken: data.session.access_token, refreshToken: data.session.refresh_token, expiresAt: data.session.expires_at,
        }, window.location.origin);
        setState("Sent. If the extension is installed it will confirm in its popup.");
      }}>Connect browser extension</button>
      {state && <p className="muted text-sm">{state}</p>}
    </div>
  );
}
