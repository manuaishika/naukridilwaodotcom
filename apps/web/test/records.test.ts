import { buildEvidence } from "@jobagent/core";
import { describe, expect, it } from "vitest";
import { pickEditable, rowsToProfile } from "../src/lib/records";

const rows = {
  profile: { full_name: "Priya Sharma", email: "p@example.com", phone: null, location: "London, UK", headline: null, summary: null, links: { github: "https://github.com/p" } },
  experiences: [
    { id: "1", provenance: "user_provided", company: "Acme", title: "Engineer", location: null, start_date: "2020-01", end_date: null, is_current: true, description: null, bullets: ["Built X"], source_document_id: null },
    { id: "2", provenance: "ai_suggested", company: "Ghost", title: "CEO", location: null, start_date: null, end_date: null, is_current: false, description: null, bullets: ["Invented Y"], source_document_id: "d1" },
  ],
  education: [], skills: [{ id: "s", provenance: "user_provided", name: "Go", category: null, years_experience: "4.5", source_document_id: null }],
  projects: [], achievements: [], saved_answers: [],
  preferences: { work_authorization: { "United Kingdom": "Yes", requires_sponsorship: false }, salary_expectation: "£80k", notice_period: null, willing_to_relocate: null, eeo: { gender: "Female" } },
};

describe("rowsToProfile", () => {
  it("maps columns and preserves provenance so core can exclude AI suggestions", () => {
    const p = rowsToProfile(rows);
    expect(p.contact).toMatchObject({ fullName: "Priya Sharma", links: { github: "https://github.com/p" } });
    expect(p.experiences.map((e) => e.provenance)).toEqual(["user_provided", "ai_suggested"]);
    expect(p.skills[0]!.yearsExperience).toBe(4.5);
    const ev = buildEvidence(p).map((e) => e.text).join("\n");
    expect(ev).toContain("Built X");
    expect(ev).not.toContain("Invented Y");
  });

  it("splits sponsorship out of the work authorisation map", () => {
    const { preferences } = rowsToProfile(rows);
    expect(preferences.workAuthorization).toEqual({ "United Kingdom": "Yes" });
    expect(preferences.requiresSponsorship).toBe(false);
    expect(preferences.eeo).toEqual({ gender: "Female" });
  });

  it("handles a brand-new user with no rows", () => {
    const p = rowsToProfile({ profile: null, experiences: [], education: [], skills: [], projects: [], achievements: [], saved_answers: [], preferences: null });
    expect(p.contact.links).toEqual({});
    expect(buildEvidence(p)).toEqual([]);
  });
});

describe("pickEditable", () => {
  it("keeps only allowlisted columns", () => {
    const out = pickEditable("experiences", { company: "A", provenance: "verified", user_id: "x", source_document_id: "y", bullets: ["a"] });
    expect(out).toEqual({ company: "A", bullets: ["a"] });
  });

  it("rejects wrong types and cannot set provenance", () => {
    expect(() => pickEditable("skills", { years_experience: "lots" })).toThrow();
    expect(pickEditable("skills", { provenance: "verified" })).toEqual({});
  });

  it("turns empty strings into null", () => {
    expect(pickEditable("education", { degree: "" })).toEqual({ degree: null });
  });
});
