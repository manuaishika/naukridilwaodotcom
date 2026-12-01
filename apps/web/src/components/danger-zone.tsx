"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { api } from "./api";

export function DangerZone() {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap gap-2">
        <a className="btn" href="/api/v1/export" download>Export all my data (JSON)</a>
        <button className="btn" onClick={async () => { await browserClient().auth.signOut(); router.push("/login"); router.refresh(); }}>Sign out</button>
        <button className="btn !border-red-400 text-red-600" onClick={async () => {
          if (!confirm("Permanently delete your account, profile, documents and applications? This cannot be undone.")) return;
          try { await api("/api/v1/account", { method: "DELETE" }); await browserClient().auth.signOut(); router.push("/login"); router.refresh(); }
          catch (e) { setMsg((e as Error).message); }
        }}>Delete my account</button>
      </div>
      {msg && <p className="text-sm text-red-600">{msg}</p>}
    </div>
  );
}
