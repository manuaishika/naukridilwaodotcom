import { NextResponse } from "next/server";
import { z } from "zod";
import { handle } from "@/lib/http";

const Status = z.enum(["draft", "applied", "interview", "rejected", "offer"]);

const Body = z.object({
  job: z.object({
    jobId: z.string().uuid().nullish(),
    url: z.string().max(2000),
    title: z.string().min(1).max(300),
    company: z.string().min(1).max(300),
  }),
  status: Status.default("draft"),
  answers: z
    .array(
      z.object({
        question: z.string().max(4000),
        type: z.string().max(60),
        answer: z.string().max(10_000).nullable(),
        status: z.enum(["draft", "edited", "approved", "filled", "needs_input"]),
        confidence: z.enum(["high", "medium", "low", "none"]),
        evidence: z.array(z.object({ id: z.string(), label: z.string(), provenance: z.string() })).max(20),
        missingInfo: z.array(z.string().max(600)).max(20),
        ungroundedClaims: z.array(z.string().max(200)).max(50),
      }),
    )
    .max(100),
});

export async function GET(req: Request) {
  return handle(req, null, async ({ supabase }) => {
    const { data, error } = await supabase
      .from("applications")
      .select("id, company, job_title, url, status, applied_at, created_at, updated_at")
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return NextResponse.json({ applications: data });
  });
}

export async function POST(req: Request) {
  return handle(req, Body, async ({ supabase, userId }, body) => {
    const { data: app, error } = await supabase
      .from("applications")
      .insert({
        user_id: userId,
        job_id: body.job.jobId ?? null,
        company: body.job.company,
        job_title: body.job.title,
        url: body.job.url,
        status: body.status,
        applied_at: body.status === "applied" ? new Date().toISOString().slice(0, 10) : null,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    if (body.answers.length) {
      const { error: e2 } = await supabase.from("application_answers").insert(
        body.answers.map((a) => ({
          user_id: userId,
          application_id: app.id,
          question: a.question,
          question_type: a.type,
          answer: a.answer,
          status: a.status,
          confidence: a.confidence,
          evidence: a.evidence,
          missing_info: a.missingInfo,
          ungrounded_claims: a.ungroundedClaims,
        })),
      );
      if (e2) throw new Error(e2.message);
    }
    return NextResponse.json({ id: app.id }, { status: 201 });
  });
}
