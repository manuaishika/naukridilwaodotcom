import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateAnswers } from "../src/answer.js";
import { detectValidationErrors, fillAll, fillField, scanForm } from "../src/form/index.js";
import { matchOption } from "../src/form/fill.js";
import { FakeLlm } from "../src/testing.js";
import { profile } from "./fixtures.js";

const GREENHOUSE_LIKE = `
<form id="app" action="/submit">
  <div class="field"><label for="first_name">First Name <span>*</span></label><input id="first_name" name="first_name" type="text" required></div>
  <div class="field"><label for="last_name">Last Name *</label><input id="last_name" name="last_name" type="text" required></div>
  <div class="field"><label for="email">Email *</label><input id="email" name="email" type="email" required></div>
  <div class="field"><label for="phone">Phone</label><input id="phone" name="phone" type="tel"></div>
  <div class="field"><label for="linkedin">LinkedIn Profile</label><input id="linkedin" name="linkedin" type="text"></div>
  <div class="field"><label for="resume">Resume/CV</label><input id="resume" type="file"></div>
  <div class="field"><label for="country">Country</label>
    <select id="country"><option value="">Select...</option><option value="GB">United Kingdom</option><option value="US">United States</option></select></div>
  <div class="field"><label for="why">Describe a time you demonstrated leadership. *</label><textarea id="why" name="q_1" required maxlength="2000"></textarea></div>
  <fieldset><legend>Are you legally authorized to work in the United Kingdom?</legend>
    <label><input type="radio" name="auth" value="1"> Yes</label>
    <label><input type="radio" name="auth" value="0"> No</label></fieldset>
  <label><input type="checkbox" name="consent"> I agree to the privacy policy</label>
  <input type="hidden" name="csrf" value="x">
  <input type="password" name="pw">
  <input type="text" name="honeypot" aria-hidden="true" style="display:none">
  <input type="text" id="dis" disabled>
  <button type="submit" id="submit">Submit Application</button>
</form>`;

function mount(html: string) {
  document.body.innerHTML = html;
}

describe("scanForm", () => {
  beforeEach(() => mount(GREENHOUSE_LIKE));

  it("finds fields with labels, kinds, required flags and options", () => {
    const fields = scanForm(document);
    const by = Object.fromEntries(fields.map((f) => [f.label, f]));
    expect(by["First Name"]).toMatchObject({ kind: "text", required: true, supported: true });
    expect(by["Email"]).toMatchObject({ kind: "email", required: true });
    expect(by["Phone"]).toMatchObject({ kind: "tel", required: false });
    expect(by["Country"]).toMatchObject({ kind: "select", options: ["United Kingdom", "United States"] });
    expect(by["Describe a time you demonstrated leadership."]).toMatchObject({ kind: "textarea", required: true, maxLength: 2000 });
    expect(by["Are you legally authorized to work in the United Kingdom?"]).toMatchObject({ kind: "radio", options: ["Yes", "No"] });
    expect(by["I agree to the privacy policy"]).toMatchObject({ kind: "checkbox" });
  });

  it("marks file uploads as unsupported and skips hidden, password, disabled and honeypot fields", () => {
    const fields = scanForm(document);
    expect(fields.find((f) => f.kind === "file")).toMatchObject({ supported: false });
    const labels = fields.map((f) => f.label);
    expect(labels.join("|")).not.toMatch(/csrf|pw|honeypot|dis/i);
    expect(fields.some((f) => f.element.getAttribute("type") === "password")).toBe(false);
  });

  it("produces unique, stable keys", () => {
    mount(`<label>Name<input></label><label>Name<input></label>`);
    expect(scanForm(document).map((f) => f.key)).toEqual(["name:text", "name:text#2"]);
  });

  it("resolves labels from aria-labelledby, wrapping labels, aria-label, preceding text and placeholder", () => {
    mount(`
      <span id="l1">Years of experience</span><input aria-labelledby="l1">
      <label>City <input></label>
      <input aria-label="Postcode">
      <div><span>Expected start</span><input></div>
      <input placeholder="Your website">`);
    expect(scanForm(document).map((f) => f.label)).toEqual(["Years of experience", "City", "Postcode", "Expected start", "Your website"]);
  });

  it("never borrows a label that belongs to an earlier field", () => {
    mount(`<span>Years of experience</span><input name="a"><input name="b"><div><input name="c" placeholder="Your website"></div>`);
    const labels = scanForm(document).map((f) => f.label);
    expect(labels).toEqual(["Years of experience", "b", "Your website"]);
  });

  it("marks custom comboboxes and multi-checkbox groups as unsupported rather than guessing", () => {
    mount(`<label for="c">Skills</label><input id="c" role="combobox" aria-autocomplete="list">
      <fieldset><legend>Tools you use</legend><label><input type="checkbox" name="t" value="a"> A</label><label><input type="checkbox" name="t" value="b"> B</label></fieldset>`);
    const f = scanForm(document);
    expect(f.map((x) => [x.kind, x.supported])).toEqual([["combobox", false], ["checkbox", false]]);
  });

  it("reaches fields inside open shadow roots", () => {
    mount("");
    const host = document.createElement("div");
    document.body.append(host);
    const sr = host.attachShadow({ mode: "open" });
    sr.innerHTML = `<label for="x">Shadow email</label><input id="x" type="email">`;
    expect(scanForm(document).map((f) => f.label)).toEqual(["Shadow email"]);
  });
});

describe("fillField", () => {
  beforeEach(() => mount(GREENHOUSE_LIKE));

  it("fires input/change so framework-controlled inputs see the value", () => {
    const input = document.getElementById("first_name") as HTMLInputElement;
    const seen: string[] = [];
    input.addEventListener("input", () => seen.push("input:" + input.value));
    input.addEventListener("change", () => seen.push("change:" + input.value));
    const f = scanForm(document).find((x) => x.label === "First Name")!;
    expect(fillField(f, "Priya")).toMatchObject({ status: "filled" });
    expect(seen).toEqual(["input:Priya", "change:Priya"]);
  });

  it("works with a controlled input that restores its value unless state is updated via events", () => {
    const input = document.getElementById("email") as HTMLInputElement;
    let state = "";
    input.addEventListener("input", () => { state = input.value; });
    input.addEventListener("blur", () => { input.value = state; }); // re-render from state
    const f = scanForm(document).find((x) => x.label === "Email")!;
    expect(fillField(f, "priya@example.com").status).toBe("filled");
    expect(input.value).toBe("priya@example.com");
  });

  it("selects an option by text, alias, and yes/no; skips when no option matches", () => {
    const f = scanForm(document).find((x) => x.label === "Country")!;
    expect(fillField(f, "UK")).toMatchObject({ status: "filled", value: "United Kingdom" });
    expect((document.getElementById("country") as HTMLSelectElement).value).toBe("GB");
    expect(fillField(f, "Narnia", { overwrite: true })).toMatchObject({ status: "skipped" });
  });

  it("checks the matching radio", () => {
    const f = scanForm(document).find((x) => x.kind === "radio")!;
    expect(fillField(f, "Yes")).toMatchObject({ status: "filled", value: "Yes" });
    expect((document.querySelector('input[value="1"]') as HTMLInputElement).checked).toBe(true);
  });

  it("does not overwrite what the user typed unless asked", () => {
    (document.getElementById("phone") as HTMLInputElement).value = "123";
    const f = scanForm(document).find((x) => x.label === "Phone")!;
    expect(fillField(f, "+44 7700 900123")).toMatchObject({ status: "skipped" });
    expect((document.getElementById("phone") as HTMLInputElement).value).toBe("123");
    expect(fillField(f, "+44 7700 900123", { overwrite: true }).status).toBe("filled");
  });

  it("refuses to truncate: an over-long answer fails instead of being cut", () => {
    const f = scanForm(document).find((x) => x.kind === "textarea")!;
    expect(fillField(f, "x".repeat(2500))).toMatchObject({ status: "failed" });
    expect((document.getElementById("why") as HTMLTextAreaElement).value).toBe("");
  });

  it("never fills unsupported fields", () => {
    const f = scanForm(document).find((x) => x.kind === "file")!;
    expect(fillField(f, "cv.pdf").status).toBe("skipped");
  });
});

describe("matchOption", () => {
  it.each([
    [["Male", "Female", "Non-binary"], "female", 1],
    [["Yes, I am authorized", "No"], "Yes", 0],
    [["Yes", "No"], "no", 1],
    [["Yes", "No"], "maybe", -1],
    [["Female (she/her)", "Male (he/him)"], "Female", 0],
    [["Bachelor's", "Master's"], "PhD", -1],
  ])("%j + %s -> %i", (opts, v, idx) => {
    expect(matchOption(opts as string[], v as string)).toBe(idx);
  });
});

describe("detectValidationErrors", () => {
  it("reports aria-invalid fields with the page's own message", () => {
    mount(`<label for="e">Email</label><input id="e" aria-invalid="true" aria-describedby="e-err"><div id="e-err">Please enter a valid email address</div>`);
    expect(detectValidationErrors(document)).toEqual([{ label: "Email", message: "Please enter a valid email address" }]);
  });

  it("reports nothing for a clean form", () => {
    mount(GREENHOUSE_LIKE);
    expect(detectValidationErrors(document)).toEqual([]);
  });
});

describe("safety: no submission", () => {
  it("fillAll never submits the form or clicks buttons", async () => {
    mount(GREENHOUSE_LIKE);
    const onSubmit = vi.fn((e: Event) => e.preventDefault());
    const onBtn = vi.fn();
    document.getElementById("app")!.addEventListener("submit", onSubmit);
    document.getElementById("submit")!.addEventListener("click", onBtn);

    const fields = scanForm(document);
    const answers = Object.fromEntries(fields.map((f) => [f.key, f.kind === "checkbox" ? "yes" : "Yes"]));
    fillAll(fields, answers, { overwrite: true });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onBtn).not.toHaveBeenCalled();
  });
});

describe("end to end: scan -> answers -> fill", () => {
  it("fills what is safe, asks about the rest, and leaves sensitive/consent fields alone", async () => {
    mount(GREENHOUSE_LIKE);
    const fields = scanForm(document);
    const llm = new FakeLlm([
      { answer: "At Acme Payments I led a team of 5 engineers migrating checkout to Kubernetes.", evidence_ids: ["exp:e1"], missing_info: [] },
    ]);
    const answers = await generateAnswers({
      profile, llm,
      job: { title: "Staff Engineer", company: "Stripe" },
      questions: fields.map((f) => ({ key: f.key, label: f.label, inputType: f.kind, nameHint: f.nameHint, options: f.options, maxLength: f.maxLength })),
    });
    const map = Object.fromEntries(answers.map((a) => [a.key, a.answer]));
    const outcomes = fillAll(fields, map);
    const status = Object.fromEntries(outcomes.map((o) => [o.key, o.status]));

    expect((document.getElementById("first_name") as HTMLInputElement).value).toBe("Priya");
    expect((document.getElementById("last_name") as HTMLInputElement).value).toBe("Sharma");
    expect((document.getElementById("email") as HTMLInputElement).value).toBe("priya@example.com");
    expect((document.getElementById("country") as HTMLSelectElement).value).toBe("GB");
    expect((document.getElementById("why") as HTMLTextAreaElement).value).toContain("led a team of 5");

    // sensitive + consent + file stay untouched
    expect(Array.from(document.querySelectorAll<HTMLInputElement>('input[name="auth"]')).some((r) => r.checked)).toBe(false);
    expect((document.querySelector('input[name="consent"]') as HTMLInputElement).checked).toBe(false);
    expect(Object.values(status).filter((s) => s === "failed")).toEqual([]);
  });
});
