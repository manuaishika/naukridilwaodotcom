import { describe, expect, it } from "vitest";
import { generateAnswers, type FormQuestion } from "../src/answer.js";
import { FakeLlm } from "../src/testing.js";
import { profile } from "./fixtures.js";

const q = (label: string, extra: Partial<FormQuestion> = {}): FormQuestion => ({ key: label, label, ...extra });
const job = { title: "Staff Engineer", company: "Stripe", summary: "Lead payments infrastructure." };

describe("generateAnswers: direct and sensitive fields never call the model", () => {
  it("fills contact fields from the profile", async () => {
    const llm = new FakeLlm([]);
    const r = await generateAnswers({ profile, llm, questions: [q("First name"), q("Last name"), q("Email"), q("LinkedIn URL"), q("Current company")] });
    expect(r.map((x) => x.answer)).toEqual(["Priya", "Sharma", "priya@example.com", "https://linkedin.com/in/priyasharma", "Acme Payments"]);
    expect(r.every((x) => x.source === "profile" && x.confidence === "high")).toBe(true);
    expect(llm.calls).toHaveLength(0);
  });

  it("leaves sensitive questions unanswered unless the user saved a value", async () => {
    const llm = new FakeLlm([]);
    const r = await generateAnswers({
      profile, llm,
      questions: [q("Are you legally authorized to work in the United Kingdom?"), q("What are your salary expectations?"), q("Gender"), q("I agree to the privacy policy")],
    });
    expect(r.map((x) => x.status)).toEqual(["sensitive_unset", "sensitive_unset", "sensitive_unset", "sensitive_unset"]);
    expect(r.every((x) => x.answer === null && x.askUser.length === 1)).toBe(true);
    expect(llm.calls).toHaveLength(0);
  });

  it("uses saved sensitive answers when present", async () => {
    const p = { ...profile, preferences: { workAuthorization: { "United Kingdom": "Yes" }, eeo: { gender: "Female" }, salaryExpectation: "£90,000" } };
    const r = await generateAnswers({
      profile: p, llm: new FakeLlm([]),
      questions: [q("Are you legally authorized to work in the United Kingdom?"), q("Gender"), q("What are your salary expectations?")],
    });
    expect(r.map((x) => x.answer)).toEqual(["Yes", "Female", "£90,000"]);
    expect(r.every((x) => x.source === "preference")).toBe(true);
  });

  it("never ticks consent boxes even if everything else is set", async () => {
    const r = await generateAnswers({ profile, llm: new FakeLlm([]), questions: [q("I agree to the terms and conditions", { inputType: "checkbox" })] });
    expect(r[0]!.status).toBe("sensitive_unset");
  });

  it("computes total years from dated history, and skill years from the skill record", async () => {
    const r = await generateAnswers({
      profile, llm: new FakeLlm([]),
      questions: [q("How many years of experience do you have with Python?"), q("Total years of experience")],
    });
    expect(r[0]!.answer).toBe("7");
    expect(Number(r[1]!.answer)).toBeGreaterThanOrEqual(7);
  });

  it("asks rather than guesses years for a skill without recorded years", async () => {
    const r = await generateAnswers({ profile, llm: new FakeLlm([]), questions: [q("How many years of experience do you have with Kubernetes?")] });
    expect(r[0]!.status).toBe("needs_input");
    expect(r[0]!.answer).toBeNull();
  });
});

describe("generateAnswers: evidence-backed open-ended answers", () => {
  it("answers a leadership question from matching evidence and cites it", async () => {
    const llm = new FakeLlm([
      { answer: "At Acme Payments I led a team of 5 engineers migrating the checkout service to Kubernetes.", evidence_ids: ["exp:e1"], missing_info: [] },
    ]);
    const [r] = await generateAnswers({ profile, llm, job, questions: [q("Describe a time you demonstrated leadership.", { inputType: "textarea" })] });
    expect(r!.status).toBe("answered");
    expect(r!.source).toBe("generated");
    expect(r!.evidence.map((e) => e.id)).toEqual(["exp:e1"]);
    expect(r!.ungroundedClaims).toEqual([]);
    expect(["medium", "high"]).toContain(r!.confidence);
  });

  it("only sends retrieved, non-AI evidence to the model", async () => {
    const llm = new FakeLlm([
      { answer: "I led a team of 5 engineers at Acme Payments.", evidence_ids: ["exp:e1"], missing_info: [] },
    ]);
    await generateAnswers({ profile, llm, job, questions: [q("Describe a time you demonstrated leadership.", { inputType: "textarea" })] });
    const prompt = llm.calls[0]!.user;
    expect(prompt).toContain("exp:e1");
    expect(prompt).not.toContain("Phantom");
    expect(prompt).not.toContain("raised $50M");
    expect(prompt).not.toContain("priya@example.com"); // contact details are not sent for open-ended answers
    expect(prompt).not.toContain("Beta Labs"); // unrelated evidence is not sent
  });

  it("flags fabricated claims in the model output and lowers confidence", async () => {
    const llm = new FakeLlm([
      { answer: "At Acme Payments I led 30 engineers and saved Google $2M.", evidence_ids: ["exp:e1"], missing_info: [] },
    ]);
    const [r] = await generateAnswers({ profile, llm, job, questions: [q("Describe a time you demonstrated leadership.", { inputType: "textarea" })] });
    expect(r!.status).toBe("answered");
    expect(r!.ungroundedClaims).toEqual(expect.arrayContaining(["30", "Google", "2m"]));
    expect(r!.confidence).toBe("low");
    expect(r!.askUser[0]).toMatch(/not in your profile/);
  });

  it("drops citations to evidence that was never supplied; no valid citation => needs_input", async () => {
    const llm = new FakeLlm([{ answer: "I founded a company.", evidence_ids: ["exp:e3"], missing_info: [] }]);
    const [r] = await generateAnswers({ profile, llm, job, questions: [q("Describe a time you demonstrated leadership.", { inputType: "textarea" })] });
    expect(r!.status).toBe("needs_input");
    expect(r!.answer).toBeNull();
  });

  it("returns needs_input WITHOUT calling the model when evidence is missing", async () => {
    const llm = new FakeLlm([]);
    const [r] = await generateAnswers({ profile, llm, job, questions: [q("Tell us about a time you resolved a conflict with a coworker.", { inputType: "textarea" })] });
    expect(r!.status).toBe("needs_input");
    expect(r!.askUser[0]).toMatch(/disagreement or conflict/);
    expect(llm.calls).toHaveLength(0);
  });

  it("never invents weaknesses or extra information", async () => {
    const llm = new FakeLlm([]);
    const r = await generateAnswers({ profile, llm, questions: [q("What is your greatest weakness?", { inputType: "textarea" }), q("Anything else you'd like to add?", { inputType: "textarea" })] });
    expect(r.map((x) => x.status)).toEqual(["needs_input", "needs_input"]);
    expect(llm.calls).toHaveLength(0);
  });

  it("reuses a saved answer to the same question without calling the model", async () => {
    const llm = new FakeLlm([]);
    const [r] = await generateAnswers({ profile, llm, questions: [q("Why are you leaving your current role?", { inputType: "textarea" })] });
    expect(r!.status).toBe("answered");
    expect(r!.source).toBe("saved_answer");
    expect(r!.answer).toBe("I want to work on larger scale systems.");
    expect(llm.calls).toHaveLength(0);
  });

  it("asks for the personal reason when answering 'why this company'", async () => {
    const llm = new FakeLlm([
      { answer: "My payments background at Acme Payments fits Stripe's payments infrastructure work.", evidence_ids: ["exp:e1"], missing_info: [] },
    ]);
    const [r] = await generateAnswers({ profile, llm, job, questions: [q("Why do you want to work at Stripe?", { inputType: "textarea" })] });
    expect(r!.status).toBe("answered");
    expect(r!.missingInfo.join(" ")).toMatch(/personal reason/i);
    expect(r!.confidence).not.toBe("high");
  });

  it("warns when the answer exceeds the field's max length", async () => {
    const long = "I led a team of 5 engineers at Acme Payments. ".repeat(10);
    const llm = new FakeLlm([{ answer: long, evidence_ids: ["exp:e1"], missing_info: [] }]);
    const [r] = await generateAnswers({ profile, llm, job, questions: [q("Describe a time you demonstrated leadership.", { inputType: "textarea", maxLength: 200 })] });
    expect(r!.warnings.join(" ")).toMatch(/allows 200/);
  });

  it("retries once when the model returns invalid JSON, then succeeds", async () => {
    const llm = new FakeLlm([
      "not json at all",
      { answer: "I led a team of 5 engineers at Acme Payments.", evidence_ids: ["exp:e1"], missing_info: [] },
    ]);
    const [r] = await generateAnswers({ profile, llm, job, questions: [q("Describe a time you demonstrated leadership.", { inputType: "textarea" })] });
    expect(r!.status).toBe("answered");
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1]!.user).toMatch(/previous reply was not valid/);
  });
});
