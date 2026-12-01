import { NextResponse } from "next/server";
import { z } from "zod";
import { handle } from "@/lib/http";

const Body = z.object({
  work_authorization: z.record(z.string().max(80), z.union([z.string().max(80), z.boolean()])).optional(),
  salary_expectation: z.string().max(200).nullish(),
  notice_period: z.string().max(200).nullish(),
  willing_to_relocate: z.boolean().nullish(),
  eeo: z.record(z.string().max(40), z.string().max(200)).optional(),
});

export async function PUT(req: Request) {
  return handle(req, Body, async ({ supabase, userId }, body) => {
    const { error } = await supabase.from("user_preferences").upsert({ user_id: userId, ...body });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  });
}
