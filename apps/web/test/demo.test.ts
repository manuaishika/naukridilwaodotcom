import { beforeEach, describe, expect, it } from "vitest";

process.env.DEMO_MODE = "1";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.OPENAI_API_KEY;

const { demoClient, resetDemoDb } = await import("../src/lib/demo/client");
const { isDemo, DEMO_USER_ID } = await import("../src/lib/demo");

const req = (method: string, path: string, body?: unknown) =>
  new Request(`http://localhost${path}`, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const params = <T,>(p: T) => ({ params: Promise.resolve(p) });

beforeEach(() => resetDemoDb());

describe("demo flag", () => {
  it("is off unless DEMO_MODE=1 is set explicitly", () => {
    expect(isDemo()).toBe(true);
    const saved = process.env.DEMO_MODE;
    for (const v of [undefined, "", "0", "true", "yes"]) {
      if (v === undefined) delete process.env.DEMO_MODE; else process.env.DEMO_MODE = v;
      expect(isDemo(), String(v)).toBe(false);
    }
    process.env.DEMO_MODE = saved;
  });
});

describe("demo client behaves like the slice of Supabase the app uses", () => {
  const db = () => demoClient();

  it("selects with filters, projection and ordering", async () => {
    const { data } = await db().from("applications").select("id, company").order("company", { ascending: true });
    expect(data).toHaveLength(6);
    expect(Object.keys(data![0]!)).toEqual(["id", "company"]);
    expect(data!.map((r: any) => r.company)).toEqual([...data!.map((r: any) => r.company)].sort());
    const ai = await db().from("skills").select("*").eq("provenance", "ai_suggested");
    expect(ai.data!.map((r: any) => r.name).sort()).toEqual(["Go", "React"]);
  });

  it("applies defaults on insert and rejects missing required columns and bad enums", async () => {
    const ok = await db().from("skills").insert({ user_id: DEMO_USER_ID, name: "Rust" }).select("id, provenance").single();
    expect(ok.error).toBeNull();
    expect(ok.data!.provenance).toBe("user_provided");
    expect((await db().from("skills").insert({ user_id: DEMO_USER_ID }).select("id").single()).error).not.toBeNull();
    expect((await db().from("skills").insert({ user_id: DEMO_USER_ID, name: "X", provenance: "bogus" }).select("id").single()).error).not.toBeNull();
  });

  it("will not insert rows for another user (stand-in for row-level security)", async () => {
    const r = await db().from("skills").insert({ user_id: "someone-else", name: "Rust" }).select("id").single();
    expect(r.error?.message).toMatch(/row-level security/);
  });

  it("updates, deletes and upserts; single/maybeSingle differ on no match", async () => {
    const upd = await db().from("applications").update({ status: "applied" }).eq("company", "GoCardless").select("id");
    expect(upd.data).toHaveLength(1);
    expect((await db().from("applications").select("status").eq("company", "GoCardless").single()).data!.status).toBe("applied");
    expect((await db().from("applications").select("id").eq("company", "Nope").maybeSingle()).data).toBeNull();
    expect((await db().from("applications").select("id").eq("company", "Nope").single()).error).not.toBeNull();
    await db().from("applications").delete().eq("company", "Stripe");
    expect((await db().from("applications").select("id")).data).toHaveLength(5);
    await db().from("profiles").upsert({ user_id: DEMO_USER_ID, full_name: "Changed" });
    const p = await db().from("profiles").select("full_name, email").maybeSingle();
    expect(p.data).toEqual({ full_name: "Changed", email: "priya.sharma@example.com" }); // merged, not replaced
  });

  it("resets to the seed", async () => {
    await db().from("applications").delete().eq("company", "Stripe");
    resetDemoDb();
    expect((await db().from("applications").select("id")).data).toHaveLength(6);
  });
});

describe("real API routes running against the demo store", () => {
  it("lists applications and updates a status (setting the applied date)", async () => {
    const list = await import("../src/app/api/v1/applications/route");
    const one = await import("../src/app/api/v1/applications/[id]/route");
    const { applications } = await (await list.GET(req("GET", "/api/v1/applications"))).json();
    expect(applications).toHaveLength(6);
    const draft = applications.find((a: any) => a.status === "draft");
    const res = await one.PATCH(req("PATCH", `/x/${draft.id}`, { status: "applied" }), params({ id: draft.id }));
    expect(res.status).toBe(200);
    const after = (await (await list.GET(req("GET", "/api/v1/applications"))).json()).applications.find((a: any) => a.id === draft.id);
    expect(after.status).toBe("applied");
    expect(after.applied_at).toBe(new Date().toISOString().slice(0, 10));
  });

  it("creates, edits (which confirms) and deletes a record", async () => {
    const create = await import("../src/app/api/v1/records/[table]/route");
    const item = await import("../src/app/api/v1/records/[table]/[id]/route");
    const made = await create.POST(req("POST", "/x", { name: "Terraform", years_experience: 2 }), params({ table: "skills" }));
    expect(made.status).toBe(201);
    const { id } = await made.json();
    expect((await create.POST(req("POST", "/x", { years_experience: 1 }), params({ table: "skills" }))).status).toBe(400); // name required
    expect((await create.POST(req("POST", "/x", {}), params({ table: "users" }))).status).toBe(404);
    expect((await item.PATCH(req("PATCH", "/x", { years_experience: 3 }), params({ table: "skills", id }))).status).toBe(200);
    expect((await item.DELETE(req("DELETE", "/x"), params({ table: "skills", id }))).status).toBe(200);
    expect((await item.PATCH(req("PATCH", "/x", { name: "z" }), params({ table: "skills", id }))).status).toBe(404);
  });

  it("'Looks right' / 'Confirm all' turns AI suggestions into the user's own records", async () => {
    const accept = await import("../src/app/api/v1/profile/accept/route");
    const profile = await import("../src/app/api/v1/profile/route");
    const before = await (await profile.GET(req("GET", "/x"))).json();
    const pending = before.skills.filter((s: any) => s.provenance === "ai_suggested");
    expect(pending).toHaveLength(2);
    const one = await accept.POST(req("POST", "/x", { table: "skills", ids: [pending[0].id] }));
    expect((await one.json()).accepted).toBe(1);
    const all = await accept.POST(req("POST", "/x", { table: "skills" }));
    expect((await all.json()).accepted).toBe(1);
    const after = await (await profile.GET(req("GET", "/x"))).json();
    expect(after.skills.every((s: any) => s.provenance === "user_provided")).toBe(true);
  });

  it("exports every table", async () => {
    const exp = await import("../src/app/api/v1/export/route");
    const body = await (await exp.GET(req("GET", "/x"))).json();
    expect(body.experiences.length).toBeGreaterThan(0);
    expect(body.applications).toHaveLength(6);
  });

  it("AI-dependent routes say clearly that AI is off instead of failing vaguely", async () => {
    const answers = await import("../src/app/api/v1/answers/route");
    const res = await answers.POST(req("POST", "/x", { questions: [{ key: "k", label: "First name" }] }));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/switched off in demo mode/);
  });

  it("reset endpoint restores the sample data, and only exists in demo mode", async () => {
    const reset = await import("../src/app/api/v1/demo/reset/route");
    const list = await import("../src/app/api/v1/applications/route");
    const item = await import("../src/app/api/v1/applications/[id]/route");
    const { applications } = await (await list.GET(req("GET", "/x"))).json();
    await item.DELETE(req("DELETE", "/x"), params({ id: applications[0].id }));
    expect((await reset.POST()).status).toBe(200);
    expect((await (await list.GET(req("GET", "/x"))).json()).applications).toHaveLength(6);
    const saved = process.env.DEMO_MODE;
    delete process.env.DEMO_MODE;
    expect((await reset.POST()).status).toBe(404);
    process.env.DEMO_MODE = saved;
  });
});

describe("saving extracted records", () => {
  it("adds new ones for review and leaves skills the user already confirmed untouched", async () => {
    const { insertExtracted } = await import("../src/lib/insert-extracted");
    const skill = (name: string) => ({ provenance: "ai_suggested" as const, name, category: null, yearsExperience: null, sourceDocumentId: null });
    const n = await insertExtracted(demoClient(), DEMO_USER_ID, { contact: {} as never, experiences: [], education: [], projects: [], achievements: [], dropped: [], skills: [skill("python"), skill("Zig"), skill("zig")] }, null);
    expect(n).toBe(1);
    const { data } = await demoClient().from("skills").select("name, provenance");
    expect(data!.filter((r: any) => /python/i.test(r.name))).toEqual([{ name: "Python", provenance: "user_provided" }]);
    expect(data!.find((r: any) => r.name === "Zig")).toMatchObject({ provenance: "ai_suggested" });
  });

  it("chat import says plainly when AI is off, and rejects oversized chats", async () => {
    const { POST } = await import("../src/app/api/v1/chats/import/route");
    expect((await POST(req("POST", "/x", { title: "t", text: "I built a thing for my research paper last year." }))).status).toBe(503);
    expect((await POST(req("POST", "/x", { title: "t", text: "x".repeat(40_001) }))).status).toBe(400);
  });
});
