"use client";

import { useState } from "react";
import { api } from "./api";

const STATUSES = ["draft", "applied", "interview", "rejected", "offer"] as const;

export function StatusSelect({ id, initial }: { id: string; initial: string }) {
  const [value, setValue] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span>
      <select
        className={`pill pill-${value} cursor-pointer`} aria-label="Application status"
        value={value}
        onChange={async (e) => {
          const prev = value;
          setValue(e.target.value);
          try { await api(`/api/v1/applications/${id}`, { method: "PATCH", json: { status: e.target.value } }); setErr(null); }
          catch (x) { setValue(prev); setErr((x as Error).message); }
        }}
      >
        {STATUSES.map((s) => <option key={s} value={s}>{s[0]!.toUpperCase() + s.slice(1)}</option>)}
      </select>
      {err && <span className="ml-2 text-xs text-red-600">{err}</span>}
    </span>
  );
}
