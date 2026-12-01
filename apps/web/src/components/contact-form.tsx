"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";

type C = { full_name: string; email: string; phone: string; location: string; headline: string; summary: string; linkedin: string; github: string; portfolio: string };

export function ContactForm({ initial }: { initial: C }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const set = (k: keyof C) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  const field = (k: keyof C, label: string) => (
    <label className="block text-xs muted">{label}<input className="input mt-1" value={v[k]} onChange={set(k)} /></label>
  );
  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      try {
        await api("/api/v1/profile", { method: "PUT", json: {
          full_name: v.full_name || null, email: v.email || null, phone: v.phone || null, location: v.location || null,
          headline: v.headline || null, summary: v.summary || null,
          links: Object.fromEntries(Object.entries({ linkedin: v.linkedin, github: v.github, portfolio: v.portfolio }).filter(([, x]) => x)),
        } });
        setMsg("Saved"); router.refresh();
      } catch (x) { setMsg((x as Error).message); }
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        {field("full_name", "Full name")}{field("email", "Email")}{field("phone", "Phone")}{field("location", "Location (City, Country)")}
        {field("headline", "Headline")}{field("linkedin", "LinkedIn URL")}{field("github", "GitHub URL")}{field("portfolio", "Portfolio URL")}
      </div>
      <label className="block text-xs muted">Summary (used as evidence, so write only what is true)
        <textarea className="input mt-1" rows={3} value={v.summary} onChange={set("summary")} />
      </label>
      <button className="btn btn-primary">Save contact details</button>
      {msg && <span className="ml-3 text-sm muted">{msg}</span>}
    </form>
  );
}
