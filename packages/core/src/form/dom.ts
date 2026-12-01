/** DOM helpers shared by scan/fill/validate. Works with open shadow roots. */

export type Root = Document | DocumentFragment | Element;

export function queryAllDeep<T extends Element = Element>(root: Root, selector: string): T[] {
  const out: T[] = [];
  const visit = (r: Root) => {
    r.querySelectorAll(selector).forEach((e) => out.push(e as T));
    r.querySelectorAll("*").forEach((e) => {
      const sr = (e as Element).shadowRoot;
      if (sr) visit(sr);
    });
  };
  visit(root);
  return out;
}

export function clean(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/\s+/g, " ")
    .replace(/\s*\(?\brequired\b\)?\s*$/i, "")
    .replace(/[\s*:✱＊]+$/g, "")
    .trim();
}

export function ownerDocument(el: Element): Document {
  return el.ownerDocument ?? document;
}

export function byId(el: Element, id: string): Element | null {
  const root = el.getRootNode() as Document | ShadowRoot;
  return (root as Document).getElementById?.(id) ?? (root as ShadowRoot).querySelector?.(`[id="${CSS.escape(id)}"]`) ?? null;
}

export function isVisible(el: Element): boolean {
  let n: Element | null = el;
  let depth = 0;
  while (n && depth++ < 40) {
    if ((n as HTMLElement).hidden) return false;
    if (n.getAttribute("aria-hidden") === "true") return false;
    const cs = n.ownerDocument?.defaultView?.getComputedStyle(n);
    if (cs && (cs.display === "none" || cs.visibility === "hidden")) return false;
    const parent: Element | null = n.parentElement;
    if (parent) n = parent;
    else {
      const root = n.getRootNode();
      n = root instanceof ShadowRoot ? root.host : null;
    }
  }
  return true;
}

/** Text of an element excluding form controls, so a wrapping <label> doesn't include the input's value. */
export function textWithoutControls(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll("input,select,textarea,button,script,style").forEach((c) => c.remove());
  return clean(clone.textContent);
}
