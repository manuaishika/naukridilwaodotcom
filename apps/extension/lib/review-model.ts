import type { AnswerResult, FieldDescriptor } from "@jobagent/core/page";

/**
 * The review model decides what may be filled. The user must approve each answer;
 * low-confidence, ungrounded and unanswered items are never pre-approved.
 */
export interface ReviewItem {
  key: string;
  label: string;
  kind: FieldDescriptor["kind"];
  options?: string[];
  supported: boolean;
  reason?: string;
  result: AnswerResult | null;
  text: string;
  approved: boolean;
  userEdited: boolean;
  outcome?: "filled" | "skipped" | "failed";
  outcomeReason?: string;
}

export function defaultApproved(r: AnswerResult | null): boolean {
  return (
    !!r &&
    r.status === "answered" &&
    !!r.answer &&
    (r.confidence === "high" || r.confidence === "medium") &&
    r.ungroundedClaims.length === 0 &&
    r.warnings.every((w) => !/allows \d+/.test(w))
  );
}

export function buildReviewItems(fields: FieldDescriptor[], results: AnswerResult[]): ReviewItem[] {
  const byKey = new Map(results.map((r) => [r.key, r]));
  return fields.map((f) => {
    const result = byKey.get(f.key) ?? null;
    return {
      key: f.key,
      label: f.label,
      kind: f.kind,
      options: f.options,
      supported: f.supported,
      reason: f.reason,
      result,
      text: result?.answer ?? "",
      approved: f.supported && !f.hasValue && defaultApproved(result),
      userEdited: false,
    };
  });
}

/** The user typed or changed the answer: they now own it, so it counts as approved if non-empty. */
export function editItem(item: ReviewItem, text: string): void {
  item.text = text;
  item.userEdited = true;
  item.approved = text.trim() !== "";
}

export function toFillMap(items: ReviewItem[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const i of items) if (i.supported && i.approved && i.text.trim()) map[i.key] = i.text;
  return map;
}

export type SavedStatus = "draft" | "edited" | "approved" | "filled" | "needs_input";

export function savedStatus(i: ReviewItem): SavedStatus {
  if (!i.text.trim()) return "needs_input";
  if (i.outcome === "filled") return "filled";
  if (i.userEdited) return "edited";
  return i.approved ? "approved" : "draft";
}

export function toSavedAnswers(items: ReviewItem[]) {
  return items
    .filter((i) => i.result && i.result.strategy !== "skip")
    .map((i) => ({
      question: i.label,
      type: i.result!.type,
      answer: i.text.trim() ? i.text : null,
      status: savedStatus(i),
      confidence: i.result!.confidence,
      evidence: i.result!.evidence,
      missingInfo: i.result!.missingInfo,
      ungroundedClaims: i.userEdited ? [] : i.result!.ungroundedClaims,
    }));
}
