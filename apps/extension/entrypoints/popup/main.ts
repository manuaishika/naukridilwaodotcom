import { browser } from "wxt/browser";
import type { StatusReply, ToBackground } from "../../lib/messages";

const status = document.getElementById("status")!;
const note = document.getElementById("note")!;
const open = document.getElementById("open") as HTMLButtonElement;
const connect = document.getElementById("connect") as HTMLAnchorElement;

connect.href = `${__WEB_ORIGIN__}/extension`;

(async () => {
  const s = (await browser.runtime.sendMessage({ type: "status" } satisfies ToBackground)) as StatusReply;
  status.textContent = s.connected ? "Account connected." : "Not connected yet.";
})();

open.addEventListener("click", async () => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  try {
    // activeTab grants access to this tab only, for this click only.
    await browser.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ["/page.js"],
    });
    window.close();
  } catch {
    note.textContent = "This page can’t be opened by extensions (browser or store pages are blocked).";
  }
});
