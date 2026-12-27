"use client";

import { parseClaudeExport, type ChatConversation } from "@jobagent/core/chats";
import Link from "next/link";
import { useState } from "react";
import { api } from "./api";

const MAX_CHARS = 40_000;

/** The export is read here in the browser; only ticked chats (the user's own messages) are sent. */
export function ChatImport() {
  const [chats, setChats] = useState<ChatConversation[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function open(f?: File) {
    if (!f) return;
    try {
      const list = parseClaudeExport(JSON.parse(await f.text()));
      setChats(list);
      setPicked(new Set());
      setMsg(null);
    } catch (e) {
      setChats([]);
      setMsg(e instanceof SyntaxError ? "That file is not readable. Choose conversations.json from the export." : (e as Error).message);
    }
  }

  async function send() {
    setBusy(true);
    let saved = 0;
    const list = chats.filter((c) => picked.has(c.id));
    try {
      for (const [i, c] of list.entries()) {
        setMsg(`Reading ${i + 1} of ${list.length}: ${c.title}`);
        saved += (await api<{ saved: number }>("/api/v1/chats/import", { method: "POST", json: { title: c.title.slice(0, 300), text: c.userText.slice(0, MAX_CHARS) } })).saved;
      }
      setMsg(`Found ${saved} record${saved === 1 ? "" : "s"} to review. Nothing is used until you confirm it.`);
    } catch (e) {
      setMsg(`${(e as Error).message}${saved ? ` ${saved} records were saved before this.` : ""}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 pt-6">
      <h2 className="serif text-xl font-semibold">Import from your Claude chats</h2>
      <p className="muted text-sm">
        In Claude, open Settings → Privacy → Export data, unzip the file you’re emailed, and choose <code>conversations.json</code>.
        Only your own messages are read, never Claude’s replies, and only the chats you tick leave this browser.
      </p>
      <input className="input" type="file" accept=".json,application/json" aria-label="Claude export file" onChange={(e) => open(e.target.files?.[0])} />
      {chats.length > 0 && (
        <div className="card space-y-3">
          <div className="max-h-80 space-y-1 overflow-y-auto">
            {chats.slice(0, 200).map((c) => (
              <label key={c.id} className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={picked.has(c.id)} onChange={(e) => { const n = new Set(picked); if (e.target.checked) n.add(c.id); else n.delete(c.id); setPicked(n); }} />
                <span>{c.title} <span className="muted">{c.updatedAt?.slice(0, 10)}{c.userText.length > MAX_CHARS ? " · long, first part only" : ""}</span></span>
              </label>
            ))}
          </div>
          <button className="btn btn-primary" disabled={busy || picked.size === 0} onClick={send}>{busy ? "Reading…" : `Import ${picked.size || ""} chat${picked.size === 1 ? "" : "s"}`}</button>
        </div>
      )}
      {msg && <p role="status" className="card text-sm">{msg} {/^Found [1-9]/.test(msg) && <Link className="underline" href="/profile">Review →</Link>}</p>}
    </section>
  );
}
