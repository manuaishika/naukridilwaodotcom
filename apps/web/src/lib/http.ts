import { NextResponse } from "next/server";
import type { z } from "zod";
import { authenticate, type AuthedContext } from "./api-auth";

export const fail = (status: number, message: string) => NextResponse.json({ error: message }, { status });

/** Wrap a route: authenticate, validate JSON body, and keep error details out of responses. */
export async function handle<S extends z.ZodType | null>(
  req: Request,
  schema: S,
  fn: (ctx: AuthedContext, body: S extends z.ZodType ? z.infer<S> : undefined) => Promise<Response>,
): Promise<Response> {
  const ctx = await authenticate(req);
  if (!ctx) return fail(401, "Not signed in");
  let body: unknown = undefined;
  if (schema) {
    const raw = await req.text();
    if (raw.length > 200_000) return fail(413, "Request too large");
    try {
      const parsed = (schema as z.ZodType).safeParse(JSON.parse(raw || "null"));
      if (!parsed.success) return fail(400, `Invalid request: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`);
      body = parsed.data;
    } catch {
      return fail(400, "Invalid JSON");
    }
  }
  try {
    return await fn(ctx, body as never);
  } catch (e) {
    if (e instanceof Error && e.name === "AiNotConfiguredError") return fail(503, e.message);
    // Never log request bodies: they contain career data.
    console.error("api error:", e instanceof Error ? e.name + ": " + e.message : "unknown");
    return fail(500, "Something went wrong");
  }
}
