import { NextResponse } from "next/server";
import { z } from "zod";
import { handle } from "@/lib/http";
import { RECORD_TABLES } from "@/lib/records";

const Body = z.object({
  table: z.enum(RECORD_TABLES.filter((t) => t !== "saved_answers") as [string, ...string[]]),
  /** omit to accept every pending AI suggestion in the table */
  ids: z.array(z.string().uuid()).max(500).optional(),
});

/**
 * The user reviewed AI-extracted records and accepts them as their own.
 * ai_suggested -> user_provided. (verified requires a supporting document and is
 * set only by the document-linking flow, never here.)
 */
export async function POST(req: Request) {
  return handle(req, Body, async ({ supabase }, body) => {
    let q = supabase.from(body.table).update({ provenance: "user_provided" }).eq("provenance", "ai_suggested");
    if (body.ids) q = q.in("id", body.ids);
    const { data, error } = await q.select("id");
    if (error) throw new Error(error.message);
    return NextResponse.json({ accepted: data?.length ?? 0 });
  });
}
