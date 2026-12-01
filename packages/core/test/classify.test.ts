import { describe, expect, it } from "vitest";
import { classifyQuestion } from "../src/classify.js";

const cases: Array<[string, string, string]> = [
  ["First Name *", "first_name", "direct"],
  ["Last name", "last_name", "direct"],
  ["Email address", "email", "direct"],
  ["Phone number", "phone", "direct"],
  ["LinkedIn Profile", "linkedin", "direct"],
  ["Current company", "current_company", "direct"],
  ["How many years of experience do you have with Python?", "years_experience", "direct"],
  ["Are you legally authorized to work in the United States?", "work_authorization", "sensitive"],
  ["Will you now or in the future require sponsorship for employment visa status?", "sponsorship", "sensitive"],
  ["What are your salary expectations?", "salary", "sensitive"],
  ["Gender", "eeo_gender", "sensitive"],
  ["Veteran status", "eeo_veteran", "sensitive"],
  ["I agree to the privacy policy", "consent", "sensitive"],
  ["Have you ever been convicted of a felony?", "criminal_record", "sensitive"],
  ["Describe a time you demonstrated leadership.", "behavioral_leadership", "open_ended"],
  ["Tell us about a time you resolved a conflict with a coworker", "behavioral_conflict", "open_ended"],
  ["Why do you want to work at Stripe?", "motivation_company", "open_ended"],
  ["Why are you interested in this role?", "motivation_role", "open_ended"],
  ["What is your greatest weakness?", "weaknesses", "open_ended"],
  ["Cover letter", "cover_letter", "open_ended"],
  ["Tell us about yourself", "about_you", "open_ended"],
  ["Describe your experience with distributed systems", "skills_experience", "open_ended"],
  ["How did you hear about this job?", "referral_source", "skip"],
];

describe("classifyQuestion", () => {
  it.each(cases)("%s -> %s", (q, type, strategy) => {
    const c = classifyQuestion(q);
    expect(c.type).toBe(type);
    expect(c.strategy).toBe(strategy);
  });

  it("treats file inputs as skipped", () => {
    expect(classifyQuestion("Resume/CV", { inputType: "file" }).strategy).toBe("skip");
  });

  it("falls back to low-certainty open-ended for unknown long textareas", () => {
    const c = classifyQuestion("Anything you would like the hiring team to know", { inputType: "textarea" });
    expect(c.strategy).toBe("open_ended");
  });

  it("uses autocomplete hints when the label is uninformative", () => {
    expect(classifyQuestion("Field 1", { nameHint: "given-name" }).type).toBe("first_name");
  });

  it("does not auto-answer unknown short fields", () => {
    expect(classifyQuestion("Zzz").strategy).toBe("skip");
  });
});
