import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, handle } from "@/lib/http";
import { pickEditable, RECORD_TABLES, type RecordTable } from "@/lib/records";

const Body = z.record(z.string(), z.unknown());

export async function POST(req: Request, { params }: { params: Promise<{ table: string }> }) {
  const { table } = await params;
  if (!(RECORD_TABLES as readonly string[]).includes(table)) return fail(404, "Unknown table");
  return handle(req, Body, async ({ supabase, userId }, body) => {
    let values: Record<string, unknown>;
    try {
      values = pickEditable(table as RecordTable, body);
    } catch (e) {
      return fail(400, (e as Error).message);
    }
    // Records the user creates themselves are user_provided by definition.
    const { data, error } = await supabase
      .from(table)
      .insert({ ...values, user_id: userId, provenance: "user_provided" })
      .select("id")
      .single();
    if (error) return fail(400, "Could not save record (missing required fields?)");
    return NextResponse.json({ id: data.id }, { status: 201 });
  });
}
