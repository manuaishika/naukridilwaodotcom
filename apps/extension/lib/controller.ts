import {
  describeField, detectValidationErrors, extractJobPosting, fillAllAsync, scanForm,
  type AnswerResult, type DetectedField, type JobPosting, type JobProfile, type RequirementMatch, type ValidationIssue,
} from "@jobagent/core/page";
import type { ApiPath, ApiReply } from "./messages";
import { packCv, packResults, parsePack, type AnswerPack } from "./pack";
import { buildReviewItems, editItem, toFillMap, toSavedAnswers, type ReviewItem } from "./review-model";

export interface ControllerDeps {
  doc: Document;
  isTopFrame: boolean;
  call(path: ApiPath, body: unknown): Promise<ApiReply>;
  onChange(): void;
}

/**
 * All behaviour of the assistant, with no DOM rendering, so it can be tested directly.
 * There is intentionally no method that submits a form or clicks a page button.
 */
export class Controller {
  posting: JobPosting | null = null;
  job: JobProfile | null = null;
  jobId: string | null = null;
  coverage: RequirementMatch[] = [];
  fields: DetectedField[] = [];
  items: ReviewItem[] = [];
  issues: ValidationIssue[] = [];
  company = "";
  title = "";
  message = "Open a job application, then press “Scan application”.";
  needsConnect = false;
  busy = false;
  savedId: string | null = null;
  pack: AnswerPack | null = null;

  constructor(private deps: ControllerDeps) {}

  private set(msg: string) {
    this.message = msg;
    this.deps.onChange();
  }

  private async guarded(fn: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.deps.onChange();
    try {
      await fn();
    } catch (e) {
      this.set(`Something went wrong: ${(e as Error).message}`);
    } finally {
      this.busy = false;
      this.deps.onChange();
    }
  }

  /** Returns data, or null after recording a user-facing error. */
  private async api<T>(path: ApiPath, body: unknown): Promise<T | null> {
    const r = await this.deps.call(path, body);
    if (r.ok) {
      this.needsConnect = false;
      return r.data as T;
    }
    if (r.status === 401) {
      this.needsConnect = true;
      this.set("Connect your account first (open the web app’s Extension page and press Connect).");
    } else {
      this.set(r.error);
    }
    return null;
  }

  // 1. Scan application
  scan() {
    this.fields = scanForm(this.deps.doc);
    this.posting = this.deps.isTopFrame ? extractJobPosting(this.deps.doc, this.deps.doc.location.href) : null;
    if (this.posting) {
      this.company ||= this.posting.company ?? "";
      this.title ||= this.posting.title ?? "";
    } else if (!this.title) {
      // Page titles look like "Role | Company" or "Role - Company". Prefill only; the user can edit both.
      const parts = this.deps.doc.title.split(/\s+[|\u2013\u2014-]\s+/).map((x) => x.trim()).filter(Boolean);
      this.title = (parts[0] ?? "").slice(0, 120);
      if (parts.length === 2) this.company ||= parts[1]!.slice(0, 120);
    }
    const previous = new Map(this.items.map((i) => [i.key, i]));
    this.items = buildReviewItems(this.fields.map(describeField), []).map((fresh) => previous.get(fresh.key) ?? fresh);

    const ok = this.fields.filter((f) => f.supported).length;
    const manual = this.fields.length - ok;
    this.set(
      this.fields.length === 0
        ? "No form fields found on this page (or step). If the form is inside another frame or hasn’t loaded, try again."
        : `Found ${ok} field${ok === 1 ? "" : "s"} to fill${manual ? ` and ${manual} for you to do yourself` : ""}${this.posting ? `, and the job “${this.posting.title ?? "posting"}”` : ""}.`,
    );
  }

  // 2. Generate answers
  generate() {
    return this.guarded(async () => {
      if (this.fields.length === 0) this.scan();
      if (this.fields.length === 0) return;

      if (this.posting && !this.job) {
        this.set("Reading the job description…");
        const a = await this.api<{ jobId: string; job: JobProfile; coverage: RequirementMatch[] }>("/api/v1/analyze-job", {
          url: this.posting.url, title: this.posting.title, company: this.posting.company, description: this.posting.description.slice(0, 30000),
        });
        if (this.needsConnect) return;
        if (a) { this.job = a.job; this.jobId = a.jobId; this.coverage = a.coverage; this.company ||= a.job.company ?? ""; this.title ||= a.job.title ?? ""; }
      }

      const todo = this.items.filter((i) => i.supported && !i.result && !this.fields.find((f) => f.key === i.key)?.hasValue);
      if (todo.length === 0) return this.set("Nothing new to generate for this page.");

      this.set(`Preparing answers for ${todo.length} field${todo.length === 1 ? "" : "s"}…`);
      const questions = todo.map((i) => {
        const f = this.fields.find((x) => x.key === i.key)!;
        return { key: f.key, label: f.label, inputType: f.kind, options: f.options, nameHint: f.nameHint, required: f.required, maxLength: f.maxLength };
      });
      const res = await this.api<{ answers: AnswerResult[] }>("/api/v1/answers", {
        questions: questions.slice(0, 60),
        job: this.job
          ? { title: this.job.title, company: this.job.company, summary: this.job.summary, requiredSkills: this.job.requiredSkills.slice(0, 40), responsibilities: this.job.responsibilities.slice(0, 20) }
          : this.company || this.title ? { title: this.title || null, company: this.company || null } : undefined,
      });
      if (!res) return;
      const rebuilt = buildReviewItems(this.fields.map(describeField), res.answers);
      const fresh = new Map(rebuilt.map((i) => [i.key, i]));
      this.items = this.items.map((old) => (old.result ? old : fresh.get(old.key) ?? old));
      const ready = this.items.filter((i) => i.approved).length;
      const ask = this.items.filter((i) => i.supported && !i.text && i.result && ["needs_input", "sensitive_unset"].includes(i.result.status)).length;
      this.set(`${ready} answer${ready === 1 ? " is" : "s are"} ready to fill. ${ask ? `${ask} need${ask === 1 ? "s" : ""} your input. ` : ""}Review each one, then press “Fill application”.`);
    });
  }

  edit(key: string, text: string) {
    const i = this.items.find((x) => x.key === key);
    // No re-render here: redrawing would replace the box the user is typing in.
    if (i) editItem(i, text);
  }

  approve(key: string, approved: boolean) {
    const i = this.items.find((x) => x.key === key);
    if (i && i.supported && (!approved || i.text.trim())) { i.approved = approved; this.deps.onChange(); }
  }

  /** Use answers prepared earlier, from a file on this computer. Nothing is uploaded. */
  loadPack(text: string) {
    try {
      this.pack = parsePack(text);
    } catch (e) {
      return this.set((e as Error).message);
    }
    this.scan();
    this.company = this.pack.job?.company || this.company;
    this.title = this.pack.job?.title || this.title;
    this.items = buildReviewItems(this.fields.map(describeField), packResults(this.pack, this.fields));
    const cv = this.cvField();
    const ready = this.items.filter((i) => i.approved).length;
    const review = this.items.filter((i) => i.result?.status === "answered" && !i.approved).length;
    const ask = this.items.filter((i) => i.result?.status === "needs_input").length;
    this.set(`${ready} answers ready${cv ? " plus your CV" : ""}. ${review ? `${review} to read and tick. ` : ""}${ask ? `${ask} need your answer. ` : ""}Then press “Fill application”.`);
  }

  private cvField() {
    return this.pack?.cv ? this.fields.find((f) => f.kind === "file" && !f.hasValue && /resume|\bcv\b|curriculum/i.test(f.label)) : undefined;
  }

  // 3. Fill application
  fill() {
    return this.guarded(async () => {
      // Re-scan first: a re-rendered page replaces elements, so stale references would silently fail.
      const live = new Map(scanForm(this.deps.doc).map((f) => [f.key, f]));
      this.fields = this.fields.map((f) => live.get(f.key) ?? f);
      const map = toFillMap(this.items.filter((i) => i.outcome !== "filled" || i.userEdited));
      const cvField = this.cvField();
      const file = cvField && this.pack ? packCv(this.pack) : null;
      const targets = this.fields.filter((f) => f.key in map || (file && f.key === cvField!.key));
      if (targets.length === 0) return this.set("No approved answers to fill yet.");
      this.set(`Filling ${targets.length} field${targets.length === 1 ? "" : "s"}…`);
      const outcomes = await fillAllAsync(targets, map, file ? { files: { [cvField!.key]: file } } : {});
      for (const o of outcomes) {
        const i = this.items.find((x) => x.key === o.key);
        if (i) { i.outcome = o.status; i.outcomeReason = o.reason; }
      }
      const n = (s: string) => outcomes.filter((o) => o.status === s).length;
      this.set(`Filled ${n("filled")}, skipped ${n("skipped")}, failed ${n("failed")}. Check the page, then submit it yourself.`);
    });
  }

  // 4. Review
  check() {
    this.issues = detectValidationErrors(this.deps.doc);
    this.set(this.issues.length ? `The page reports ${this.issues.length} problem${this.issues.length === 1 ? "" : "s"}.` : "The page reports no validation problems.");
  }

  // 5. Save application
  save() {
    return this.guarded(async () => {
      if (!this.company.trim() || !this.title.trim()) return this.set("Enter the company and job title first.");
      const r = await this.api<{ id: string }>("/api/v1/applications", {
        job: { jobId: this.jobId, url: this.deps.doc.location.href, title: this.title.trim().slice(0, 300), company: this.company.trim().slice(0, 300) },
        status: "draft",
        answers: toSavedAnswers(this.items).slice(0, 100),
      });
      if (r) { this.savedId = r.id; this.set("Saved to your applications as a draft. Update the status on the dashboard once you submit."); }
    });
  }
}
