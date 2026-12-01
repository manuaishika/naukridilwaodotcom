import { byId, clean, isVisible, queryAllDeep, type Root } from "./dom.js";
import { labelFor } from "./scan.js";

export interface ValidationIssue {
  label: string;
  message: string;
}

/**
 * Find fields the page currently flags as invalid (aria-invalid, native validity,
 * or an error message element wired up via aria-describedby / aria-errormessage).
 */
export function detectValidationErrors(root: Root = document): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const controls = queryAllDeep<HTMLInputElement>(root, "input, textarea, select");
  for (const el of controls) {
    if (!isVisible(el) || el.disabled) continue;
    const ariaInvalid = el.getAttribute("aria-invalid") === "true";
    const nativeInvalid = typeof el.validity?.valid === "boolean" && el.validity.valid === false && el.willValidate !== false && !!(el as HTMLInputElement).value;
    if (!ariaInvalid && !nativeInvalid) continue;

    const refIds = [el.getAttribute("aria-errormessage"), el.getAttribute("aria-describedby")]
      .flatMap((v) => (v ?? "").split(/\s+/))
      .filter(Boolean);
    const described = refIds.map((id) => clean(byId(el, id)?.textContent)).find((t) => t && /(error|invalid|required|must|please|enter|valid)/i.test(t));
    const message = described || clean(el.validationMessage) || "This field has an error";
    issues.push({ label: clean(labelFor(el)) || "(unlabelled field)", message });
  }
  return issues;
}
