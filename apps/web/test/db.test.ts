import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Runs supabase/migrations/0001_init.sql in an in-process Postgres with minimal stand-ins
 * for Supabase's auth/storage schemas, then checks row-level security and ownership triggers.
 * This validates our SQL, not Supabase itself.
 */
const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";

let db: PGlite;
const as = async (user: string, fn: () => Promise<unknown>) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`);
  try { return await fn(); } finally { await db.exec("reset role;"); }
};

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
    -- real Supabase ships storage.objects with RLS already enabled
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    grant usage on schema auth, storage, public to authenticated;
  `);
  await db.exec(readFileSync(new URL("../../../supabase/migrations/0001_init.sql", import.meta.url), "utf8"));
  await db.exec(`grant select, insert, update, delete on all tables in schema public to authenticated;
                 grant select, insert, update, delete on storage.objects to authenticated;
                 insert into auth.users values ('${A}'), ('${B}');`);
});

describe("migration + RLS", () => {
  it("applies cleanly and enables RLS on every public table", async () => {
    const r = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
    expect(r.rows).toEqual([]);
  });

  it("lets a user create and read their own rows, but not another user's", async () => {
    await as(A, () => db.query(`insert into experiences (user_id, company, title) values ('${A}', 'Acme', 'Eng')`));
    await as(B, () => db.query(`insert into experiences (user_id, company, title) values ('${B}', 'Beta', 'Eng')`));
    const seenByA = await as(A, () => db.query<{ company: string }>(`select company from experiences`)) as { rows: { company: string }[] };
    expect(seenByA.rows.map((r) => r.company)).toEqual(["Acme"]);
  });

  it("blocks inserting a row owned by someone else", async () => {
    await expect(as(A, () => db.query(`insert into skills (user_id, name) values ('${B}', 'Go')`))).rejects.toThrow(/row-level security/);
  });

  it("blocks updating or deleting another user's rows (silently affects zero rows)", async () => {
    const upd = await as(B, () => db.query(`update experiences set title = 'Hacked' where company = 'Acme' returning id`)) as { rows: unknown[] };
    expect(upd.rows).toHaveLength(0);
    const del = await as(B, () => db.query(`delete from experiences where company = 'Acme' returning id`)) as { rows: unknown[] };
    expect(del.rows).toHaveLength(0);
  });

  it("defaults provenance to user_provided and accepts ai_suggested", async () => {
    const r = await as(A, () => db.query<{ provenance: string }>(
      `insert into skills (user_id, name) values ('${A}', 'Python') returning provenance`)) as { rows: { provenance: string }[] };
    expect(r.rows[0]!.provenance).toBe("user_provided");
    await as(A, () => db.query(`insert into skills (user_id, name, provenance) values ('${A}', 'Rust', 'ai_suggested')`));
    await expect(as(A, () => db.query(`insert into skills (user_id, name, provenance) values ('${A}', 'X', 'bogus')`))).rejects.toThrow();
  });

  it("prevents attaching another user's CV version, job or application", async () => {
    const appB = await as(B, () => db.query<{ id: string }>(
      `insert into applications (user_id, company, job_title) values ('${B}', 'Stripe', 'Eng') returning id`)) as { rows: { id: string }[] };
    // A tries to add an answer to B's application, claiming it as their own
    await expect(as(A, () => db.query(
      `insert into application_answers (user_id, application_id, question, question_type) values ('${A}', '${appB.rows[0]!.id}', 'q', 't')`)))
      .rejects.toThrow(/different user/);

    const cvB = await as(B, () => db.query<{ id: string }>(
      `insert into cv_versions (user_id, label) values ('${B}', 'main') returning id`)) as { rows: { id: string }[] };
    await expect(as(A, () => db.query(
      `insert into applications (user_id, company, job_title, cv_version_id) values ('${A}', 'X', 'Y', '${cvB.rows[0]!.id}')`)))
      .rejects.toThrow(/different user/);
  });

  it("allows only one default CV per user", async () => {
    await as(A, () => db.query(`insert into cv_versions (user_id, label, is_default) values ('${A}', 'one', true)`));
    await expect(as(A, () => db.query(`insert into cv_versions (user_id, label, is_default) values ('${A}', 'two', true)`))).rejects.toThrow();
  });

  it("scopes storage objects to the user's own folder", async () => {
    await as(A, () => db.query(`insert into storage.objects (bucket_id, name) values ('documents', '${A}/cv.pdf')`));
    await expect(as(A, () => db.query(`insert into storage.objects (bucket_id, name) values ('documents', '${B}/cv.pdf')`))).rejects.toThrow(/row-level security/);
  });

  it("cascades deletion from the auth user", async () => {
    await db.exec(`delete from auth.users where id = '${A}'`);
    for (const t of ["experiences", "skills", "cv_versions", "applications"]) {
      const r = await db.query<{ n: number }>(`select count(*)::int n from ${t} where user_id = '${A}'`);
      expect(r.rows[0]!.n).toBe(0);
    }
    const b = await db.query<{ n: number }>(`select count(*)::int n from experiences where user_id = '${B}'`);
    expect(b.rows[0]!.n).toBe(1);
  });
});
