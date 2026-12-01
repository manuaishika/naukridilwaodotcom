"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";

export function AcceptAll({ tables, count }: { tables: string[]; count: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3" style={{ borderColor: "#fde68a" }}>
      <p className="text-sm">
        <strong>{count}</strong> record{count === 1 ? "" : "s"} imported from your CV {count === 1 ? "is" : "are"} waiting for review.
        Until you confirm them they are <strong>not used</strong> to answer questions.
      </p>
      <button className="btn btn-primary" disabled={busy} onClick={async () => {
        if (!confirm("Confirm that everything imported is accurate? You can still edit or delete records afterwards.")) return;
        setBusy(true);
        try { for (const table of tables) await api("/api/v1/profile/accept", { method: "POST", json: { table } }); router.refresh(); }
        finally { setBusy(false); }
      }}>Confirm all</button>
    </div>
  );
}
