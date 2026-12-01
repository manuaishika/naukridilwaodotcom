import { NextResponse } from "next/server";
import { z } from "zod";
import { handle } from "@/lib/http";
import { loadRows } from "@/lib/load-profile";

const Contact = z.object({
  full_name: z.string().max(200).nullish(),
  email: z.string().max(200).nullish(),
  phone: z.string().max(60).nullish(),
  location: z.string().max(200).nullish(),
  headline: z.string().max(300).nullish(),
  summary: z.string().max(3000).nullish(),
  links: z.record(z.string().max(40), z.string().max(500)).optional(),
});

export async function GET(req: Request) {
  return handle(req, null, async ({ supabase, userId }) => NextResponse.json(await loadRows(supabase, userId)));
}

export async function PUT(req: Request) {
  return handle(req, Contact, async ({ supabase, userId }, body) => {
    const { error } = await supabase.from("profiles").upsert({ user_id: userId, ...body });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  });
}
