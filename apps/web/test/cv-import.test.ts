import { describe, expect, it } from "vitest";

process.env.DEMO_MODE = "1";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.OPENAI_API_KEY;

const { POST } = await import("../src/app/api/v1/cv/import/route");

/** A minimal single-page PDF with real, extractable text. */
function pdf(text: string): Uint8Array {
  const lines = text.match(/.{1,70}/g)!;
  const content = `BT /F1 10 Tf 40 760 Td 12 TL ${lines.map((l) => `(${l.replace(/[()\\]/g, "")}) Tj T*`).join(" ")} ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}

const upload = (bytes: Uint8Array, name = "cv.pdf", kind = "cv") => {
  const fd = new FormData();
  fd.set("file", new File([bytes as BlobPart], name, { type: "application/pdf" }));
  fd.set("kind", kind);
  return POST(new Request("http://localhost/api/v1/cv/import", { method: "POST", body: fd }));
};

const CV_TEXT = "Priya Sharma, Senior Engineer at Acme Payments from 2021 to present. Led a team of five engineers migrating checkout to Kubernetes. Previously Software Engineer at Beta Labs, building Python data pipelines. BSc Computer Science, University of Delhi.";

describe("POST /api/v1/cv/import", () => {
  it("reads text out of a real PDF, then reports clearly that AI is off (rather than failing vaguely)", async () => {
    const res = await upload(pdf(CV_TEXT));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/switched off in demo mode/);
  });

  it("stores a certificate as a supporting document without needing AI", async () => {
    const res = await upload(pdf(CV_TEXT), "certificate.pdf", "certificate");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.extracted).toBeNull();
    expect(body.documentId).toBeTruthy();
  });

  it("rejects a corrupt PDF with a clear 422, not a 500", async () => {
    const res = await upload(new TextEncoder().encode("%PDF-1.4 this is not really a pdf " + "x".repeat(80)));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatch(/couldn't read/i);
  });

  it("rejects other file types and image-only/empty PDFs", async () => {
    expect((await upload(new TextEncoder().encode("hello world, plain text file"), "a.txt")).status).toBe(415);
    const empty = await upload(pdf("tiny"));
    expect(empty.status).toBe(422);
    expect((await empty.json()).error).toMatch(/OCR|any text/);
  });

  it("rejects oversized files and unknown kinds", async () => {
    expect((await upload(new Uint8Array(5 * 1024 * 1024 + 1))).status).toBe(413);
    expect((await upload(pdf(CV_TEXT), "cv.pdf", "passport")).status).toBe(400);
  });
});
