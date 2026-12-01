import { NextResponse } from "next/server";
import { handle } from "@/lib/http";

const TABLES = [
  "profiles", "documents", "cv_versions", "experiences", "education", "skills", "projects",
  "achievements", "saved_answers", "user_preferences", "jobs", "applications", "application_answers",
] as const;

/** Data export: every row the user owns, as one JSON download. RLS limits it to their rows. */
export async function GET(req: Request) {
  return handle(req, null, async ({ supabase }) => {
    const out: Record<string, unknown> = { exported_at: new Date().toISOString() };
    for (const t of TABLES) {
      const { data, error } = await supabase.from(t).select("*");
      if (error) throw new Error(error.message);
      out[t] = data;
    }
    return new NextResponse(JSON.stringify(out, null, 2), {
      headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="my-data.json"' },
    });
  });
}
