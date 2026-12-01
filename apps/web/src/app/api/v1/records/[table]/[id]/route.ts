import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, handle } from "@/lib/http";
import { pickEditable, RECORD_TABLES, type RecordTable } from "@/lib/records";

type Ctx = { params: Promise<{ table: string; id: string }> };
const Body = z.record(z.string(), z.unknown());
const known = (t: string) => (RECORD_TABLES as readonly string[]).includes(t);

/** Editing a record is the user confirming it, so it becomes user_provided. */
export async function PATCH(req: Request, { params }: Ctx) {
  const { table, id } = await params;
  if (!known(table)) return fail(404, "Unknown table");
  return handle(req, Body, async ({ supabase }, body) => {
    let values: Record<string, unknown>;
    try {
      values = pickEditable(table as RecordTable, body);
    } catch (e) {
      return fail(400, (e as Error).message);
    }
    const { data, error } = await supabase
      .from(table)
      .update({ ...values, provenance: "user_provided" })
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) return fail(400, "Could not update record");
    return data ? NextResponse.json({ ok: true }) : fail(404, "Not found");
  });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { table, id } = await params;
  if (!known(table)) return fail(404, "Unknown table");
  return handle(req, null, async ({ supabase }) => {
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  });
}
