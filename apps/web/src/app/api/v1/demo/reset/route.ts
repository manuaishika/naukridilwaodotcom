import { NextResponse } from "next/server";
import { resetDemoDb } from "@/lib/demo/client";
import { isDemo } from "@/lib/demo";

/** Restore the sample data. Exists only in demo mode. */
export async function POST() {
  if (!isDemo()) return NextResponse.json({ error: "Not found" }, { status: 404 });
  resetDemoDb();
  return NextResponse.json({ ok: true });
}
