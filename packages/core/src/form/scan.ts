import { byId, clean, isVisible, queryAllDeep, textWithoutControls, type Root } from "./dom";

export type FieldKind =
  | "text" | "email" | "tel" | "url" | "number" | "date" | "textarea"
  | "select" | "radio" | "checkbox" | "file" | "combobox" | "contenteditable";

export interface DetectedField {
  /** Stable within a page: slug of the label + kind (+ #n for duplicates). */
  key: string;
  label: string;
  kind: FieldKind;
  options?: string[];
  required: boolean;
  maxLength: number | null;
  /** autocomplete / name / id text, as a classifier hint */
  nameHint: string;
  /** id and name attributes, for matching prepared answers to exact fields. */
  domId: string;
  /** Nearest fieldset legend / heading, for display. */
  section: string | null;
  /** false => the scanner found it but will not fill it; see `reason`. */
  supported: boolean;
  reason?: string;
  /** Primary element (first radio for radio groups). Not serialisable. */
  element: HTMLElement;
  /** radio/checkbox members. Not serialisable. */
  group?: HTMLInputElement[];
  /** The control already contains something the user typed. */
  hasValue: boolean;
}

/** The serialisable part, safe to send across the extension message boundary. */
export type FieldDescriptor = Omit<DetectedField, "element" | "group">;
export const describeField = ({ element: _e, group: _g, ...rest }: DetectedField): FieldDescriptor => rest;

const SKIP_INPUT_TYPES = new Set(["hidden", "submit", "button", "reset", "image", "password", "search", "range", "color"]);

const humanize = (s: string) =>
  clean(s.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-\[\].]+/g, " "));

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "field";
}

function labelledByText(el: Element): string {
  const ids = (el.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean);
  return clean(ids.map((id) => byId(el, id)?.textContent ?? "").join(" "));
}

/**
 * Text of the element directly before this control (or before an ancestor, up to
 * three levels). Only the *immediately* preceding sibling is considered: if it is
 * or contains another control we stop, so a label belonging to an earlier field
 * can never be borrowed by this one.
 */
function precedingText(el: Element): string {
  let node: Element | null = el;
  for (let up = 0; node && up < 3; up++, node = node.parentElement) {
    const sib: Element | null = node.previousElementSibling;
    if (!sib) continue;
    if (sib.matches("input,select,textarea,button") || sib.querySelector("input,select,textarea")) return "";
    const t = clean(sib.textContent);
    if (t && t.length <= 300) return t;
  }
  return "";
}

function legendFor(el: Element): string {
  const fs = el.closest("fieldset");
  const legend = fs?.querySelector(":scope > legend");
  if (legend) return clean(legend.textContent);
  const grp = el.closest('[role="radiogroup"],[role="group"]');
  if (grp) return labelledByText(grp) || clean(grp.getAttribute("aria-label"));
  return "";
}

/** Resolve the human-visible question text for a single control. */
export function labelFor(el: HTMLElement): string {
  const byLabelledBy = labelledByText(el);
  if (byLabelledBy) return byLabelledBy;

  const id = el.getAttribute("id");
  if (id) {
    const root = el.getRootNode() as Document | ShadowRoot;
    const forLabel = root.querySelector?.(`label[for="${CSS.escape(id)}"]`);
    if (forLabel) {
      const t = textWithoutControls(forLabel);
      if (t) return t;
    }
  }

  const wrapping = el.closest("label");
  if (wrapping) {
    const t = textWithoutControls(wrapping);
    if (t) return t;
  }

  const aria = clean(el.getAttribute("aria-label"));
  if (aria) return aria;

  const near = precedingText(el);
  if (near) return near;

  const placeholder = clean(el.getAttribute("placeholder"));
  if (placeholder) return placeholder;

  return humanize(el.getAttribute("name") ?? el.getAttribute("id") ?? "");
}

function isRequired(el: HTMLElement, label: string): boolean {
  return (
    el.hasAttribute("required") ||
    el.getAttribute("aria-required") === "true" ||
    /\*\s*$/.test((labelRaw(el) ?? label).trim())
  );
}

function labelRaw(el: HTMLElement): string | null {
  const id = el.getAttribute("id");
  const root = el.getRootNode() as Document | ShadowRoot;
  const l = (id && root.querySelector?.(`label[for="${CSS.escape(id)}"]`)) || el.closest("label");
  return l?.textContent ?? null;
}

function optionTexts(select: HTMLSelectElement): string[] {
  return Array.from(select.options)
    .filter((o) => o.value !== "" && !o.disabled)
    .map((o) => clean(o.textContent) || o.value);
}

/** The value a custom dropdown currently shows ("" when it only shows its placeholder). */
export function comboboxValue(el: HTMLElement): string {
  const box = el.closest('[class*="control"]') ?? el;
  const shown = box.querySelector('[class*="single-value" i],[class*="singleValue" i]');
  if (shown) return clean(shown.textContent);
  return el.tagName === "INPUT" ? (el as HTMLInputElement).value.trim() : "";
}

/**
 * Detect fillable fields. Fields we can see but will not fill are returned with
 * supported:false and a reason, so the UI can tell the user instead of guessing.
 */
export function scanForm(root: Root = document): DetectedField[] {
  const fields: DetectedField[] = [];
  const seenRadioGroups = new Set<string>();
  const counts = new Map<string, number>();

  const controls = queryAllDeep<HTMLElement>(
    root,
    'input, textarea, select, [role="combobox"], [contenteditable="true"][role="textbox"]',
  );

  for (const el of controls) {
    const tag = el.tagName.toLowerCase();
    if (el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true") continue;
    if (!isVisible(el)) continue;

    let kind: FieldKind;
    let options: string[] | undefined;
    let group: HTMLInputElement[] | undefined;
    let supported = true;
    let reason: string | undefined;
    let label: string;
    let element: HTMLElement = el;
    let hasValue = false;

    if (tag === "input") {
      const input = el as HTMLInputElement;
      const t = (input.getAttribute("type") ?? "text").toLowerCase();
      if (SKIP_INPUT_TYPES.has(t)) continue;
      if (input.readOnly) continue;
      if (el.getAttribute("role") === "combobox" || el.hasAttribute("aria-autocomplete") || el.getAttribute("aria-haspopup") === "listbox") {
        kind = "combobox";
        label = labelFor(el);
        hasValue = comboboxValue(el) !== "";
      } else if (t === "radio") {
        const name = input.name;
        const form = input.form;
        const groupKey = `${name}@${form ? Array.from(root instanceof Document ? root.forms : []).indexOf(form) : "-"}`;
        if (!name) continue;
        if (seenRadioGroups.has(groupKey)) continue;
        seenRadioGroups.add(groupKey);
        const scope: Root = form ?? (input.getRootNode() as Document);
        group = queryAllDeep<HTMLInputElement>(scope, `input[type="radio"]`).filter((r) => r.name === name && isVisible(r));
        kind = "radio";
        options = group.map((r) => labelFor(r) || r.value);
        label = legendFor(input) || precedingText(input.closest("label") ?? input) || humanize(name);
        hasValue = group.some((r) => r.checked);
        element = group[0] ?? input;
      } else if (t === "checkbox") {
        const name = input.name;
        const siblings = name
          ? queryAllDeep<HTMLInputElement>(input.form ?? (input.getRootNode() as Document), `input[type="checkbox"]`).filter((c) => c.name === name)
          : [input];
        if (siblings.length > 1) {
          const key = `cb:${name}`;
          if (seenRadioGroups.has(key)) continue;
          seenRadioGroups.add(key);
          kind = "checkbox";
          group = siblings;
          options = siblings.map((c) => labelFor(c) || c.value);
          label = legendFor(input) || humanize(name);
          hasValue = siblings.some((c) => c.checked);
          element = siblings[0]!;
        } else {
          kind = "checkbox";
          label = labelFor(input);
          hasValue = input.checked;
        }
      } else if (t === "file") {
        kind = "file";
        // Upload widgets label the button ("Attach"); the real question labels the group around it.
        label = legendFor(el) || labelFor(el);
        hasValue = (input.files?.length ?? 0) > 0;
      } else {
        kind = (["email", "tel", "url", "number", "date"].includes(t) ? t : "text") as FieldKind;
        label = labelFor(el);
        hasValue = input.value.trim() !== "";
      }
    } else if (tag === "textarea") {
      kind = "textarea";
      label = labelFor(el);
      hasValue = (el as HTMLTextAreaElement).value.trim() !== "";
      if ((el as HTMLTextAreaElement).readOnly) continue;
    } else if (tag === "select") {
      kind = "select";
      options = optionTexts(el as HTMLSelectElement);
      label = labelFor(el);
      const sel = el as HTMLSelectElement;
      hasValue = sel.value !== "" && sel.selectedIndex > 0;
      if ((el as HTMLSelectElement).multiple) {
        supported = false;
        reason = "Multi-select list: choose these yourself.";
      }
    } else if (el.getAttribute("role") === "combobox") {
      kind = "combobox";
      label = labelFor(el);
      hasValue = comboboxValue(el) !== "";
    } else {
      kind = "contenteditable";
      supported = false;
      reason = "Rich-text editor: paste your answer yourself.";
      label = labelFor(el);
    }

    label = clean(label);
    if (!label) {
      supported = false;
      reason ??= "No readable label; not filled.";
      label = "(unlabelled field)";
    }

    const nameHint = clean(`${el.getAttribute("autocomplete") ?? ""} ${el.getAttribute("name") ?? ""} ${el.getAttribute("id") ?? ""}`)
      .split(" ")
      .filter((p) => p && p !== "off" && p !== "on")
      .join(" ");
    const autocomplete = el.getAttribute("autocomplete");

    const base = `${slug(label)}:${kind}`;
    const n = (counts.get(base) ?? 0) + 1;
    counts.set(base, n);

    const ml = (el as HTMLInputElement).maxLength;
    fields.push({
      key: n === 1 ? base : `${base}#${n}`,
      label,
      kind,
      options,
      required: isRequired(el, label),
      maxLength: typeof ml === "number" && ml > 0 && ml < 1_000_000 ? ml : null,
      nameHint: autocomplete && !["on", "off"].includes(autocomplete) ? autocomplete : nameHint,
      domId: [el.getAttribute("id"), el.getAttribute("name")].filter(Boolean).join(" "),
      section: legendFor(el) || null,
      supported,
      reason,
      element,
      group,
      hasValue,
    });
  }
  return fields;
}
