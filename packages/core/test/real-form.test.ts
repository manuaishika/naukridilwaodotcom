import { beforeEach, describe, expect, it } from "vitest";
import { generateAnswers } from "../src/answer";
import { parseClaudeExport } from "../src/chats";
import { classifyQuestion } from "../src/classify";
import { fillAllAsync, matchOption, scanForm } from "../src/form/index";
import { greenhouseQuestions, parseGreenhouseUrl } from "../src/greenhouse";
import { countWords, parseWordLimit } from "../src/limits";
import { FakeLlm } from "../src/testing";
import { profile } from "./fixtures";

// Wording taken from a real research-internship application form.
describe("real research-application questions", () => {
  it.each([
    ["I hereby certify that all information is true. Ai2 may review my criminal history and credit record.", "consent"],
    ["We value diversity. By applying for this position, you confirm that you agree to help with these efforts.", "consent"],
    ["Meet our mentors! Who would you like to work with if you’re accepted into our program?", "mentor_choice"],
    ["It can be helpful if you let us know 1-3 keywords to describe your areas of interest.", "interest_keywords"],
    ["Please tell us about the research project that you’ve worked on in the past few years that you found most exciting and important.", "research_project"],
    ["Please tell us about one research question or problem that you’d be excited to work on with our team.", "research_proposal"],
    ["What recent advance in NLP do you personally find most exciting?", "field_opinion"],
    ["If your school is not listed above, please enter the school name here.", "school"],
  ])("%s -> %s", (q, type) => expect(classifyQuestion(q, { inputType: "textarea" }).type).toBe(type));

  it.each([
    ["Please use 100 words or less.", 100], ["Please limit your answer to 200 words.", 200],
    ["Please use no more than 100 words to answer.", 100], ["(250 words)", 250], ["In 150-200 words, explain", 200],
    ["Maximum of 300 words", 300], ["Tell us about yourself", null], ["Describe 100 users you helped", null],
  ])("word limit: %s -> %s", (q, n) => expect(parseWordLimit(q)).toBe(n));

  it("tells the model the limit and flags an answer that breaks it", async () => {
    const llm = new FakeLlm([{ answer: Array(120).fill("work").join(" "), evidence_ids: ["exp:e1"], missing_info: [] }]);
    const [r] = await generateAnswers({ profile, llm, questions: [{ key: "k", label: "Tell us about your most exciting research project. Please use 100 words or less.", inputType: "textarea" }] });
    expect(llm.calls[0]!.user).toMatch(/at most 92 words/);
    expect(r!.warnings.join()).toMatch(/120 words; the question allows 100/);
  });

  it("offers ideas as suggestions, never as confident answers, and never picks mentors or opinions", async () => {
    const llm = new FakeLlm([{ answer: "I would study payment failures.", evidence_ids: ["exp:e1"], missing_info: [] }]);
    const r = await generateAnswers({ profile, llm, questions: [
      { key: "a", label: "Describe one research question that you'd be excited to work on with us.", inputType: "textarea" },
      { key: "b", label: "What recent advance in NLP do you find most exciting?", inputType: "textarea" },
      { key: "c", label: "Who would you like to work with? Meet our mentors", inputType: "checkbox" },
    ] });
    expect(r[0]).toMatchObject({ status: "answered", confidence: "low" });
    expect(r[0]!.askUser[0]).toMatch(/suggested idea/);
    expect(r.slice(1).map((x) => x.status)).toEqual(["needs_input", "needs_input"]);
    expect(llm.calls).toHaveLength(1);
  });
});

/** A stand-in with React-Select's DOM contract: opens on mousedown, options in a listbox, value shown as text. */
function mountSelect(id: string, label: string, options: string[], remote = false) {
  const wrap = document.createElement("div");
  wrap.innerHTML = `<label id="${id}-label" for="${id}">${label}</label><div class="select-container"><div class="select__control"><div class="select__placeholder">Select...</div><input id="${id}" role="combobox" aria-autocomplete="list" aria-labelledby="${id}-label"></div></div>`;
  document.body.append(wrap);
  const input = wrap.querySelector("input")!, control = wrap.querySelector(".select__control")!, box = wrap.querySelector(".select-container")!;
  const render = (list: string[]) => {
    box.querySelector('[role="listbox"]')?.remove();
    const lb = document.createElement("div"); lb.id = `${id}-listbox`; lb.setAttribute("role", "listbox"); input.setAttribute("aria-controls", lb.id);
    for (const t of list) {
      const o = document.createElement("div"); o.setAttribute("role", "option"); o.textContent = t;
      o.addEventListener("click", () => { control.querySelector(".select__single-value")?.remove(); const v = document.createElement("div"); v.className = "select__single-value"; v.textContent = t; control.prepend(v); lb.remove(); });
      lb.append(o);
    }
    box.append(lb);
  };
  control.addEventListener("mousedown", () => render(remote ? [] : options));
  input.addEventListener("input", () => setTimeout(() => render(options.filter((o) => o.toLowerCase().includes(input.value.toLowerCase()))), remote ? 80 : 0));
  return () => control.querySelector(".select__single-value")?.textContent ?? null;
}

describe("custom widgets", () => {
  beforeEach(() => { document.body.innerHTML = ""; });

  it("chooses in local and remote dropdowns, and leaves unmatched ones alone", async () => {
    const auth = mountSelect("q1", "Do you need a visa?", ["Yes", "No"]);
    const city = mountSelect("q2", "Location (City)", ["Delhi, Louisiana, United States", "New Delhi, Delhi, India"], true);
    const school = mountSelect("q3", "School", ["Harvard University"]);
    const f = scanForm(document);
    const out = await fillAllAsync(f, { [f[0]!.key]: "No", [f[1]!.key]: "New Delhi, India", [f[2]!.key]: "Some Other College" });
    expect(out.map((o) => o.status)).toEqual(["filled", "filled", "skipped"]);
    expect([auth(), city(), school()]).toEqual(["No", "New Delhi, Delhi, India", null]);
  }, 15_000);

  it("ticks only the named boxes, and nothing at all if one name is unknown", async () => {
    document.body.innerHTML = `<fieldset><legend>Preferred topics</legend>${["Ana", "Bo", "Cy"].map((n) => `<input type="checkbox" name="t" id="${n}"><label for="${n}">${n}</label>`).join("")}</fieldset>`;
    const f = scanForm(document), on = () => [...document.querySelectorAll<HTMLInputElement>("input")].filter((x) => x.checked).map((x) => x.id);
    expect((await fillAllAsync(f, { [f[0]!.key]: "Ana; Zed" }))[0]!.status).toBe("skipped");
    expect(on()).toEqual([]);
    await fillAllAsync(f, { [f[0]!.key]: "Ana; Cy" });
    expect(on()).toEqual(["Ana", "Cy"]);
  });

  it("refuses to complete agreements and certifications even when handed an answer", async () => {
    const cert = mountSelect("c", "I hereby certify that all information in my application is true", ["I agree"]);
    document.body.insertAdjacentHTML("beforeend", `<label><input type="checkbox" id="tos"> I agree to the terms</label>`);
    const f = scanForm(document);
    const out = await fillAllAsync(f, Object.fromEntries(f.map((x) => [x.key, x.kind === "combobox" ? "I agree" : "yes"])));
    expect(out.every((o) => o.status === "skipped")).toBe(true);
    expect(cert()).toBeNull();
    expect((document.getElementById("tos") as HTMLInputElement).checked).toBe(false);
  });

  it("names an upload by its question, not its button", () => {
    document.body.innerHTML = `<div role="group" aria-labelledby="u"><div id="u">Resume/CV*</div><label for="r">Attach</label><input id="r" type="file"></div>`;
    expect(scanForm(document)[0]).toMatchObject({ label: "Resume/CV", kind: "file" });
  });

  it("accepts a phone number the page reformats, but not one it mangles", async () => {
    document.body.innerHTML = `<label for="p">Phone</label><input id="p" type="tel"><label for="m">Mobile</label><input id="m" type="tel">`;
    const p = document.getElementById("p") as HTMLInputElement, m = document.getElementById("m") as HTMLInputElement;
    p.addEventListener("input", () => { if (!p.value.includes(" ")) p.value = p.value.replace(/(\d{5})(\d{5})/, "$1 $2"); });
    m.addEventListener("input", () => { m.value = "123"; });
    const f = scanForm(document);
    const out = await fillAllAsync(f, { [f[0]!.key]: "9876543210", [f[1]!.key]: "9876543210" });
    expect(out.map((o) => o.status)).toEqual(["filled", "failed"]);
  });

  it("picks India, not British Indian Ocean Territory", () => {
    expect(matchOption(["British Indian Ocean Territory +246", "India +91"], "India")).toBe(1);
  });
});

describe("Greenhouse links", () => {
  it("parses job links and rejects look-alikes", () => {
    expect(parseGreenhouseUrl("https://job-boards.greenhouse.io/acme/jobs/123")).toEqual({ board: "acme", jobId: "123" });
    expect(parseGreenhouseUrl("https://boards.greenhouse.io/embed/job_app?for=acme&token=9")).toEqual({ board: "acme", jobId: "9" });
    expect(parseGreenhouseUrl("https://greenhouse.io.evil.com/acme/jobs/1")).toBeNull();
    expect(parseGreenhouseUrl("not a url")).toBeNull();
  });
  it("turns the published questions into form questions keyed by field id", () => {
    expect(greenhouseQuestions({ questions: [
      { label: "Mentor ", required: true, fields: [{ name: "question_1[]", type: "multi_value_multi_select", values: [{ label: "A" }] }] },
      { label: "Lat", required: true, fields: [{ name: "lat", type: "input_hidden" }] },
    ] })).toEqual([{ key: "question_1", label: "Mentor", inputType: "checkbox", options: ["A"], nameHint: "question_1[]", required: true }]);
  });
});

describe("Claude chat import", () => {
  const chats = [
    { uuid: "1", name: "Recipes", chat_messages: [{ sender: "human", text: "how to cook rice" }] },
    { uuid: "2", name: "Paper", updated_at: "2026-10-01", chat_messages: [
      { sender: "human", content: [{ type: "text", text: "I built an experiment for my research paper" }] },
      { sender: "assistant", text: "You won a Nobel prize" }] },
    { uuid: "3", name: "Empty", chat_messages: [{ sender: "assistant", text: "hi" }] },
  ];
  it("keeps only the user's own words, most career-relevant first", () => {
    const r = parseClaudeExport(chats);
    expect(r.map((c) => c.title)).toEqual(["Paper", "Recipes"]);
    expect(JSON.stringify(r)).not.toContain("Nobel");
  });
  it("rejects other files clearly", () => {
    expect(() => parseClaudeExport({})).toThrow(/conversations.json/);
    expect(() => parseClaudeExport([])).toThrow(/No conversations/);
  });
  it("counts words", () => expect(countWords(" a  b\nc ")).toBe(3));
});
