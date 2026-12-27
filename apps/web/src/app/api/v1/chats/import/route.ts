import { extractProfileFromCvText } from "@jobagent/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getProvider } from "@/lib/ai";
import { handle } from "@/lib/http";
import { insertExtracted } from "@/lib/insert-extracted";

export const maxDuration = 120;

/** One chat per request. The browser sends only chats the user ticked, and only their own messages. */
const Body = z.object({ title: z.string().max(300), text: z.string().min(40).max(40_000) });

export async function POST(req: Request) {
  return handle(req, Body, async ({ supabase, userId }, body) => {
    const ex = await extractProfileFromCvText(getProvider(), body.text, undefined, "chat");
    const saved = await insertExtracted(supabase, userId, ex, null);
    return NextResponse.json({ saved, discarded: ex.dropped.length });
  });
}
