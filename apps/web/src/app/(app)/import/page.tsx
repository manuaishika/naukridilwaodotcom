"use client";

import Link from "next/link";
import { useState } from "react";
import { ChatImport } from "@/components/chat-import";

export default function ImportCv() {
  const [state, setState] = useState<{ busy: boolean; msg?: string; ok?: boolean }>({ busy: false });

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setState({ busy: true });
    const res = await fetch("/api/v1/cv/import", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return setState({ busy: false, ok: false, msg: data.error ?? "Upload failed" });
    const x = data.extracted;
    setState({
      busy: false, ok: true,
      msg: x
        ? `Found ${x.experiences} jobs, ${x.education} education entries, ${x.skills} skills, ${x.projects} projects. ${data.discardedAsUnsupported ? `${data.discardedAsUnsupported} items the AI produced were discarded because they were not in your CV. ` : ""}Review them on your profile.`
        : "Document saved.",
    });
  }

  return (
    <div className="space-y-4">
      <h1 className="page-title">Import your CV</h1>
      <p className="muted text-sm">PDF or DOCX, up to 5 MB. Text is read from the file and turned into profile records that you then review. Scanned (image-only) PDFs are not supported yet.</p>
      <form onSubmit={upload} className="card space-y-3">
        <select name="kind" className="input" defaultValue="cv">
          <option value="cv">CV / resume (extract my profile)</option>
          <option value="certificate">Certificate (store as supporting document)</option>
          <option value="transcript">Transcript (store as supporting document)</option>
        </select>
        <input name="file" type="file" required accept=".pdf,.docx,application/pdf" className="input" />
        <button className="btn btn-primary" disabled={state.busy}>{state.busy ? "Reading…" : "Upload"}</button>
      </form>
      {state.msg && (
        <p className={`card text-sm ${state.ok ? "" : "text-red-600"}`}>
          {state.msg} {state.ok && <Link className="underline" href="/profile">Review profile →</Link>}
        </p>
      )}
      <ChatImport />
    </div>
  );
}
