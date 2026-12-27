import { mustAnswerYourself } from "../classify";
import { byId, clean, queryAllDeep } from "./dom";
import { dispatch, fillField, matchOption, setNativeValue, type FillOptions, type FillOutcome } from "./fill";
import { comboboxValue, type DetectedField } from "./scan";

/** Custom widgets need time to open and load, so this layer is async. */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);

function openOptions(input: HTMLElement): HTMLElement[] {
  const listId = input.getAttribute("aria-controls") || input.getAttribute("aria-owns");
  const list = listId ? byId(input, listId) : null;
  // Only ever read options that belong to THIS dropdown; another open list must not be clicked.
  const scope = list ?? input.closest('[class*="container"]:has([class*="control"])') ?? null;
  return scope ? queryAllDeep<HTMLElement>(scope, '[role="option"]').filter((o) => o.getAttribute("aria-disabled") !== "true") : [];
}

async function waitForOptions(input: HTMLElement, ms: number, ready: (o: HTMLElement[]) => boolean = (o) => o.length > 0) {
  const end = Date.now() + ms;
  let options = openOptions(input);
  while (!ready(options) && Date.now() < end) {
    await sleep(50);
    options = openOptions(input);
  }
  return options;
}

function pick(options: HTMLElement[], value: string): HTMLElement | null {
  const texts = options.map((o) => clean(o.textContent));
  const i = matchOption(texts, value);
  if (i >= 0) return options[i]!;
  // "New Delhi, India" -> "New Delhi, Delhi, India": every word present, and only one such option
  const want = words(value);
  const hits = options.filter((_, k) => want.length > 1 && want.every((w) => words(texts[k]!).includes(w)));
  return hits.length === 1 ? hits[0]! : null;
}

/** Choose an option in an ARIA combobox (React-Select and similar), the way a person would. */
export async function fillCombobox(field: DetectedField, value: string, opts: FillOptions = {}): Promise<FillOutcome> {
  const key = field.key;
  const input = field.element as HTMLInputElement;
  if (!input.isConnected) return { key, status: "failed", reason: "Field is no longer on the page" };
  if (mustAnswerYourself(field.label)) return { key, status: "skipped", reason: "Agreements and certifications are yours to complete" };
  if (comboboxValue(input) && !opts.overwrite) return { key, status: "skipped", reason: "You already filled this in" };

  const control = (input.closest('[class*="control"]') as HTMLElement | null) ?? input;
  const Mouse = input.ownerDocument.defaultView!.MouseEvent;
  const mouse = (el: HTMLElement, type: string) => el.dispatchEvent(new Mouse(type, { bubbles: true, cancelable: true, composed: true, button: 0 }));
  const isText = input.tagName === "INPUT";

  input.focus();
  mouse(control, "mousedown");
  mouse(control, "mouseup");

  let option = pick(await waitForOptions(input, 600), value);
  if (!option && isText) {
    // Searchable or remote list: type the most specific part and wait for a match.
    const query = value.split(",")[0]!.trim();
    setNativeValue(input, query);
    dispatch(input, ["input"]);
    option = pick(await waitForOptions(input, 5000, (o) => pick(o, value) !== null), value);
  }

  if (!option) {
    // leave the control as we found it
    if (isText) { setNativeValue(input, ""); dispatch(input, ["input"]); }
    input.blur();
    return { key, status: "skipped", reason: `No option matches "${value}"` };
  }

  const chosen = clean(option.textContent);
  mouse(option, "mousedown");
  mouse(option, "mouseup");
  option.click();
  await sleep(80);
  input.blur();
  const shown = comboboxValue(input);
  return shown && (chosen.includes(shown) || shown.includes(chosen))
    ? { key, status: "filled", value: chosen }
    : { key, status: "failed", reason: "The page did not accept the choice" };
}

/** Attach a file the user supplied (e.g. their CV) to an upload field. */
export function attachFile(field: DetectedField, file: File, opts: FillOptions = {}): FillOutcome {
  const key = field.key;
  const input = field.element as HTMLInputElement;
  if (field.hasValue && !opts.overwrite) return { key, status: "skipped", reason: "A file is already attached" };
  const accept = (input.accept ?? "").split(",").map((a) => a.trim().toLowerCase()).filter((a) => a.startsWith("."));
  if (accept.length && !accept.some((ext) => file.name.toLowerCase().endsWith(ext))) {
    return { key, status: "skipped", reason: `This field accepts ${accept.join(", ")}` };
  }
  const dt = new (input.ownerDocument.defaultView as unknown as { DataTransfer: typeof DataTransfer }).DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  const ok = input.files?.[0]?.name === file.name;
  if (ok) dispatch(input, ["input", "change"]);
  return ok ? { key, status: "filled", value: file.name } : { key, status: "failed", reason: "The page rejected the file" };
}

/**
 * Fill every field that has an answer, including custom dropdowns and uploads. One at a time:
 * dropdowns share focus. Like fillAll, it has no way to submit or press next.
 */
export async function fillAllAsync(
  fields: DetectedField[],
  answers: Record<string, string | null | undefined>,
  opts: FillOptions & { files?: Record<string, File> } = {},
): Promise<FillOutcome[]> {
  const out: FillOutcome[] = [];
  for (const f of fields) {
    const file = opts.files?.[f.key];
    const v = answers[f.key];
    if (f.kind === "file") out.push(file ? attachFile(f, file, opts) : { key: f.key, status: "skipped", reason: "No file to attach" });
    else if (v == null || v === "") out.push({ key: f.key, status: "skipped", reason: "No answer to fill" });
    else if (f.kind === "combobox") out.push(await fillCombobox(f, v, opts));
    else out.push(fillField(f, v, opts));
  }
  return out;
}
