import { browser } from "wxt/browser";
import { getValidToken, supabaseRefresher, type Session, type SessionStore } from "../lib/session";
import type { ApiReply, StatusReply, ToBackground } from "../lib/messages";

const KEY = "session";

const store: SessionStore = {
  async get() {
    const r = await browser.storage.local.get(KEY);
    return (r[KEY] as Session | undefined) ?? null;
  },
  async set(s) {
    if (s) await browser.storage.local.set({ [KEY]: s });
    else await browser.storage.local.remove(KEY);
  },
};

const refresher = supabaseRefresher(__SUPABASE_URL__, __SUPABASE_ANON_KEY__);

const ALLOWED_PATHS = new Set(["/api/v1/analyze-job", "/api/v1/answers", "/api/v1/applications"]);

async function callApi(path: string, body: unknown): Promise<ApiReply> {
  if (!ALLOWED_PATHS.has(path)) return { ok: false, status: 400, error: "Unsupported request" };
  const token = await getValidToken(store, refresher);
  if (!token) return { ok: false, status: 401, error: "Not connected" };
  try {
    const res = await fetch(`${__WEB_ORIGIN__}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: (data as { error?: string }).error ?? `Request failed (${res.status})` };
    return { ok: true, data };
  } catch {
    return { ok: false, status: 0, error: "Could not reach the service. Check your connection." };
  }
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: ToBackground, sender) => {
    // Only our own extension pages and content scripts may use the bridge.
    if (sender.id !== browser.runtime.id) return;

    if (message.type === "api") return callApi(message.path, message.body);

    if (message.type === "connect") {
      // The session may only be set by the content script running on our web app's origin.
      const fromWeb = sender.url ? new URL(sender.url).origin === __WEB_ORIGIN__ : false;
      if (!fromWeb) return Promise.resolve({ ok: false });
      return store.set(message.session).then(() => ({ ok: true }));
    }

    if (message.type === "status") {
      return store.get().then((s): StatusReply => ({ connected: !!s, webOrigin: __WEB_ORIGIN__ }));
    }
  });
});
