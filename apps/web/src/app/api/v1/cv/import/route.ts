import { extractProfileFromCvText } from "@jobagent/core";
import { NextResponse } from "next/server";
import { authenticate } from "@/lib/api-auth";
import { getProvider } from "@/lib/ai";
import { fail } from "@/lib/http";

export const maxDuration = 120;

const MAX_BYTES = 5 * 1024 * 1024;
const PDF = [0x25, 0x50, 0x44, 0x46]; // %PDF
const ZIP = [0x50, 0x4b, 0x03, 0x04]; // docx is a zip

const startsWith = (b: Uint8Array, magic: number[]) => magic.every((m, i) => b[i] === m);

async function toText(bytes: Uint8Array): Promise<{ text: string; mime: string } | null> {
  if (startsWith(bytes, PDF)) {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractText(pdf, { mergePages: true });
    return { text, mime: "application/pdf" };
  }
  if (startsWith(bytes, ZIP)) {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return { text: value, mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
  }
  return null;
}

export async function POST(req: Request) {
  const ctx = await authenticate(req);
  if (!ctx) return fail(401, "Not signed in");
  const { supabase, userId } = ctx;

  try {
    const form = await req.formData();
    const file = form.get("file");
    const kind = String(form.get("kind") ?? "cv");
    if (!(file instanceof File)) return fail(400, "No file uploaded");
    if (file.size > MAX_BYTES) return fail(413, "File is larger than 5 MB");
    if (!["cv", "certificate", "transcript", "portfolio", "linkedin_export", "other"].includes(kind)) return fail(400, "Unknown document kind");

    const bytes = new Uint8Array(await file.arrayBuffer());
    let parsed: Awaited<ReturnType<typeof toText>>;
    try {
      parsed = await toText(bytes);
    } catch {
      return fail(422, "We couldn't read this file. Is it a valid, unprotected PDF or DOCX?");
    }
    if (!parsed) return fail(415, "Only PDF and DOCX files are supported");
    const text = parsed.text.trim();
    if (text.length < 200) {
      return fail(422, "We could not read any text in this file. Scanned/image-only PDFs are not supported yet (no OCR).");
    }

    const safeName = file.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 100) || "document";
    const path = `${userId}/${crypto.randomUUID()}-${safeName}`;
    const up = await supabase.storage.from("documents").upload(path, bytes, { contentType: parsed.mime });
    if (up.error) throw new Error(up.error.message);

    const { data: doc, error: docErr } = await supabase
      .from("documents")
      .insert({ user_id: userId, kind, filename: safeName, mime_type: parsed.mime, storage_path: path, extracted_text: text })
      .select("id")
      .single();
    if (docErr) throw new Error(docErr.message);

    // Only CVs are turned into profile records; certificates etc. are stored as supporting documents.
    if (kind !== "cv") return NextResponse.json({ documentId: doc.id, extracted: null });

    const ex = await extractProfileFromCvText(getProvider(), text, doc.id);
    const withOwner = <T extends object>(rows: T[]) => rows.map((r) => ({ ...r, user_id: userId, source_document_id: doc.id }));
    const snake = (o: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(o).filter(([k]) => k !== "sourceDocumentId").map(([k, v]) => [k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase()), v]));

    const inserts = [
      ["experiences", ex.experiences], ["education", ex.education], ["skills", ex.skills],
      ["projects", ex.projects], ["achievements", ex.achievements],
    ] as const;
    for (const [table, rows] of inserts) {
      if (!rows.length) continue;
      const { error } = await supabase.from(table).insert(withOwner(rows.map((r) => snake(r as never))));
      if (error) throw new Error(`${table}: ${error.message}`);
    }

    // Contact details: fill only what is currently empty. Never overwrite what the user entered.
    const { data: existing } = await supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle();
    const c = ex.contact;
    const merged = {
      user_id: userId,
      full_name: existing?.full_name ?? c.fullName,
      email: existing?.email ?? c.email,
      phone: existing?.phone ?? c.phone,
      location: existing?.location ?? c.location,
      headline: existing?.headline ?? c.headline,
      summary: existing?.summary ?? c.summary,
      links: { ...c.links, ...(existing?.links ?? {}) },
    };
    const { error: pErr } = await supabase.from("profiles").upsert(merged);
    if (pErr) throw new Error(pErr.message);

    return NextResponse.json({
      documentId: doc.id,
      extracted: {
        experiences: ex.experiences.length, education: ex.education.length, skills: ex.skills.length,
        projects: ex.projects.length, achievements: ex.achievements.length,
      },
      discardedAsUnsupported: ex.dropped.length,
    });
  } catch (e) {
    if (e instanceof Error && e.name === "AiNotConfiguredError") return fail(503, e.message);
    console.error("cv import error:", e instanceof Error ? e.name + ": " + e.message : "unknown");
    return fail(500, "Could not import this file");
  }
}
