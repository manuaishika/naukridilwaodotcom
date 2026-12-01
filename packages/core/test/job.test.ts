import { describe, expect, it } from "vitest";
import { extractJobPosting } from "../src/job-page";
import { analyzeJob, matchRequirements } from "../src/job";
import { FakeLlm } from "../src/testing";
import { profile } from "./fixtures";

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

const ldHtml = `<html><head><title>x</title>
<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org",
  "@type": "JobPosting",
  title: "Staff Engineer",
  hiringOrganization: { "@type": "Organization", name: "Stripe" },
  jobLocation: { address: { addressLocality: "London", addressCountry: "UK" } },
  employmentType: "FULL_TIME",
  description: "<p>Build payments infrastructure.</p><ul><li>5+ years of Python</li><li>Kubernetes experience</li></ul>",
})}</script></head><body></body></html>`;

describe("extractJobPosting", () => {
  it("reads schema.org JobPosting JSON-LD", () => {
    const p = extractJobPosting(parse(ldHtml), "https://jobs.example/1")!;
    expect(p.source).toBe("json-ld");
    expect(p.title).toBe("Staff Engineer");
    expect(p.company).toBe("Stripe");
    expect(p.location).toBe("London, UK");
    expect(p.description).toContain("5+ years of Python");
    expect(p.description).toContain("- Kubernetes experience");
  });

  it("falls back to heuristics on pages without JSON-LD", () => {
    const body = "We are hiring. ".repeat(30);
    const html = `<html><head><meta property="og:site_name" content="Globex"></head><body><h1>Data Analyst</h1><div class="job-description"><p>${body}</p></div></body></html>`;
    const p = extractJobPosting(parse(html), "https://x")!;
    expect(p.source).toBe("heuristic");
    expect(p.title).toBe("Data Analyst");
    expect(p.company).toBe("Globex");
  });

  it("returns null on pages that are not job postings", () => {
    expect(extractJobPosting(parse("<html><body><h1>Home</h1><p>short</p></body></html>"), "https://x")).toBeNull();
  });
});

describe("analyzeJob", () => {
  it("drops listed skills that are not in the posting", async () => {
    const llm = new FakeLlm([{
      title: "Staff Engineer", company: "Stripe", summary: "Build payments infrastructure.", seniority: "staff",
      minYearsExperience: 5, responsibilities: [],
      requiredQualifications: [], preferredQualifications: [],
      requiredSkills: ["Python", "Kubernetes", "Haskell"], preferredSkills: [],
    }]);
    const j = await analyzeJob(llm, { title: "Staff Engineer", company: "Stripe", description: "Build payments. Requires 5+ years of Python and Kubernetes experience." });
    expect(j.requiredSkills).toEqual(["Python", "Kubernetes"]);
  });
});

describe("matchRequirements", () => {
  it("marks met / gap against non-AI evidence only", () => {
    const m = matchRequirements(profile, {
      title: "x", company: "y", summary: "", seniority: null, minYearsExperience: null, responsibilities: [],
      requiredQualifications: [], preferredQualifications: [], preferredSkills: [],
      requiredSkills: ["Kubernetes", "Rust", "Haskell"],
    });
    const by = Object.fromEntries(m.map((x) => [x.requirement, x.status]));
    expect(by.Kubernetes).not.toBe("gap");
    expect(by.Rust).toBe("gap"); // present only as an ai_suggested skill
    expect(by.Haskell).toBe("gap");
  });
});
