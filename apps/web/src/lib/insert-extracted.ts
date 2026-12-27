import type { CvExtraction } from "@jobagent/core";
import type { SupabaseClient } from "@supabase/supabase-js";

const snake = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter(([k]) => k !== "sourceDocumentId").map(([k, v]) => [k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase()), v]));

/**
 * Save extracted records for review (always ai_suggested). Skills the user already has are left
 * alone, so importing twice never fails on, or downgrades, a confirmed record.
 */
export async function insertExtracted(supabase: SupabaseClient, userId: string, ex: CvExtraction, documentId: string | null): Promise<number> {
  const { data: have, error: e } = await supabase.from("skills").select("name").eq("user_id", userId);
  if (e) throw new Error(e.message);
  const seen = new Set((have ?? []).map((r) => String(r.name).toLowerCase()));
  const skills = ex.skills.filter((s) => !seen.has(s.name.toLowerCase()) && seen.add(s.name.toLowerCase()));

  let saved = 0;
  for (const [table, rows] of [
    ["experiences", ex.experiences], ["education", ex.education], ["skills", skills],
    ["projects", ex.projects], ["achievements", ex.achievements],
  ] as const) {
    if (!rows.length) continue;
    const { error } = await supabase.from(table).insert(rows.map((r) => ({ ...snake(r as never), user_id: userId, source_document_id: documentId })));
    if (error) throw new Error(`${table}: ${error.message}`);
    saved += rows.length;
  }
  return saved;
}
