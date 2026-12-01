import type { CareerProfile, EvidenceItem } from "./types.js";

const range = (start?: string | null, end?: string | null, current?: boolean) => {
  if (!start && !end) return "";
  return `${start ?? "?"} – ${current || !end ? "present" : end}`;
};

const join = (parts: Array<string | null | undefined | false>) =>
  parts.filter((p): p is string => !!p && p.trim().length > 0).join("\n");

/**
 * Turn a career profile into retrievable evidence items.
 *
 * INVARIANT: records with provenance "ai_suggested" are dropped here, so an
 * unreviewed AI extraction can never be quoted back to the user as their own
 * experience. This is the single choke point; tests assert it.
 */
export function buildEvidence(profile: CareerProfile): EvidenceItem[] {
  const items: EvidenceItem[] = [];
  const ok = <T extends { provenance: string }>(r: T) => r.provenance !== "ai_suggested";

  const summary = profile.contact.summary?.trim();
  if (summary) {
    items.push({
      id: "summary",
      kind: "summary",
      label: "Profile summary",
      text: summary,
      provenance: "user_provided",
      tags: [],
    });
  }

  for (const e of profile.experiences.filter(ok)) {
    items.push({
      id: `exp:${e.id}`,
      kind: "experience",
      label: `${e.company} — ${e.title}`,
      text: join([
        `${e.title} at ${e.company}${e.location ? `, ${e.location}` : ""} ${range(e.startDate, e.endDate, e.isCurrent)}`.trim(),
        e.description,
        ...e.bullets.map((b) => `- ${b}`),
      ]),
      provenance: e.provenance as "verified" | "user_provided",
      tags: [],
    });
  }

  for (const e of profile.education.filter(ok)) {
    items.push({
      id: `edu:${e.id}`,
      kind: "education",
      label: `${e.institution}${e.degree ? ` — ${e.degree}` : ""}`,
      text: join([
        `${e.degree ?? "Studies"}${e.fieldOfStudy ? ` in ${e.fieldOfStudy}` : ""} at ${e.institution} ${range(e.startDate, e.endDate)}`.trim(),
        e.grade ? `Grade: ${e.grade}` : null,
        e.description,
      ]),
      provenance: e.provenance as "verified" | "user_provided",
      tags: [],
    });
  }

  for (const p of profile.projects.filter(ok)) {
    items.push({
      id: `proj:${p.id}`,
      kind: "project",
      label: `Project: ${p.name}`,
      text: join([
        `${p.name}${p.role ? ` (${p.role})` : ""}`,
        p.description,
        ...p.bullets.map((b) => `- ${b}`),
        p.technologies.length ? `Technologies: ${p.technologies.join(", ")}` : null,
      ]),
      provenance: p.provenance as "verified" | "user_provided",
      tags: p.technologies,
    });
  }

  for (const a of profile.achievements.filter(ok)) {
    items.push({
      id: `ach:${a.id}`,
      kind: "achievement",
      label: a.title,
      text: join([a.title, a.kind ? `(${a.kind})` : null, a.date, a.description]),
      provenance: a.provenance as "verified" | "user_provided",
      tags: [],
    });
  }

  for (const s of profile.skills.filter(ok)) {
    items.push({
      id: `skill:${s.id}`,
      kind: "skill",
      label: `Skill: ${s.name}`,
      text: `${s.name}${s.yearsExperience != null ? ` (${s.yearsExperience} years)` : ""}`,
      provenance: s.provenance as "verified" | "user_provided",
      tags: [s.name],
    });
  }

  for (const a of profile.savedAnswers.filter(ok)) {
    items.push({
      id: `ans:${a.id}`,
      kind: "saved_answer",
      label: `Your earlier answer: ${a.question.slice(0, 60)}`,
      text: `Q: ${a.question}\nA: ${a.answer}`,
      provenance: a.provenance as "verified" | "user_provided",
      tags: [],
    });
  }

  return items;
}

/** Total professional experience in years: union of dated, non-AI experience ranges. */
export function totalYearsExperience(profile: CareerProfile, now = new Date()): number | null {
  const parse = (s?: string | null): number | null => {
    if (!s) return null;
    const m = s.match(/^(\d{4})(?:-(\d{1,2}))?/);
    if (!m) return null;
    return Number(m[1]) * 12 + (m[2] ? Number(m[2]) - 1 : 0);
  };
  const nowM = now.getFullYear() * 12 + now.getMonth();
  const spans: Array<[number, number]> = [];
  for (const e of profile.experiences) {
    if (e.provenance === "ai_suggested") continue;
    const s = parse(e.startDate);
    if (s == null) continue;
    const end = e.isCurrent || !e.endDate ? nowM : parse(e.endDate);
    if (end == null || end < s) continue;
    spans.push([s, end]);
  }
  if (spans.length === 0) return null;
  spans.sort((a, b) => a[0] - b[0]);
  let months = 0;
  let [cs, ce] = spans[0]!;
  for (const [s, e] of spans.slice(1)) {
    if (s <= ce) ce = Math.max(ce, e);
    else {
      months += ce - cs;
      [cs, ce] = [s, e];
    }
  }
  months += ce - cs;
  return Math.round((months / 12) * 10) / 10;
}
