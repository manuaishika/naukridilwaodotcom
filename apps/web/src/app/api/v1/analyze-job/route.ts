import { analyzeJob, matchRequirements } from "@jobagent/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getProvider } from "@/lib/ai";
import { handle } from "@/lib/http";
import { loadProfile } from "@/lib/load-profile";

const Body = z.object({
  url: z.string().max(2000),
  title: z.string().max(300).nullable(),
  company: z.string().max(300).nullable(),
  description: z.string().min(50).max(30_000),
});

export async function POST(req: Request) {
  return handle(req, Body, async ({ supabase, userId }, body) => {
    const job = await analyzeJob(getProvider(), body);
    const profile = await loadProfile(supabase, userId);
    const coverage = matchRequirements(profile, job);

    const { data, error } = await supabase
      .from("jobs")
      .insert({ user_id: userId, url: body.url, title: job.title, company: job.company, description: body.description, analysis: job })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    return NextResponse.json({ jobId: data.id, job, coverage });
  });
}
