import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, handle } from "@/lib/http";

const Patch = z.object({
  status: z.enum(["draft", "applied", "interview", "rejected", "offer"]).optional(),
  notes: z.string().max(5000).nullable().optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(req, Patch, async ({ supabase }, body) => {
    const update: Record<string, unknown> = { ...body };
    if (body.status === "applied") update.applied_at = new Date().toISOString().slice(0, 10);
    const { data, error } = await supabase.from("applications").update(update).eq("id", id).select("id").maybeSingle();
    if (error) throw new Error(error.message);
    return data ? NextResponse.json({ ok: true }) : fail(404, "Not found");
  });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(req, null, async ({ supabase }) => {
    const { error } = await supabase.from("applications").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  });
}
