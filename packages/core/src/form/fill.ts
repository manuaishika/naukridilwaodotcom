import type { DetectedField } from "./scan";
import { mustAnswerYourself } from "../classify";
import { clean } from "./dom";

export interface FillOutcome {
  key: string;
  status: "filled" | "skipped" | "failed";
  reason?: string;
  value?: string;
}

const YES = new Set(["yes", "y", "true", "1", "i do", "i am"]);
const NO = new Set(["no", "n", "false", "0", "i do not", "i am not"]);
const ALIASES: Record<string, string[]> = {
  "united states": ["us", "usa", "u s", "u s a", "united states of america"],
  "united kingdom": ["uk", "u k", "great britain", "gb", "england"],
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** Pick the option that corresponds to `value`. Returns its index, or -1 if not confident. */
export function matchOption(options: string[], value: string): number {
  const v = norm(value);
  if (!v) return -1;
  const normalized = options.map(norm);

  let i = normalized.indexOf(v);
  if (i >= 0) return i;

  if (YES.has(v) || NO.has(v)) {
    const want = YES.has(v) ? YES : NO;
    const hits = normalized.map((o, idx) => ({ o, idx })).filter(({ o }) => want.has(o) || (YES.has(v) ? /^yes\b/.test(o) : /^no\b/.test(o)));
    return hits.length === 1 ? hits[0]!.idx : -1;
  }

  for (const [canon, alts] of Object.entries(ALIASES)) {
    const all = [canon, ...alts];
    if (all.includes(v)) {
      i = normalized.findIndex((o) => all.includes(o));
      if (i >= 0) return i;
    }
  }

  // "India" -> "India +91", not "British Indian Ocean Territory"
  const starts = normalized.map((o, idx) => ({ o, idx })).filter(({ o }) => o.startsWith(v + " "));
  if (starts.length === 1) return starts[0]!.idx;

  // unique containment either way ("Female" vs "Female (she/her)")
  const contains = normalized.map((o, idx) => ({ o, idx })).filter(({ o }) => o.includes(v) || (o.length > 2 && v.includes(o)));
  return contains.length === 1 ? contains[0]!.idx : -1;
}

export function dispatch(el: HTMLElement, types: string[]) {
  for (const t of types) {
    const init = { bubbles: true, cancelable: true, composed: true };
    el.dispatchEvent(t === "input" ? new InputEvent("input", { ...init, inputType: "insertText" }) : new Event(t, init));
  }
}

/** Set a value the way a user would, so React/Vue/Angular controlled inputs notice it. */
export function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto =
    el instanceof el.ownerDocument.defaultView!.HTMLTextAreaElement
      ? el.ownerDocument.defaultView!.HTMLTextAreaElement.prototype
      : el instanceof el.ownerDocument.defaultView!.HTMLSelectElement
        ? el.ownerDocument.defaultView!.HTMLSelectElement.prototype
        : el.ownerDocument.defaultView!.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
}

export interface FillOptions {
  /** Replace a value the user already typed. Default false. */
  overwrite?: boolean;
}

export function fillField(field: DetectedField, value: string, opts: FillOptions = {}): FillOutcome {
  const key = field.key;
  const skip = (reason: string): FillOutcome => ({ key, status: "skipped", reason });
  const fail = (reason: string): FillOutcome => ({ key, status: "failed", reason });

  if (!field.supported) return skip(field.reason ?? "Unsupported field");
  if (!field.element.isConnected) return fail("Field is no longer on the page");
  if (field.hasValue && !opts.overwrite) return skip("You already filled this in");
  if (value == null || value === "") return skip("No answer to fill");
  if (mustAnswerYourself(field.label)) return skip("Agreements and certifications are yours to complete");

  const el = field.element;
  el.focus?.();

  switch (field.kind) {
    case "text": case "email": case "tel": case "url": case "number": case "textarea": case "date": {
      const input = el as HTMLInputElement | HTMLTextAreaElement;
      if (field.maxLength && value.length > field.maxLength) {
        return fail(`Answer is ${value.length} characters; the field allows ${field.maxLength}`);
      }
      if (field.kind === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return skip("Date must be YYYY-MM-DD");
      if (field.kind === "number" && Number.isNaN(Number(value))) return skip("Not a number");
      setNativeValue(input, value);
      dispatch(input, ["input", "change"]);
      input.blur?.();
      dispatch(input, ["blur", "focusout"]);
      // Phone widgets reformat what you type ("98765 43210"), so compare digits, not text.
      const digits = (x: string) => x.replace(/\D/g, "").replace(/^0+/, "");
      const same = input.value === value || (field.kind === "tel" && digits(input.value) !== "" && digits(value).endsWith(digits(input.value)) && digits(input.value).length >= 7);
      return same ? { key, status: "filled", value: input.value } : fail("The page rejected the value");
    }

    case "select": {
      const sel = el as HTMLSelectElement;
      const opts2 = Array.from(sel.options).filter((o) => o.value !== "" && !o.disabled);
      const idx = matchOption(opts2.map((o) => clean(o.textContent) || o.value), value);
      if (idx < 0) return skip(`No option matches "${value}"`);
      const chosen = opts2[idx]!;
      setNativeValue(sel, chosen.value);
      dispatch(sel, ["input", "change"]);
      return sel.value === chosen.value ? { key, status: "filled", value: clean(chosen.textContent) } : fail("The page rejected the value");
    }

    case "radio": {
      const radios = field.group ?? [];
      const idx = matchOption(field.options ?? [], value);
      if (idx < 0) return skip(`No option matches "${value}"`);
      const target = radios[idx]!;
      if (!target.checked) target.click();
      return target.checked ? { key, status: "filled", value: field.options![idx]! } : fail("The page rejected the value");
    }

    case "checkbox": {
      if (field.group) {
        const wanted = value.split(/[;\n]+/).map((x) => x.trim()).filter(Boolean);
        const idx = wanted.map((w) => matchOption(field.options ?? [], w));
        const unknown = wanted.filter((_, i) => idx[i]! < 0);
        if (unknown.length) return skip(`No option matches "${unknown.join('", "')}"`);
        for (const i of idx) if (!field.group[i]!.checked) field.group[i]!.click();
        return idx.every((i) => field.group![i]!.checked)
          ? { key, status: "filled", value: idx.map((i) => field.options![i]).join("; ") }
          : fail("The page rejected the value");
      }
      const box = el as HTMLInputElement;
      const v = norm(value);
      const want = YES.has(v) ? true : NO.has(v) ? false : null;
      if (want === null) return skip("Checkbox needs a yes/no answer");
      if (box.checked !== want) box.click();
      return box.checked === want ? { key, status: "filled", value } : fail("The page rejected the value");
    }

    default:
      return skip("Unsupported field");
  }
}

/**
 * Fill many fields. This function never clicks submit/next buttons and never
 * dispatches form submission; callers cannot ask it to.
 */
export function fillAll(
  fields: DetectedField[],
  answers: Record<string, string | null | undefined>,
  opts: FillOptions = {},
): FillOutcome[] {
  return fields.map((f) => {
    const v = answers[f.key];
    return v == null || v === "" ? { key: f.key, status: "skipped" as const, reason: "No answer to fill" } : fillField(f, v, opts);
  });
}
