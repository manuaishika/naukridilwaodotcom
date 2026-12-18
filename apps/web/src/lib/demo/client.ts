import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_USER_ID } from "./index";
import { seed } from "./seed";

/**
 * An in-memory stand-in for the part of the Supabase client this app uses, so the real
 * API routes and pages run unchanged in demo mode. It is NOT a database: it enforces only
 * the user scoping, required columns and defaults the app relies on.
 */
type Row = Record<string, any>;
type Db = Record<string, Row[]>;

const g = globalThis as unknown as { __demoDb?: Db };
const db = (): Db => (g.__demoDb ??= seed());
export const resetDemoDb = () => { g.__demoDb = seed(); };

const REQUIRED: Record<string, string[]> = {
  experiences: ["company", "title"], education: ["institution"], skills: ["name"], projects: ["name"],
  achievements: ["title"], saved_answers: ["question", "answer"], applications: ["company", "job_title"],
  application_answers: ["application_id", "question", "question_type"], jobs: ["url"],
};
const PK: Record<string, string> = { profiles: "user_id", user_preferences: "user_id" };
const RECORD_TABLES = new Set(["experiences", "education", "skills", "projects", "achievements", "saved_answers"]);
const PROVENANCE = new Set(["verified", "user_provided", "ai_suggested"]);
const STATUS = new Set(["draft", "applied", "interview", "rejected", "offer"]);

type Result = { data: any; error: { message: string } | null };

class Builder implements PromiseLike<Result> {
  private filters: Array<(r: Row) => boolean> = [];
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private payload: any;
  private cols = "*";
  private ord?: { col: string; asc: boolean };
  private mode: "many" | "single" | "maybe" = "many";

  constructor(private table: string) {}

  select(cols = "*") { this.cols = cols; return this; }
  insert(p: Row | Row[]) { this.op = "insert"; this.payload = p; return this; }
  update(p: Row) { this.op = "update"; this.payload = p; return this; }
  upsert(p: Row) { this.op = "upsert"; this.payload = p; return this; }
  delete() { this.op = "delete"; return this; }
  eq(col: string, val: unknown) { this.filters.push((r) => r[col] === val); return this; }
  in(col: string, vals: unknown[]) { this.filters.push((r) => vals.includes(r[col])); return this; }
  order(col: string, o: { ascending?: boolean } = {}) { this.ord = { col, asc: o.ascending ?? true }; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  single() { this.mode = "single"; return this; }
  then<A, B>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.run()).then(ok, bad);
  }

  private project(rows: Row[]): Row[] {
    if (this.cols === "*") return rows.map((r) => ({ ...r }));
    const keys = this.cols.split(",").map((c) => c.trim()).filter(Boolean);
    return rows.map((r) => Object.fromEntries(keys.map((k) => [k, r[k]])));
  }

  private shape(rows: Row[]): Result {
    let out = this.project(rows);
    if (this.ord) {
      const { col, asc } = this.ord;
      out = [...out].sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (asc ? 1 : -1));
    }
    if (this.mode === "many") return { data: out, error: null };
    if (this.mode === "single") return out.length === 1 ? { data: out[0], error: null } : { data: null, error: { message: "Expected exactly one row" } };
    return { data: out[0] ?? null, error: null };
  }

  private validate(table: string, row: Row): string | null {
    for (const c of REQUIRED[table] ?? []) if (row[c] == null || row[c] === "") return `null value in column "${c}"`;
    if ("provenance" in row && !PROVENANCE.has(row.provenance)) return "invalid input value for enum provenance";
    if (table === "applications" && !STATUS.has(row.status)) return "invalid input value for enum application_status";
    return null;
  }

  private run(): Result {
    const rows = (db()[this.table] ??= []);
    const mine = (r: Row) => !("user_id" in r) || r.user_id === DEMO_USER_ID; // stand-in for row-level security
    const matches = (r: Row) => mine(r) && this.filters.every((f) => f(r));
    const now = new Date().toISOString();

    switch (this.op) {
      case "select":
        return this.shape(rows.filter(matches));

      case "insert": {
        const created: Row[] = [];
        for (const p of Array.isArray(this.payload) ? this.payload : [this.payload]) {
          const row: Row = {
            id: crypto.randomUUID(), created_at: now,
            ...(RECORD_TABLES.has(this.table) ? { provenance: "user_provided" } : {}),
            ...(this.table === "applications" ? { status: "draft", updated_at: now } : {}),
            ...(this.table === "application_answers" ? { status: "draft", evidence: [], missing_info: [], ungrounded_claims: [] } : {}),
            ...p,
          };
          if ("user_id" in row && row.user_id !== DEMO_USER_ID) return { data: null, error: { message: "new row violates row-level security policy" } };
          const err = this.validate(this.table, row);
          if (err) return { data: null, error: { message: err } };
          created.push(row);
        }
        rows.push(...created);
        return this.shape(created);
      }

      case "update": {
        const hit = rows.filter(matches);
        for (const r of hit) {
          const next = { ...r, ...this.payload, updated_at: now };
          const err = this.validate(this.table, next);
          if (err) return { data: null, error: { message: err } };
          Object.assign(r, next);
        }
        return this.shape(hit);
      }

      case "upsert": {
        const pk = PK[this.table];
        const existing = pk ? rows.find((r) => r[pk] === this.payload[pk] && mine(r)) : undefined;
        if (existing) Object.assign(existing, this.payload, { updated_at: now });
        else rows.push({ id: crypto.randomUUID(), created_at: now, ...this.payload });
        return this.shape([existing ?? rows.at(-1)!]);
      }

      case "delete": {
        const hit = rows.filter(matches);
        db()[this.table] = rows.filter((r) => !hit.includes(r));
        return this.shape(hit);
      }
    }
  }
}

export function demoClient(): SupabaseClient {
  const user = { id: DEMO_USER_ID, email: "priya.sharma@example.com" };
  const client = {
    from: (table: string) => new Builder(table),
    auth: {
      getUser: async () => ({ data: { user }, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      signOut: async () => ({ error: null }),
    },
    storage: { from: () => ({ upload: async () => ({ data: {}, error: null }), remove: async () => ({ data: [], error: null }) }) },
  };
  return client as unknown as SupabaseClient;
}
