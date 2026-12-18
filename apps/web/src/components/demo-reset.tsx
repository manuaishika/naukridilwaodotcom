"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function DemoReset() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button className="btn" disabled={busy} onClick={async () => {
      setBusy(true);
      await fetch("/api/v1/demo/reset", { method: "POST" });
      setBusy(false);
      router.refresh();
    }}>Reset sample data</button>
  );
}
