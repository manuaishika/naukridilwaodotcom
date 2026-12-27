import { generateAnswers } from "@jobagent/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getProvider } from "@/lib/ai";
import { handle } from "@/lib/http";
import { loadProfile } from "@/lib/load-profile";

const Body = z.object({
  questions: z
    .array(
      z.object({
        key: z.string().max(200),
        label: z.string().min(1).max(4000),
        inputType: z.string().max(40).optional(),
        options: z.array(z.string().max(200)).max(60).optional(),
        nameHint: z.string().max(200).optional(),
        required: z.boolean().optional(),
        maxLength: z.number().int().positive().nullable().optional(),
      }),
    )
    .min(1)
    .max(60),
  job: z
    .object({
      title: z.string().max(300).nullish(),
      company: z.string().max(300).nullish(),
      summary: z.string().max(3000).nullish(),
      requiredSkills: z.array(z.string().max(100)).max(40).optional(),
      responsibilities: z.array(z.string().max(400)).max(20).optional(),
    })
    .optional(),
});

export async function POST(req: Request) {
  return handle(req, Body, async ({ supabase, userId }, body) => {
    const profile = await loadProfile(supabase, userId);
    const answers = await generateAnswers({ profile, job: body.job, questions: body.questions, llm: getProvider() });
    return NextResponse.json({ answers });
  });
}
