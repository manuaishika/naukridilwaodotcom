import type { QuestionType } from "./classify";
import type { EvidenceItem } from "./types";

const STOP = new Set(
  `a an the and or but of to in on at for with by from as is are was were be been being it its this that these those
  you your yours we our us they their i me my do does did have has had will would can could should may might
  describe tell give example time please about what which who how when where why any all some more most other such
  than then there here into out up down over under again further once also very just not no yes if so too s t`
    .split(/\s+/)
    .filter(Boolean),
);

/** Light stemmer: enough to match lead/leading/leads, manage/managed/management. */
export function stem(word: string): string {
  let w = word.toLowerCase();
  if (w.length <= 3) return w;
  for (const suf of ["ments", "ment", "ingly", "ings", "ing", "edly", "ed", "ies", "es", "s", "ly"]) {
    if (w.endsWith(suf) && w.length - suf.length >= 3) {
      w = w.slice(0, -suf.length);
      if (suf === "ies") w += "y";
      break;
    }
  }
  if (w.endsWith("e") && w.length > 4) w = w.slice(0, -1);
  return w;
}

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9+#.]+/g) ?? [])
    .map((t) => t.replace(/^[.+]+|[.]+$/g, ""))
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

/**
 * Terms that indicate evidence for a kind of question. These are expansions,
 * not the question itself: "leadership" should find "led a team of five".
 */
const TYPE_TERMS: Partial<Record<QuestionType, string[]>> = {
  behavioral_leadership: ["lead", "led", "leader", "leadership", "manage", "managed", "mentor", "supervise", "head", "headed", "captain", "coordinate", "president", "chair", "founded", "organised", "organized", "team", "directed"],
  behavioral_teamwork: ["team", "collaborate", "collaborated", "together", "cross-functional", "pair", "group", "partnered", "worked with", "stakeholder", "contributed"],
  behavioral_conflict: ["conflict", "disagree", "disagreement", "negotiate", "resolve", "resolved", "mediate", "mediated", "stakeholder", "compromise", "tension"],
  behavioral_failure: ["fail", "failure", "mistake", "learned", "lesson", "setback", "missed", "rollback", "postmortem", "incident"],
  behavioral_challenge: ["challenge", "challenging", "solved", "solve", "overcame", "difficult", "complex", "debug", "fixed", "improved", "reduced", "optimised", "optimized", "migrated"],
  behavioral_achievement: ["achieved", "award", "won", "increased", "reduced", "improved", "delivered", "launched", "shipped", "grew", "saved", "recognised", "recognized", "%"],
  behavioral_initiative: ["initiated", "proposed", "founded", "started", "built", "created", "launched", "volunteered", "introduced", "designed", "automated"],
  strengths: ["achieved", "built", "led", "delivered", "improved", "skilled", "award"],
};

export type EvidenceMode = "match" | "profile" | "user_only";

export interface TypeConfig {
  mode: EvidenceMode;
  /** Information only the applicant can supply; always reported as missing. */
  needsFromUser?: (ctx: { company?: string | null }) => string | null;
  /**
   * The question asks for the applicant's own ideas or views. A draft is offered, but it is
   * never marked confident or pre-approved: only they can say it is what they think.
   */
  opinion?: boolean;
  /** Sentences to ask the user when evidence is insufficient. */
  ask: (ctx: { company?: string | null; question: string }) => string;
}

export const TYPE_CONFIG: Partial<Record<QuestionType, TypeConfig>> = {
  behavioral_leadership: { mode: "match", ask: () => "Describe a situation where you led or guided others (what you did and the result). We found nothing in your profile about this." },
  behavioral_teamwork: { mode: "match", ask: () => "Describe a project where you worked closely with others. We found nothing in your profile about this." },
  behavioral_conflict: { mode: "match", ask: () => "Describe a disagreement or conflict you resolved at work or study. We found nothing in your profile about this." },
  behavioral_failure: { mode: "match", ask: () => "Describe something that went wrong, what you did, and what you learned. This is rarely written in a CV, so we need it from you." },
  behavioral_challenge: { mode: "match", ask: () => "Describe a difficult problem you solved. We found nothing matching in your profile." },
  behavioral_achievement: { mode: "match", ask: () => "Describe an achievement you are proud of, with the result. We found nothing matching in your profile." },
  behavioral_initiative: { mode: "match", ask: () => "Describe something you started or improved without being asked. We found nothing matching in your profile." },
  skills_experience: { mode: "match", ask: () => "Describe your experience with this. We found nothing in your profile that mentions it." },
  open_ended: { mode: "match", ask: ({ question }) => `We could not find relevant information in your profile for: "${question}". Please write a short answer.` },
  motivation_company: {
    mode: "profile",
    needsFromUser: ({ company }) => `Your personal reason for wanting to work at ${company ?? "this company"} (only you know this)`,
    ask: ({ company }) => `Why do you want to work at ${company ?? "this company"}? Add one or two real reasons and we will build the answer around them.`,
  },
  motivation_role: { mode: "profile", ask: () => "Add some experience or education to your profile so we can explain your fit for this role." },
  strengths: { mode: "profile", ask: () => "Add some experience or achievements to your profile so we can describe your strengths." },
  about_you: { mode: "profile", ask: () => "Add a summary or some experience to your profile so we can introduce you." },
  cover_letter: { mode: "profile", ask: () => "Add some experience or education to your profile so we can write a cover letter." },
  research_project: { mode: "profile", ask: () => "Add a research project to your profile (what you asked, what you did, what you found)." },
  research_proposal: { mode: "profile", opinion: true, ask: () => "What problem would you want to work on, and why? One or two rough sentences is enough to start from." },
  field_opinion: { mode: "user_only", ask: () => "Which recent paper or result genuinely excited you, and why? Name it and we can help you shape the answer." },
  interest_keywords: { mode: "profile", opinion: true, ask: () => "Give one to three keywords for your interests." },
  mentor_choice: { mode: "user_only", ask: () => "Choose who you want to work with. We never pick people for you." },
  weaknesses: { mode: "user_only", ask: () => "Weaknesses are personal reflections we cannot infer from a CV. Write your own short answer (we will save it for next time)." },
  additional_info: { mode: "user_only", ask: () => "Is there anything else you want to add? (We will not invent anything.)" },
};

export interface Retrieved {
  item: EvidenceItem;
  score: number;
  matchedTerms: string[];
  typeHits: number;
  contentHits: number;
}

export type Sufficiency = "strong" | "weak" | "none";

export interface RetrievalResult {
  results: Retrieved[];
  sufficiency: Sufficiency;
}

function itemTokens(item: EvidenceItem): Set<string> {
  return new Set([...tokenize(item.text), ...item.tags.flatMap(tokenize)]);
}

/**
 * Lexical retrieval with type-aware term expansion. Deterministic and cheap.
 * Fail-safe: when unsure it reports weaker sufficiency, which leads to asking
 * the user rather than guessing.
 */
export function retrieveEvidence(
  items: EvidenceItem[],
  q: { question: string; type: QuestionType; jobTerms?: string[] },
  k = 4,
): RetrievalResult {
  const cfg = TYPE_CONFIG[q.type];
  const mode: EvidenceMode = cfg?.mode ?? "match";

  const contentTerms = [...new Set(tokenize(q.question))];
  const typeTerms = [...new Set((TYPE_TERMS[q.type] ?? []).flatMap(tokenize))];
  const jobTerms = [...new Set((q.jobTerms ?? []).flatMap(tokenize))];

  const scored: Retrieved[] = items
    .filter((i) => i.kind !== "saved_answer" || mode !== "user_only") // saved answers handled separately for user_only
    .map((item) => {
      const toks = itemTokens(item);
      const matched: string[] = [];
      let typeHits = 0;
      let contentHits = 0;
      let jobHits = 0;
      for (const t of typeTerms) if (toks.has(t)) { typeHits++; matched.push(t); }
      for (const t of contentTerms) if (toks.has(t)) { contentHits++; matched.push(t); }
      for (const t of jobTerms) if (toks.has(t)) jobHits++;
      // Skill-name items are tiny; don't let one-word matches dominate narrative evidence.
      const kindWeight = item.kind === "skill" ? 0.5 : item.kind === "summary" ? 0.6 : 1;
      const score = (typeHits * 2 + contentHits * 1.5 + Math.min(jobHits, 4) * 0.5) * kindWeight;
      return { item, score, matchedTerms: [...new Set(matched)], typeHits, contentHits };
    });

  if (mode === "profile") {
    // Profile-wide questions: take the most relevant narrative evidence, recency-agnostic.
    const narrative = scored
      .filter((s) => ["experience", "education", "project", "achievement", "summary"].includes(s.item.kind))
      .sort((a, b) => b.score - a.score || kindRank(a.item) - kindRank(b.item));
    const top = narrative.slice(0, Math.max(k, 5));
    return { results: top, sufficiency: top.length > 0 ? "strong" : "none" };
  }

  if (mode === "user_only") return { results: [], sufficiency: "none" };

  const ranked = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
  if (ranked.length === 0) return { results: [], sufficiency: "none" };

  const best = ranked[0]!;
  const narrativeKind = ["experience", "project", "achievement", "saved_answer", "education"].includes(best.item.kind);
  const typed = typeTerms.length > 0;
  // Typed (behavioural) questions need a real type-term hit in narrative evidence.
  // Untyped questions need at least one meaningful content term hit.
  const strong = typed
    ? best.typeHits >= 1 && narrativeKind && best.typeHits + best.contentHits >= 2
    : best.contentHits >= 1 && (narrativeKind || best.contentHits >= 2);
  // A single generic hit isn't enough to write a story from; ask instead.
  return { results: ranked, sufficiency: strong ? "strong" : "weak" };
}

function kindRank(i: EvidenceItem) {
  return { experience: 0, project: 1, achievement: 2, education: 3, summary: 4 }[i.kind as string] ?? 5;
}

/** Find a previously saved answer to (nearly) the same question. */
export function findSavedAnswer(
  items: EvidenceItem[],
  question: string,
): EvidenceItem | null {
  const q = new Set(tokenize(question));
  if (q.size < 3) return null;
  let best: { item: EvidenceItem; sim: number } | null = null;
  for (const item of items) {
    if (item.kind !== "saved_answer") continue;
    const qLine = item.text.split("\n")[0]!.replace(/^Q:\s*/, "");
    const t = new Set(tokenize(qLine));
    const inter = [...q].filter((x) => t.has(x)).length;
    const sim = inter / (q.size + t.size - inter);
    if (sim >= 0.7 && (!best || sim > best.sim)) best = { item, sim };
  }
  return best?.item ?? null;
}
