import { browser } from "wxt/browser";
import { mountPanel, type Panel } from "../lib/panel";
import type { ApiReply, ToBackground } from "../lib/messages";

/**
 * Injected on demand (toolbar click -> scripting.executeScript), never statically on every site.
 * Declared as an *unlisted* script so it adds nothing to the manifest: a runtime-registered
 * content script would make WXT add its match patterns (<all sites>) to host_permissions.
 * Runs in each frame of the tab; a frame shows the panel only if it has something to fill.
 */
export default defineUnlistedScript({
  main() {
    const w = window as unknown as { __jobagentPanel?: Panel };
    if (w.__jobagentPanel) return; // already open in this frame

    const isTop = window.top === window;
    // quick pre-check so empty iframes (ads, widgets) don't each grow a panel
    const hasFields = document.querySelectorAll("input:not([type=hidden]), textarea, select").length >= 2;
    if (!isTop && !hasFields) return;

    w.__jobagentPanel = mountPanel({
      doc: document,
      isTopFrame: isTop,
      webOrigin: __WEB_ORIGIN__,
      call: (path, body) =>
        browser.runtime.sendMessage({ type: "api", path, body } satisfies ToBackground) as Promise<ApiReply>,
    });
    w.__jobagentPanel.controller.scan();
  },
});
