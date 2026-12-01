import { describe, expect, it, vi } from "vitest";
import { getValidToken, parseConnectMessage, supabaseRefresher, type Session, type SessionStore } from "../lib/session";

const memory = (initial: Session | null): SessionStore & { value: Session | null } => {
  const s = { value: initial, get: async () => s.value, set: async (v: Session | null) => { s.value = v; } };
  return s;
};
const sess = (expiresAt: number): Session => ({ accessToken: "a".repeat(30), refreshToken: "refresh-1", expiresAt });

describe("getValidToken", () => {
  it("returns null when not connected", async () => {
    expect(await getValidToken(memory(null), vi.fn(), () => 1000)).toBeNull();
  });
  it("returns the stored token while it is still valid, without refreshing", async () => {
    const refresh = vi.fn();
    expect(await getValidToken(memory(sess(2000)), refresh, () => 1000)).toBe("a".repeat(30));
    expect(refresh).not.toHaveBeenCalled();
  });
  it("refreshes and persists when about to expire", async () => {
    const store = memory(sess(1030)); // inside the 60s skew
    const next: Session = { accessToken: "b".repeat(30), refreshToken: "refresh-2", expiresAt: 5000 };
    expect(await getValidToken(store, async () => next, () => 1000)).toBe("b".repeat(30));
    expect(store.value).toEqual(next);
  });
  it("clears the session when the refresh token is rejected", async () => {
    const store = memory(sess(0));
    expect(await getValidToken(store, async () => { throw new Error("401"); }, () => 1000)).toBeNull();
    expect(store.value).toBeNull();
  });
});

describe("parseConnectMessage", () => {
  const good = { source: "jobagent-web", type: "CONNECT", accessToken: "x".repeat(30), refreshToken: "refresh", expiresAt: 123 };
  it("accepts a well-formed message", () => expect(parseConnectMessage(good)).toEqual({ accessToken: good.accessToken, refreshToken: "refresh", expiresAt: 123 }));
  it.each([
    [null], ["str"], [{ ...good, source: "other" }], [{ ...good, type: "X" }], [{ ...good, accessToken: "short" }], [{ ...good, expiresAt: "1" }],
  ])("rejects %j", (m) => expect(parseConnectMessage(m)).toBeNull());
});

describe("supabaseRefresher", () => {
  it("posts the refresh token with the public anon key and maps the response", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ access_token: "A", refresh_token: "R", expires_at: 999 }), { status: 200 }));
    const out = await supabaseRefresher("https://p.supabase.co", "anon", f as unknown as typeof fetch)("old");
    expect(out).toEqual({ accessToken: "A", refreshToken: "R", expiresAt: 999 });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://p.supabase.co/auth/v1/token?grant_type=refresh_token");
    expect((init.headers as Record<string, string>).apikey).toBe("anon");
    expect(JSON.parse(init.body as string)).toEqual({ refresh_token: "old" });
  });
  it("throws on HTTP errors", async () => {
    const f = (async () => new Response("no", { status: 400 })) as unknown as typeof fetch;
    await expect(supabaseRefresher("https://p", "k", f)("x")).rejects.toThrow();
  });
});
