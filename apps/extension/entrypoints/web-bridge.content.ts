import { browser } from "wxt/browser";
import { parseConnectMessage } from "../lib/session";
import type { ToBackground } from "../lib/messages";

/**
 * Runs only on our own web app. Receives the "Connect browser extension" message the page
 * posts to itself and hands the session to the background worker.
 */
export default defineContentScript({
  matches: [`${(process.env.WXT_WEB_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "")}/*`],
  main() {
    window.addEventListener("message", (event) => {
      // same window, same origin only: other frames/pages cannot inject a session
      if (event.source !== window || event.origin !== window.location.origin) return;
      const session = parseConnectMessage(event.data);
      if (!session) return;
      void browser.runtime.sendMessage({ type: "connect", session } satisfies ToBackground);
    });
  },
});
