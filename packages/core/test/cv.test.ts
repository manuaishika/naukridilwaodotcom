import { describe, expect, it } from "vitest";
import { extractProfileFromCvText } from "../src/cv.js";
import { FakeLlm } from "../src/testing.js";

const CV = `Jane Roe
jane@roe.dev | +1 415 555 0100 | San Francisco, CA
github.com/janeroe
Experience
Senior Developer, Initech (2020-01 - present)
- Built a billing service in Go handling 10k requests per second
Developer, Hooli (2017-06 - 2019-12)
- Maintained the internal search API
Education
Stanford University, BSc Computer Science, 2013-2017
Skills: Go, PostgreSQL, Docker`;

const modelOutput = {
  fullName: "Jane Roe", email: "jane@roe.dev", phone: "+1 415 555 0100", location: "San Francisco, CA", headline: null, summary: null,
  links: [{ label: "GitHub", url: "https://github.com/janeroe" }],
  experiences: [
    { company: "Initech", title: "Senior Developer", location: null, startDate: "2020-01", endDate: null, isCurrent: true,
      bullets: ["Built a billing service in Go handling 10k requests per second", "Won the company hackathon with a quantum compiler"] },
    { company: "Hooli", title: "Developer", location: null, startDate: "2017-06", endDate: "2019-12", isCurrent: false, bullets: ["Maintained the internal search API"] },
    { company: "Pied Piper", title: "CEO", location: null, startDate: "2015", endDate: "2016", isCurrent: false, bullets: [] },
  ],
  education: [{ institution: "Stanford University", degree: "BSc", fieldOfStudy: "Computer Science", startDate: "2013", endDate: "2017", grade: null }],
  skills: ["Go", "PostgreSQL", "Docker", "Kubernetes"],
  projects: [], achievements: [],
};

describe("extractProfileFromCvText", () => {
  it("marks everything ai_suggested and drops content not found in the CV", async () => {
    const r = await extractProfileFromCvText(new FakeLlm([modelOutput]), CV, "doc1");
    expect(r.experiences.map((e) => e.company)).toEqual(["Initech", "Hooli"]); // Pied Piper dropped
    expect(r.experiences[0]!.bullets).toEqual(["Built a billing service in Go handling 10k requests per second"]);
    expect(r.skills.map((s) => s.name)).toEqual(["Go", "PostgreSQL", "Docker"]); // Kubernetes dropped
    expect(r.dropped.join("\n")).toMatch(/Pied Piper/);
    expect(r.dropped.join("\n")).toMatch(/Kubernetes/);
    const all = [...r.experiences, ...r.education, ...r.skills];
    expect(all.every((x) => x.provenance === "ai_suggested" && x.sourceDocumentId === "doc1")).toBe(true);
    expect(r.contact).toMatchObject({ fullName: "Jane Roe", email: "jane@roe.dev", links: { github: "https://github.com/janeroe" } });
  });
});
