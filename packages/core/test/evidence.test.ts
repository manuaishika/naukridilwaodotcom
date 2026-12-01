import { describe, expect, it } from "vitest";
import { buildEvidence, totalYearsExperience } from "../src/evidence.js";
import { profile } from "./fixtures.js";

describe("buildEvidence", () => {
  it("never includes ai_suggested records", () => {
    const ev = buildEvidence(profile);
    const text = ev.map((e) => e.text).join("\n");
    expect(text).not.toContain("Phantom Corp");
    expect(text).not.toContain("$50M");
    expect(ev.find((e) => e.id === "skill:s3")).toBeUndefined();
    expect(ev.every((e) => e.provenance !== ("ai_suggested" as string))).toBe(true);
  });

  it("includes verified and user-provided records with their provenance", () => {
    const ev = buildEvidence(profile);
    expect(ev.find((e) => e.id === "exp:e1")?.provenance).toBe("verified");
    expect(ev.find((e) => e.id === "exp:e2")?.provenance).toBe("user_provided");
  });
});

describe("totalYearsExperience", () => {
  it("unions dated ranges and ignores AI-suggested ones", () => {
    const y = totalYearsExperience(profile, new Date("2026-03-01"));
    // 2018-06..2021-02 (2.67y) + 2021-03..2026-03 (5y) ~ 7.7y; Phantom Corp ignored
    expect(y).toBeGreaterThan(7.5);
    expect(y).toBeLessThan(7.9);
  });

  it("returns null without dates", () => {
    expect(totalYearsExperience({ ...profile, experiences: [] })).toBeNull();
  });
});
