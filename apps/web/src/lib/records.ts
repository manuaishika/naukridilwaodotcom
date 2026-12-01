/**
 * Mapping between database rows (snake_case) and core types (camelCase), plus the
 * allowlist of editable columns per table. Pure functions: unit tested.
 */
import { CareerProfileSchema, type CareerProfile } from "@jobagent/core";

export const RECORD_TABLES = ["experiences", "education", "skills", "projects", "achievements", "saved_answers"] as const;
export type RecordTable = (typeof RECORD_TABLES)[number];

export const EDITABLE: Record<RecordTable, Record<string, "string" | "string[]" | "boolean" | "number">> = {
  experiences: { company: "string", title: "string", location: "string", start_date: "string", end_date: "string", is_current: "boolean", description: "string", bullets: "string[]" },
  education: { institution: "string", degree: "string", field_of_study: "string", start_date: "string", end_date: "string", grade: "string", description: "string" },
  skills: { name: "string", category: "string", years_experience: "number" },
  projects: { name: "string", role: "string", url: "string", description: "string", bullets: "string[]", technologies: "string[]" },
  achievements: { title: "string", description: "string", kind: "string", date: "string" },
  saved_answers: { question: "string", question_type: "string", answer: "string" },
};

/** Keep only allowlisted columns with the right primitive type. Throws on bad types. */
export function pickEditable(table: RecordTable, input: Record<string, unknown>): Record<string, unknown> {
  const spec = EDITABLE[table];
  const out: Record<string, unknown> = {};
  for (const [col, type] of Object.entries(spec)) {
    if (!(col in input)) continue;
    const v = input[col];
    if (v === null || v === "") { out[col] = null; continue; }
    const ok =
      type === "string" ? typeof v === "string" :
      type === "boolean" ? typeof v === "boolean" :
      type === "number" ? typeof v === "number" && Number.isFinite(v) :
      Array.isArray(v) && v.every((x) => typeof x === "string");
    if (!ok) throw new Error(`Invalid value for ${col}`);
    out[col] = typeof v === "string" ? v.slice(0, 5000) : v;
  }
  return out;
}

type Row = Record<string, any>;

export interface ProfileRows {
  profile: Row | null;
  experiences: Row[]; education: Row[]; skills: Row[]; projects: Row[]; achievements: Row[];
  saved_answers: Row[]; preferences: Row | null;
}

const prov = (r: Row) => ({ id: r.id as string, provenance: r.provenance, sourceDocumentId: r.source_document_id ?? null });

export function rowsToProfile(rows: ProfileRows): CareerProfile {
  const p = rows.profile ?? {};
  const pref = rows.preferences ?? {};
  const wa = (pref.work_authorization ?? {}) as Record<string, unknown>;
  const { requires_sponsorship, ...workAuth } = wa;
  return CareerProfileSchema.parse({
    contact: {
      fullName: p.full_name, email: p.email, phone: p.phone, location: p.location,
      headline: p.headline, summary: p.summary, links: p.links ?? {},
    },
    experiences: rows.experiences.map((r) => ({ ...prov(r), company: r.company, title: r.title, location: r.location, startDate: r.start_date, endDate: r.end_date, isCurrent: r.is_current, description: r.description, bullets: r.bullets ?? [] })),
    education: rows.education.map((r) => ({ ...prov(r), institution: r.institution, degree: r.degree, fieldOfStudy: r.field_of_study, startDate: r.start_date, endDate: r.end_date, grade: r.grade, description: r.description })),
    skills: rows.skills.map((r) => ({ ...prov(r), name: r.name, category: r.category, yearsExperience: r.years_experience == null ? null : Number(r.years_experience) })),
    projects: rows.projects.map((r) => ({ ...prov(r), name: r.name, role: r.role, url: r.url, description: r.description, bullets: r.bullets ?? [], technologies: r.technologies ?? [] })),
    achievements: rows.achievements.map((r) => ({ ...prov(r), title: r.title, description: r.description, kind: r.kind, date: r.date })),
    savedAnswers: rows.saved_answers.map((r) => ({ id: r.id, provenance: r.provenance, question: r.question, questionType: r.question_type, answer: r.answer })),
    preferences: {
      workAuthorization: Object.fromEntries(Object.entries(workAuth).map(([k, v]) => [k, String(v)])),
      requiresSponsorship: typeof requires_sponsorship === "boolean" ? requires_sponsorship : null,
      salaryExpectation: pref.salary_expectation, noticePeriod: pref.notice_period,
      willingToRelocate: pref.willing_to_relocate, eeo: pref.eeo ?? {},
    },
  });
}
