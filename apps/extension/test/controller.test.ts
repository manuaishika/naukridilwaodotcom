import type { AnswerResult } from "@jobagent/core/page";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountPanel } from "../lib/panel";
import { parsePack } from "../lib/pack";
import type { ApiPath, ApiReply } from "../lib/messages";
import { buildReviewItems, defaultApproved, toFillMap } from "../lib/review-model";

const FORM = `
<form id="app"><label for="fn">First Name</label><input id="fn" name="first_name">
<label for="em">Email</label><input id="em" type="email">
<label for="q1">Describe a time you demonstrated leadership.</label><textarea id="q1"></textarea>
<label for="q2">Tell us about a time you resolved a conflict</label><textarea id="q2"></textarea>
<fieldset><legend>Are you legally authorized to work in the United Kingdom?</legend><label><input type="radio" name="wa" value="y"> Yes</label><label><input type="radio" name="wa" value="n"> No</label></fieldset>
<button type="submit" id="go">Submit application</button></form>`;

const ans = (p: Partial<AnswerResult> & Pick<AnswerResult, "key" | "question">): AnswerResult => ({
  type: "open_ended", strategy: "open_ended", status: "answered", answer: null, source: "generated", evidence: [], confidence: "high",
  missingInfo: [], ungroundedClaims: [], askUser: [], warnings: [], ...p,
});

function setup(answers: AnswerResult[] | ((q: Array<{ key: string }>) => AnswerResult[]), reply?: ApiReply) {
  document.body.innerHTML = FORM;
  const calls: Array<{ path: ApiPath; body: any }> = [];
  const call = vi.fn(async (path: ApiPath, body: unknown): Promise<ApiReply> => {
    calls.push({ path, body: body as any });
    if (reply) return reply;
    if (path === "/api/v1/answers") {
      const qs = (body as any).questions as Array<{ key: string }>;
      return { ok: true, data: { answers: typeof answers === "function" ? answers(qs) : answers } };
    }
    return { ok: true, data: { id: "app-1" } };
  });
  const panel = mountPanel({ doc: document, isTopFrame: true, webOrigin: "https://app.example.com", call });
  return { panel, c: panel.controller, calls, call };
}

describe("review model", () => {
  it("only pre-approves confident, grounded, answered items", () => {
    const base = ans({ key: "k", question: "q", answer: "text" });
    expect(defaultApproved(base)).toBe(true);
    expect(defaultApproved({ ...base, confidence: "medium" })).toBe(true);
    expect(defaultApproved({ ...base, confidence: "low" })).toBe(false);
    expect(defaultApproved({ ...base, ungroundedClaims: ["Google"] })).toBe(false);
    expect(defaultApproved({ ...base, status: "needs_input", answer: null })).toBe(false);
    expect(defaultApproved({ ...base, warnings: ["Answer is 900 characters; the field allows 500."] })).toBe(false);
    expect(defaultApproved(null)).toBe(false);
  });

  it("never includes unsupported or unapproved items in the fill map", () => {
    const fields = [
      { key: "a", label: "A", kind: "text", required: false, maxLength: null, nameHint: "", domId: "", section: null, supported: true, hasValue: false },
      { key: "b", label: "B", kind: "file", required: false, maxLength: null, nameHint: "", domId: "", section: null, supported: false, hasValue: false },
      { key: "c", label: "C", kind: "text", required: false, maxLength: null, nameHint: "", domId: "", section: null, supported: true, hasValue: true },
    ] as const;
    const items = buildReviewItems([...fields], [ans({ key: "a", question: "A", answer: "x" }), ans({ key: "b", question: "B", answer: "y" }), ans({ key: "c", question: "C", answer: "z" })]);
    expect(toFillMap(items)).toEqual({ a: "x" }); // b unsupported, c already has user-typed value
  });
});

describe("assistant flow (real DOM, fake API)", () => {
  beforeEach(() => { document.body.innerHTML = ""; });

  it("scan -> generate -> fill: fills approved answers, leaves the rest, never submits", async () => {
    const { c, calls } = setup((qs) => [
      ans({ key: "first-name:text", question: "First Name", type: "first_name", strategy: "direct", source: "profile", answer: "Priya" }),
      ans({ key: "email:email", question: "Email", type: "email", strategy: "direct", source: "profile", answer: "p@example.com" }),
      ans({ key: "describe-a-time-you-demonstrated-leadership:textarea", question: "x", type: "behavioral_leadership", answer: "I led a team of 5 at Acme.", confidence: "medium", evidence: [{ id: "exp:1", label: "Acme — Lead", provenance: "verified" }] }),
      ans({ key: "tell-us-about-a-time-you-resolved-a-conflict:textarea", question: "y", type: "behavioral_conflict", status: "needs_input", confidence: "none", askUser: ["Describe a conflict you resolved."] }),
      ans({ key: "are-you-legally-authorized-to-work-in-the-united-kingdom:radio", question: "z", type: "work_authorization", strategy: "sensitive", status: "sensitive_unset", confidence: "none" }),
    ]);
    const onSubmit = vi.fn((e: Event) => e.preventDefault());
    document.getElementById("app")!.addEventListener("submit", onSubmit);
    const goClick = vi.fn();
    document.getElementById("go")!.addEventListener("click", goClick);

    c.scan();
    expect(c.fields.filter((f) => f.supported)).toHaveLength(5);
    await c.generate();
    expect(calls.map((x) => x.path)).toEqual(["/api/v1/answers"]); // no posting on this page, so no job analysis
    await c.fill();

    expect((document.getElementById("fn") as HTMLInputElement).value).toBe("Priya");
    expect((document.getElementById("em") as HTMLInputElement).value).toBe("p@example.com");
    expect((document.getElementById("q1") as HTMLTextAreaElement).value).toBe("I led a team of 5 at Acme.");
    expect((document.getElementById("q2") as HTMLTextAreaElement).value).toBe(""); // needs input: untouched
    expect(Array.from(document.querySelectorAll<HTMLInputElement>('input[name="wa"]')).some((r) => r.checked)).toBe(false); // sensitive: untouched
    expect(onSubmit).not.toHaveBeenCalled();
    expect(goClick).not.toHaveBeenCalled();
  });

  it("does not fill a low-confidence answer until the user approves it", async () => {
    const { c } = setup([ans({ key: "describe-a-time-you-demonstrated-leadership:textarea", question: "q", answer: "Maybe I led things.", confidence: "low", ungroundedClaims: ["Google"] })]);
    c.scan(); await c.generate(); await c.fill();
    expect((document.getElementById("q1") as HTMLTextAreaElement).value).toBe("");
    c.approve("describe-a-time-you-demonstrated-leadership:textarea", true);
    await c.fill();
    expect((document.getElementById("q1") as HTMLTextAreaElement).value).toBe("Maybe I led things.");
  });

  it("treats text the user types for a needs-input question as approved", async () => {
    const key = "tell-us-about-a-time-you-resolved-a-conflict:textarea";
    const { c } = setup([ans({ key, question: "q", type: "behavioral_conflict", status: "needs_input", confidence: "none" })]);
    c.scan(); await c.generate();
    c.edit(key, "My own words about a conflict.");
    await c.fill();
    expect((document.getElementById("q2") as HTMLTextAreaElement).value).toBe("My own words about a conflict.");
  });

  it("renders page and model text as text, never as HTML", async () => {
    const evil = `<img src=x onerror="alert(1)"><script>alert(2)</script>`;
    const { c, panel } = setup([ans({ key: "describe-a-time-you-demonstrated-leadership:textarea", question: "q", answer: evil, confidence: "medium", warnings: [evil], missingInfo: [evil] })]);
    c.scan(); await c.generate();
    expect(panel.root.querySelector("img")).toBeNull();
    expect(panel.root.querySelector("script")).toBeNull();
    expect(panel.root.textContent).toContain("<img src=x");
  });

  it("is invisible to the page's own scanner (closed shadow root)", async () => {
    const { c } = setup([]);
    c.scan();
    const before = c.fields.length;
    c.scan();
    expect(c.fields.length).toBe(before); // panel inputs never show up as page fields
  });

  it("asks the user to connect on 401", async () => {
    const { c } = setup([], { ok: false, status: 401, error: "Not connected" });
    c.scan(); await c.generate();
    expect(c.needsConnect).toBe(true);
    expect(c.message).toMatch(/Connect your account/);
  });

  it("saves the application with statuses, and keeps ungrounded claims only for untouched answers", async () => {
    const key = "describe-a-time-you-demonstrated-leadership:textarea";
    const { c, calls } = setup([ans({ key, question: "q", type: "behavioral_leadership", answer: "I led 30 people.", confidence: "low", ungroundedClaims: ["30"] })]);
    c.scan(); await c.generate();
    c.company = "Stripe"; c.title = "Staff Engineer";
    await c.save();
    const first = calls.at(-1)!.body.answers[0];
    expect(first).toMatchObject({ status: "draft", ungroundedClaims: ["30"] });
    c.edit(key, "I led a team."); c.savedId = null;
    await c.save();
    expect(calls.at(-1)!.body.answers[0]).toMatchObject({ status: "edited", ungroundedClaims: [] });
    expect(calls.at(-1)!.body.job).toMatchObject({ company: "Stripe", title: "Staff Engineer" });
  });

  it("requires company and title before saving", async () => {
    const { c, calls } = setup([]);
    c.title = ""; c.company = "";
    await c.save();
    expect(calls.find((x) => x.path === "/api/v1/applications")).toBeUndefined();
  });
});

describe("job title prefill from the page title", () => {
  it.each([
    ["Staff Engineer, Payments | Example Co", "Staff Engineer, Payments", "Example Co"],
    ["Backend Engineer - Acme", "Backend Engineer", "Acme"],
    ["Apply", "Apply", ""],
    ["Senior Dev - Platform - Initech", "Senior Dev", ""], // ambiguous: don't guess a company
  ])("%s", (title, role, company) => {
    const { c } = setup([]);
    document.title = title;
    c.scan();
    expect([c.title, c.company]).toEqual([role, company]);
  });
});

describe("editing in the panel", () => {
  it("keeps the same text box (focus, cursor, scroll) while the user types, and updates approval live", async () => {
    const { c, panel } = setup([ans({ key: "describe-a-time-you-demonstrated-leadership:textarea", question: "q", status: "needs_input", confidence: "none" })]);
    c.scan(); await c.generate();
    const box = panel.root.querySelector("textarea")!;
    box.value = "My answer";
    box.dispatchEvent(new Event("input", { bubbles: true }));
    expect(panel.root.querySelector("textarea")).toBe(box); // not re-created on each keystroke
    expect(box.closest(".card")!.querySelector<HTMLInputElement>("input[type=checkbox]")!.checked).toBe(true);
    const fill = [...panel.root.querySelectorAll("button")].find((b) => b.textContent!.includes("Fill application"))!;
    expect(fill.disabled).toBe(false);
    expect(fill.textContent).toContain("(1)");
  });
});

describe("answer packs (no account, server or key)", () => {
  const pack = (answers: object[], extra = {}) => JSON.stringify({ version: 1, job: { title: "Intern", company: "Lab" }, answers, ...extra });

  it("fills by field id or label, holds back answers marked for review, and calls no API", async () => {
    const { c, calls } = setup([]);
    c.loadPack(pack([{ field: "fn", value: "Asha" }, { label: "Describe a time you demonstrated leadership", value: "Draft text", review: true }, { field: "q2", value: "", note: "Tell us in your words" }]));
    await c.fill();
    const v = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
    expect([v("fn"), v("q1"), v("q2")]).toEqual(["Asha", "", ""]);
    c.approve("describe-a-time-you-demonstrated-leadership:textarea", true);
    await c.fill();
    expect(v("q1")).toBe("Draft text");
    expect([c.title, c.company]).toEqual(["Intern", "Lab"]);
    expect(calls).toHaveLength(0);
  });

  it("attaches the CV to the CV field only, and never answers a certification", async () => {
    const { c } = setup([]);
    document.body.innerHTML = `<label for="cv">Resume/CV</label><input id="cv" type="file" accept=".pdf"><label for="cl">Cover Letter</label><input id="cl" type="file"><label for="ce">I hereby certify this is true</label><select id="ce"><option value=""></option><option>I agree</option></select>`;
    c.loadPack(pack([{ field: "ce", value: "I agree" }], { cv: { name: "me.pdf", type: "application/pdf", base64: btoa("%PDF-") } }));
    await c.fill();
    const files = (id: string) => [...((document.getElementById(id) as HTMLInputElement).files ?? [])].map((f) => f.name);
    expect(files("cv")).toEqual(["me.pdf"]);
    expect(files("cl")).toEqual([]);
    expect((document.getElementById("ce") as HTMLSelectElement).value).toBe("");
  });

  it("rejects files that are not packs", () => {
    for (const bad of ["nope", "{}", '{"version":1,"answers":[{"value":"x"}]}']) expect(() => parsePack(bad)).toThrow();
  });
});
