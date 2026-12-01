// @vitest-environment node
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Builds the real extension for every browser and checks the artifacts.
 * Guards the properties that matter for privacy and store review.
 */
const env = { ...process.env, WXT_WEB_ORIGIN: "https://app.example.com", WXT_SUPABASE_URL: "https://proj.supabase.co", WXT_SUPABASE_ANON_KEY: "anon" };
const root = process.cwd(); // vitest runs from apps/extension
const out = (b: string, f: string) => join(root, ".output", `${b}-mv3`, f);
const manifest = (b: string) => JSON.parse(readFileSync(out(b, "manifest.json"), "utf8"));

beforeAll(() => {
  for (const b of ["chrome", "firefox", "edge", "safari"]) execSync(`npx wxt build -b ${b}`, { env, stdio: "pipe", cwd: root });
});

describe("built extension", () => {
  it.each(["chrome", "firefox", "edge", "safari"])("%s: minimal permissions, no blanket host access", (b) => {
    const m = manifest(b);
    expect(m.manifest_version).toBe(3);
    expect(m.permissions.sort()).toEqual(["activeTab", "scripting", "storage"]);
    expect(m.host_permissions).toEqual(["https://app.example.com/*", "https://proj.supabase.co/*"]);
    expect(JSON.stringify(m)).not.toMatch(/<all_urls>|\*:\/\/\*\/\*/);
    // the only statically registered content script runs on our own web app
    expect(m.content_scripts).toEqual([{ matches: ["https://app.example.com/*"], js: ["content-scripts/web-bridge.js"] }]);
  });

  it("firefox uses an event-page background; chromium-family and safari use a service worker", () => {
    expect(manifest("firefox").background).toEqual({ scripts: ["background.js"] });
    for (const b of ["chrome", "edge", "safari"]) expect(manifest(b).background).toEqual({ service_worker: "background.js" });
  });

  it("no model SDK, provider name or private key ends up in any shipped script", () => {
    for (const b of ["chrome", "firefox", "edge", "safari"]) {
      for (const f of ["page.js", "background.js", "content-scripts/web-bridge.js"]) {
        const src = readFileSync(out(b, f), "utf8");
        expect(src, `${b}/${f}`).not.toMatch(/anthropic|openai|sk-ant|ANTHROPIC_API_KEY/i);
      }
    }
  });

  it("the injected page script actually runs and mounts the assistant when a form is present", () => {
    const win = new Window({ url: "https://jobs.example.com/apply" });
    win.document.body.innerHTML = `<label for="a">Email</label><input id="a" type="email"><label for="b">Name</label><input id="b">`;
    (win as any).chrome = { runtime: { id: "x", sendMessage: async () => ({ ok: true, data: {} }) } };
    (win as any).__WEB_ORIGIN__ = "https://app.example.com";
    const code = readFileSync(out("chrome", "page.js"), "utf8");
    win.eval(code);
    expect(win.document.querySelector("[data-jobagent-ui]")).not.toBeNull();
    expect((win as any).__jobagentPanel.controller.fields.length).toBe(2);
  });
});
