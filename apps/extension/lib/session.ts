/** Session handling for the extension: stored tokens + refresh. Pure, dependency-injected, unit tested. */

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** epoch seconds */
  expiresAt: number;
}

export interface SessionStore {
  get(): Promise<Session | null>;
  set(s: Session | null): Promise<void>;
}

export type Refresher = (refreshToken: string) => Promise<Session>;

const SKEW_SECONDS = 60;

/** Returns a usable access token, refreshing it if it is about to expire. null => user must reconnect. */
export async function getValidToken(
  store: SessionStore,
  refresh: Refresher,
  nowSeconds: () => number = () => Date.now() / 1000,
): Promise<string | null> {
  const s = await store.get();
  if (!s) return null;
  if (s.expiresAt - SKEW_SECONDS > nowSeconds()) return s.accessToken;
  try {
    const next = await refresh(s.refreshToken);
    await store.set(next);
    return next.accessToken;
  } catch {
    await store.set(null); // refresh token rejected: force a clean reconnect
    return null;
  }
}

export function parseConnectMessage(data: unknown): Session | null {
  const d = data as Partial<Record<string, unknown>> | null;
  if (!d || d.source !== "jobagent-web" || d.type !== "CONNECT") return null;
  if (typeof d.accessToken !== "string" || typeof d.refreshToken !== "string" || typeof d.expiresAt !== "number") return null;
  if (d.accessToken.length < 20 || d.refreshToken.length < 5) return null;
  return { accessToken: d.accessToken, refreshToken: d.refreshToken, expiresAt: d.expiresAt };
}

/** Supabase refresh-token exchange. Uses only the public anon key. */
export function supabaseRefresher(url: string, anonKey: string, fetchImpl: typeof fetch = fetch): Refresher {
  return async (refreshToken) => {
    const res = await fetchImpl(`${url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: anonKey },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) throw new Error(`refresh failed (${res.status})`);
    const j = (await res.json()) as { access_token: string; refresh_token: string; expires_at?: number; expires_in?: number };
    return {
      accessToken: j.access_token,
      refreshToken: j.refresh_token,
      expiresAt: j.expires_at ?? Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600),
    };
  };
}
