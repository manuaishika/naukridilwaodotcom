"use client";

import { useState } from "react";
import { api } from "./api";

type P = { work_authorization: Record<string, string | boolean>; salary_expectation: string | null; notice_period: string | null; willing_to_relocate: boolean | null; eeo: Record<string, string> };

export function SensitiveForm({ initial }: { initial: P }) {
  const wa = Object.entries(initial.work_authorization ?? {}).filter(([k]) => k !== "requires_sponsorship");
  const [waText, setWaText] = useState(wa.map(([k, v]) => `${k}: ${v}`).join("\n"));
  const [sponsor, setSponsor] = useState<string>(typeof initial.work_authorization?.requires_sponsorship === "boolean" ? String(initial.work_authorization.requires_sponsorship) : "");
  const [salary, setSalary] = useState(initial.salary_expectation ?? "");
  const [notice, setNotice] = useState(initial.notice_period ?? "");
  const [reloc, setReloc] = useState<string>(initial.willing_to_relocate == null ? "" : String(initial.willing_to_relocate));
  const [eeo, setEeo] = useState(initial.eeo ?? {});
  const [msg, setMsg] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const work_authorization: Record<string, string | boolean> = {};
    for (const line of waText.split("\n")) {
      const [k, ...rest] = line.split(":");
      if (k?.trim() && rest.join(":").trim()) work_authorization[k.trim()] = rest.join(":").trim();
    }
    if (sponsor) work_authorization.requires_sponsorship = sponsor === "true";
    try {
      await api("/api/v1/preferences", { method: "PUT", json: {
        work_authorization, salary_expectation: salary || null, notice_period: notice || null,
        willing_to_relocate: reloc === "" ? null : reloc === "true", eeo: Object.fromEntries(Object.entries(eeo).filter(([, v]) => v)),
      } });
      setMsg("Saved");
    } catch (x) { setMsg((x as Error).message); }
  }
  const yn = (v: string, set: (s: string) => void) => (
    <select className="input" value={v} onChange={(e) => set(e.target.value)}>
      <option value="">Don’t fill (I’ll answer myself)</option><option value="true">Yes</option><option value="false">No</option>
    </select>
  );
  return (
    <form onSubmit={save} className="card space-y-3">
      <p className="muted text-sm">These are never guessed or generated. A field is filled only if you set it here.</p>
      <label className="block text-xs muted">Work authorisation, one per line as “Country: answer” (e.g. “United Kingdom: Yes”)
        <textarea className="input mt-1" rows={3} value={waText} onChange={(e) => setWaText(e.target.value)} /></label>
      <label className="block text-xs muted">Require visa sponsorship?{yn(sponsor, setSponsor)}</label>
      <label className="block text-xs muted">Salary expectation<input className="input mt-1" value={salary} onChange={(e) => setSalary(e.target.value)} /></label>
      <label className="block text-xs muted">Notice period / availability<input className="input mt-1" value={notice} onChange={(e) => setNotice(e.target.value)} /></label>
      <label className="block text-xs muted">Willing to relocate?{yn(reloc, setReloc)}</label>
      <details><summary className="cursor-pointer text-sm">Voluntary diversity questions (optional)</summary>
        <div className="grid gap-3 pt-3 sm:grid-cols-2">
          {["gender", "ethnicity", "veteran", "disability"].map((k) => (
            <label key={k} className="block text-xs muted capitalize">{k}
              <input className="input mt-1" placeholder="Leave blank to skip" value={eeo[k] ?? ""} onChange={(e) => setEeo({ ...eeo, [k]: e.target.value })} /></label>
          ))}
        </div>
      </details>
      <button className="btn btn-primary">Save</button>{msg && <span className="ml-3 text-sm muted">{msg}</span>}
    </form>
  );
}
