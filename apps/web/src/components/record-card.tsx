"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";

export interface Field { name: string; label: string; kind?: "text" | "textarea" | "lines" | "number" }

export function RecordCard(props: {
  table: string;
  id: string | null; // null => create form
  provenance?: string;
  title: string;
  fields: Field[];
  values: Record<string, unknown>;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(props.id === null);
  const [vals, setVals] = useState<Record<string, unknown>>(props.values);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const payload = () =>
    Object.fromEntries(
      props.fields.map((f) => {
        const v = vals[f.name];
        if (f.kind === "lines") return [f.name, String(Array.isArray(v) ? v.join("\n") : (v ?? "")).split("\n").map((s) => s.trim()).filter(Boolean)];
        if (f.kind === "number") return [f.name, v === "" || v == null ? null : Number(v)];
        return [f.name, v ?? null];
      }),
    );

  async function run(fn: () => Promise<unknown>, after?: () => void) {
    setBusy(true); setErr(null);
    try { await fn(); after?.(); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="card space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="font-medium">{props.title}</div>
        <div className="flex items-center gap-2">
          {props.provenance && <span className={`badge badge-${props.provenance}`}>{props.provenance.replace("_", " ")}</span>}
        </div>
      </div>

      {editing ? (
        <div className="space-y-2">
          {props.fields.map((f) => (
            <label key={f.name} className="block text-xs muted">
              {f.label}
              {f.kind === "textarea" || f.kind === "lines" ? (
                <textarea className="input mt-1" rows={f.kind === "lines" ? 4 : 3}
                  value={Array.isArray(vals[f.name]) ? (vals[f.name] as string[]).join("\n") : String(vals[f.name] ?? "")}
                  onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })} />
              ) : (
                <input className="input mt-1" type={f.kind === "number" ? "number" : "text"} value={String(vals[f.name] ?? "")}
                  onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })} />
              )}
            </label>
          ))}
          <div className="flex gap-2">
            <button className="btn btn-primary" disabled={busy}
              onClick={() => run(() => props.id
                ? api(`/api/v1/records/${props.table}/${props.id}`, { method: "PATCH", json: payload() })
                : api(`/api/v1/records/${props.table}`, { method: "POST", json: payload() }),
                () => { if (props.id) setEditing(false); else setVals(props.values); })}>
              {props.id ? "Save (confirms this record)" : "Add"}
            </button>
            {props.id && <button className="btn" onClick={() => { setVals(props.values); setEditing(false); }}>Cancel</button>}
          </div>
        </div>
      ) : (
        <>
          <dl className="space-y-1 text-sm">
            {props.fields.map((f) => {
              const v = props.values[f.name];
              const text = Array.isArray(v) ? v.map((x) => `• ${x}`).join("\n") : v == null ? "" : String(v);
              return text && text !== props.title ? <div key={f.name}><dt className="muted inline text-xs">{f.label}: </dt><dd className="inline whitespace-pre-line">{text}</dd></div> : null;
            })}
          </dl>
          <div className="flex flex-wrap gap-2 pt-1">
            {props.provenance === "ai_suggested" && (
              <button className="btn btn-primary" disabled={busy}
                onClick={() => run(() => api("/api/v1/profile/accept", { method: "POST", json: { table: props.table, ids: [props.id] } }))}>
                Looks right
              </button>
            )}
            <button className="btn" onClick={() => setEditing(true)}>Edit</button>
            <button className="btn" disabled={busy} onClick={() => confirm("Delete this record?") && run(() => api(`/api/v1/records/${props.table}/${props.id}`, { method: "DELETE" }))}>Delete</button>
          </div>
        </>
      )}
      {err && <p className="text-xs text-red-600">{err}</p>}
    </div>
  );
}
