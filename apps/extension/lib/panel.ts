import { countWords, parseWordLimit } from "@jobagent/core/page";
import { Controller, type ControllerDeps } from "./controller";
import type { ReviewItem } from "./review-model";

type Child = Node | string | null | false | undefined;

function h<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = doc.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === "class") el.className = String(v);
    else if (k in el) (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, String(v));
  }
  // Only ever text nodes: page content and model output must never be parsed as HTML.
  for (const c of children) if (c) el.append(typeof c === "string" ? doc.createTextNode(c) : c);
  return el;
}

const CSS = `
:host { all: initial; }
* { box-sizing: border-box; font-family: system-ui, sans-serif; }
.wrap { position: fixed; right: 16px; bottom: 16px; width: 380px; max-width: calc(100vw - 32px); max-height: 82vh; z-index: 2147483647;
  display: flex; flex-direction: column; background: #fff; color: #1c1917; border: 1px solid #d6d3d1; border-radius: 12px;
  box-shadow: 0 8px 30px rgba(0,0,0,.2); font-size: 13px; }
@media (prefers-color-scheme: dark) { .wrap { background: #1b1917; color: #f5f5f4; border-color: #3a3735; } .card { border-color: #3a3735 !important; } input, textarea { background: #131211 !important; color: #f5f5f4 !important; border-color: #3a3735 !important; } button { background: #262321 !important; color: #f5f5f4 !important; border-color: #3a3735 !important; } }
header { display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; font-weight: 600; border-bottom: 1px solid #e7e5e4; }
.body { padding: 10px 12px; overflow: auto; display: flex; flex-direction: column; gap: 8px; }
.row { display: flex; gap: 6px; flex-wrap: wrap; }
button { cursor: pointer; border: 1px solid #d6d3d1; background: #fafaf9; border-radius: 8px; padding: 6px 10px; font-size: 12px; }
button.primary { background: #2c5f4f; color: #fff !important; border-color: #2c5f4f; }
button:disabled { opacity: .5; cursor: default; }
.msg { color: #57534e; line-height: 1.4; } @media (prefers-color-scheme: dark) { .msg { color: #a8a29e; } }
.card { border: 1px solid #e7e5e4; border-radius: 8px; padding: 8px; display: flex; flex-direction: column; gap: 6px; }
.label { font-weight: 600; }
textarea, input[type=text] { width: 100%; border: 1px solid #d6d3d1; border-radius: 6px; padding: 6px; font-size: 12px; }
textarea { min-height: 54px; resize: vertical; }
.tags { display: flex; gap: 4px; flex-wrap: wrap; }
.tag { font-size: 10px; border-radius: 999px; padding: 1px 7px; border: 1px solid #d6d3d1; }
.high { background: #dcfce7; color: #166534; } .medium { background: #fef9c3; color: #854d0e; } .low, .none { background: #fee2e2; color: #991b1b; }
.warn { color: #b45309; } .err { color: #b91c1c; } .ok { color: #15803d; } .small { font-size: 11px; color: #78716c; }
`;

export interface Panel {
  controller: Controller;
  destroy(): void;
  /** closed shadow root; exposed for tests */
  root: ShadowRoot;
}

export function mountPanel(deps: Omit<ControllerDeps, "onChange"> & { webOrigin: string }): Panel {
  const { doc } = deps;
  const host = doc.createElement("div");
  host.setAttribute("data-jobagent-ui", "");
  // closed: scanForm()/queryAllDeep cannot see inside, so the panel never scans itself
  const root = host.attachShadow({ mode: "closed" });
  doc.documentElement.append(host);

  let collapsed = false;
  const controller: Controller = new Controller({ ...deps, onChange: () => render() });

  function itemView(i: ReviewItem): HTMLElement {
    const r = i.result;
    const tags = h(doc, "div", { class: "tags" });
    if (r) {
      tags.append(h(doc, "span", { class: `tag ${r.confidence}` }, `${r.confidence} confidence`));
      if (r.source !== "none") tags.append(h(doc, "span", { class: "tag" }, r.source.replace("_", " ")));
    }
    if (i.outcome) tags.append(h(doc, "span", { class: `tag ${i.outcome === "filled" ? "high" : i.outcome === "failed" ? "low" : "medium"}` }, i.outcome));

    const card = h(doc, "div", { class: "card" },
      h(doc, "div", { class: "label" }, i.label),
      tags,
    );

    if (!i.supported) {
      card.append(h(doc, "div", { class: "small" }, i.reason ?? "Not filled by the assistant."));
      return card;
    }

    const showEditor = !!r && r.strategy !== "skip";
    if (showEditor) {
      const placeholder = i.options ? `One of: ${i.options.slice(0, 6).join(" / ")}` : "Write your own answer…";
      // short fields get a one-line box; only long-form questions get a textarea
      const area = i.kind === "textarea" ? h(doc, "textarea", { value: i.text, placeholder }) : h(doc, "input", { type: "text", value: i.text, placeholder });
      const limit = parseWordLimit(i.label);
      const counter = limit ? h(doc, "div", { class: "small" }) : null;
      const count = () => {
        if (!counter) return;
        const n = countWords(area.value);
        counter.textContent = `${n} / ${limit} words`;
        counter.className = n > limit! ? "err" : "small";
      };
      count();
      area.addEventListener("input", () => { count(); controller.edit(i.key, area.value); });
      card.append(area);
      if (counter) card.append(counter);
      const use = h(doc, "input", { type: "checkbox", checked: i.approved, disabled: !i.text.trim(), onchange: (e: Event) => { controller.approve(i.key, (e.target as HTMLInputElement).checked); } });
      area.addEventListener("input", () => { use.checked = i.approved; use.disabled = !i.text.trim(); syncFill(); });
      card.append(h(doc, "label", { class: "small" }, use, " Use this answer when filling"));
    }
    if (r) {
      if (r.evidence.length) card.append(h(doc, "div", { class: "small" }, "Based on: " + r.evidence.map((e) => `${e.label} (${e.provenance.replace("_", " ")})`).join("; ")));
      for (const u of r.askUser) card.append(h(doc, "div", { class: "warn" }, u));
      for (const w of r.warnings) card.append(h(doc, "div", { class: "warn" }, w));
      if (r.ungroundedClaims.length && !i.userEdited) card.append(h(doc, "div", { class: "err" }, `Not found in your profile: ${r.ungroundedClaims.join(", ")}`));
      for (const m of r.missingInfo) if (!r.askUser.includes(m)) card.append(h(doc, "div", { class: "small" }, `Missing: ${m}`));
    }
    if (i.outcomeReason) card.append(h(doc, "div", { class: "small" }, i.outcomeReason));
    return card;
  }

  let fillButton: HTMLButtonElement | null = null;
  function syncFill() {
    if (!fillButton) return;
    const n = controller.items.filter((i) => i.approved).length;
    fillButton.textContent = `3 Fill application${n ? ` (${n})` : ""}`;
    fillButton.disabled = controller.busy || n === 0;
  }

  function pickPack() {
    const input = h(doc, "input", { type: "file", accept: ".json,application/json" });
    input.addEventListener("change", async () => { const f = input.files?.[0]; if (f) controller.loadPack(await f.text()); });
    input.click();
  }

  function render() {
    const scroll = root.querySelector(".body")?.scrollTop ?? 0;
    root.replaceChildren();
    root.append(h(doc, "style", {}, CSS));
    const c = controller;

    if (collapsed) {
      root.append(h(doc, "div", { class: "wrap", style: "width:auto" }, h(doc, "button", { class: "primary", onclick: () => { collapsed = false; render(); } }, "Job Application Agent")));
      return;
    }

    const body = h(doc, "div", { class: "body" });
    body.append(h(doc, "div", { class: "msg", role: "status", "aria-live": "polite" }, c.message));
    if (c.needsConnect) body.append(h(doc, "a", { href: `${deps.webOrigin}/extension`, target: "_blank", rel: "noopener noreferrer", style: "color:#2c5f4f" }, "Open the connect page"));

    body.append(h(doc, "div", { class: "row" },
      h(doc, "button", { onclick: () => c.scan(), disabled: c.busy }, "1 Scan application"),
      h(doc, "button", { onclick: () => void c.generate(), disabled: c.busy }, "2 Generate answers"),
      (fillButton = h(doc, "button", { class: "primary", onclick: () => void c.fill() })),
      h(doc, "button", { onclick: () => c.check(), disabled: c.busy }, "4 Review errors"),
      h(doc, "button", { onclick: () => pickPack(), disabled: c.busy }, "Load prepared answers"),
    ));

    if (c.job || c.posting) {
      const met = c.coverage.filter((x) => x.status === "met").length;
      body.append(h(doc, "div", { class: "card" },
        h(doc, "div", { class: "label" }, "Job"),
        h(doc, "input", { type: "text", value: c.title, placeholder: "Job title", oninput: (e: Event) => { c.title = (e.target as HTMLInputElement).value; } }),
        h(doc, "input", { type: "text", value: c.company, placeholder: "Company", oninput: (e: Event) => { c.company = (e.target as HTMLInputElement).value; } }),
        c.coverage.length ? h(doc, "div", { class: "small" }, `Profile covers ${met} of ${c.coverage.length} listed requirements. Gaps: ${c.coverage.filter((x) => x.status === "gap").map((x) => x.requirement).slice(0, 6).join(", ") || "none"}.`) : null,
      ));
    } else {
      body.append(h(doc, "div", { class: "card" },
        h(doc, "input", { type: "text", value: c.title, placeholder: "Job title", oninput: (e: Event) => { c.title = (e.target as HTMLInputElement).value; } }),
        h(doc, "input", { type: "text", value: c.company, placeholder: "Company", oninput: (e: Event) => { c.company = (e.target as HTMLInputElement).value; } })));
    }

    for (const i of c.items) body.append(itemView(i));

    if (c.issues.length) {
      body.append(h(doc, "div", { class: "card" }, h(doc, "div", { class: "label err" }, "The page reports problems"),
        ...c.issues.map((x) => h(doc, "div", { class: "small" }, `${x.label}: ${x.message}`))));
    }

    body.append(h(doc, "div", { class: "row" },
      h(doc, "button", { onclick: () => void c.save(), disabled: c.busy || !!c.savedId }, c.savedId ? "Saved ✓" : "5 Save application")),
      h(doc, "div", { class: "small" }, "This assistant never submits for you. Press the page’s own submit button when you are ready."));

    root.append(h(doc, "div", { class: "wrap" },
      h(doc, "header", {}, h(doc, "span", {}, "Job Application Agent"),
        h(doc, "span", { class: "row" },
          h(doc, "button", { onclick: () => { collapsed = true; render(); }, "aria-label": "Minimise" }, "–"),
          h(doc, "button", { onclick: () => destroy(), "aria-label": "Close" }, "×"))),
      body));
    syncFill();
    body.scrollTop = scroll;
  }

  function destroy() {
    host.remove();
  }

  render();
  return { controller, destroy, root };
}
