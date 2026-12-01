// ------------------------------------------------------ page extraction

export interface JobPosting {
  title: string | null;
  company: string | null;
  location: string | null;
  employmentType: string | null;
  description: string;
  url: string;
  /** which strategy found the data; useful for debugging unsupported sites */
  source: "json-ld" | "heuristic";
}

const BLOCK = new Set(["P", "DIV", "LI", "UL", "OL", "BR", "H1", "H2", "H3", "H4", "H5", "H6", "SECTION", "ARTICLE", "TR"]);

/** HTML (or plain text) → readable text with line breaks, without relying on layout (innerText). */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return elementText(doc.body);
}

export function elementText(el: Element): string {
  const out: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      out.push(node.textContent ?? "");
    } else if (node.nodeType === 1) {
      const e = node as Element;
      if (["SCRIPT", "STYLE", "NOSCRIPT", "SVG", "TEMPLATE"].includes(e.tagName.toUpperCase())) return;
      const block = BLOCK.has(e.tagName.toUpperCase());
      if (block) out.push("\n");
      if (e.tagName.toUpperCase() === "LI") out.push("- ");
      node.childNodes.forEach(walk);
      if (block) out.push("\n");
    }
  };
  walk(el);
  return out.join("").replace(/[ \t ]+/g, " ").replace(/\n\s*\n\s*/g, "\n").trim();
}

function jsonLdPostings(doc: Document): Array<Record<string, any>> {
  const found: Array<Record<string, any>> = [];
  const visit = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(visit);
    if (v && typeof v === "object") {
      const o = v as Record<string, any>;
      const t = o["@type"];
      if (t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"))) found.push(o);
      if (o["@graph"]) visit(o["@graph"]);
    }
  };
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try { visit(JSON.parse(s.textContent ?? "")); } catch { /* ignore malformed JSON-LD */ }
  });
  return found;
}

/** Deterministic extraction. The LLM is not involved in finding the posting. */
export function extractJobPosting(doc: Document, url = doc.location?.href ?? ""): JobPosting | null {
  const ld = jsonLdPostings(doc)[0];
  if (ld) {
    const desc = typeof ld.description === "string" ? htmlToText(ld.description) : "";
    const org = ld.hiringOrganization;
    const loc = ld.jobLocation?.address ?? ld.jobLocation?.[0]?.address;
    return {
      title: ld.title ?? null,
      company: (typeof org === "string" ? org : org?.name) ?? null,
      location: loc ? [loc.addressLocality, loc.addressRegion, loc.addressCountry?.name ?? loc.addressCountry].filter(Boolean).join(", ") || null : null,
      employmentType: Array.isArray(ld.employmentType) ? ld.employmentType.join(", ") : (ld.employmentType ?? null),
      description: desc,
      url,
      source: "json-ld",
    };
  }

  const meta = (n: string) =>
    doc.querySelector(`meta[property="${n}"], meta[name="${n}"]`)?.getAttribute("content")?.trim() || null;
  const container =
    doc.querySelector('[class*="job-description" i], [id*="job-description" i], [class*="jobDescription" i], [data-automation-id="jobPostingDescription"], article, main') ??
    null;
  const description = container ? elementText(container) : "";
  if (description.length < 200) return null; // not confidently a job page

  const h1 = doc.querySelector("h1")?.textContent?.trim() || null;
  return {
    title: h1 ?? meta("og:title") ?? (doc.title || null),
    company: meta("og:site_name"),
    location: null,
    employmentType: null,
    description,
    url,
    source: "heuristic",
  };
}
