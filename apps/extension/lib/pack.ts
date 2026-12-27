import { mustAnswerYourself, type AnswerResult, type DetectedField } from "@jobagent/core/page";

/**
 * An "answer pack": answers prepared ahead of time for one application, loaded from a file on the
 * user's own computer. It lets the panel fill a form with no account, server or API key, and
 * nothing in it is uploaded or stored.
 */
export interface PackAnswer {
  /** the field's id/name (best), or the start of its label */
  field?: string;
  label?: string;
  value: string;
  /** where it came from, shown to the user */
  source?: string;
  /** true => shown but not pre-approved until the user ticks it */
  review?: boolean;
  note?: string;
}
export interface AnswerPack {
  version: 1;
  job?: { title?: string; company?: string; url?: string };
  answers: PackAnswer[];
  /** base64 file for the CV upload field */
  cv?: { name: string; type: string; base64: string };
}

export function parsePack(text: string): AnswerPack {
  let p: any;
  try { p = JSON.parse(text); } catch { throw new Error("That file is not a valid answer pack"); }
  if (p?.version !== 1 || !Array.isArray(p.answers)) throw new Error("That file is not a valid answer pack");
  for (const a of p.answers) {
    if (typeof a?.value !== "string" || (typeof a.field !== "string" && typeof a.label !== "string")) throw new Error("The answer pack has an entry without a field or value");
  }
  if (p.cv && (typeof p.cv.name !== "string" || typeof p.cv.base64 !== "string")) throw new Error("The CV in the answer pack is unreadable");
  return p as AnswerPack;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function findPackAnswer(pack: AnswerPack, field: DetectedField): PackAnswer | null {
  const ids = field.domId.split(/\s+/).map((x) => x.replace(/\[\].*$/, ""));
  const byId = pack.answers.find((a) => a.field && ids.includes(a.field.replace(/\[\]$/, "")));
  if (byId) return byId;
  const label = norm(field.label);
  return pack.answers.find((a) => !a.field && a.label && (label === norm(a.label) || (norm(a.label).length >= 12 && label.startsWith(norm(a.label))))) ?? null;
}

/** Same result shape as the API, so review, approval and filling behave identically. */
export function packResults(pack: AnswerPack, fields: DetectedField[]): AnswerResult[] {
  return fields.flatMap((f): AnswerResult[] => {
    const a = findPackAnswer(pack, f);
    const base = {
      key: f.key, question: f.label, type: "unknown" as const, strategy: "open_ended" as const, evidence: [], missingInfo: [],
      ungroundedClaims: [], warnings: [], source: "none" as const, confidence: "none" as const,
    };
    if (mustAnswerYourself(f.label)) return [{ ...base, status: "skipped" as const, strategy: "skip" as const, answer: null, askUser: ["Read this and answer it yourself."] }];
    if (!a) return [];
    if (!a.value) return [{ ...base, status: "needs_input" as const, answer: null, askUser: [a.note ?? "This one needs you."] }];
    return [{
      ...base, status: "answered" as const, answer: a.value, source: "saved_answer" as const,
      confidence: a.review ? ("low" as const) : ("high" as const),
      evidence: a.source ? [{ id: "pack", label: a.source, provenance: "user_provided" as const }] : [],
      askUser: a.note ? [a.note] : [],
    }];
  });
}

export function packCv(pack: AnswerPack): File | null {
  if (!pack.cv) return null;
  const bytes = Uint8Array.from(atob(pack.cv.base64), (c) => c.charCodeAt(0));
  return new File([bytes], pack.cv.name, { type: pack.cv.type });
}
