/**
 * Import from a Claude data export (Settings -> Privacy -> Export data, `conversations.json`).
 *
 * Only what the USER wrote is kept. The assistant's messages are dropped, because "Claude said I
 * built X" is not evidence that they did. Even the user's own messages often contain pasted text,
 * so everything extracted later still lands as `ai_suggested` and must be confirmed.
 */
export interface ChatConversation {
  id: string;
  title: string;
  updatedAt: string | null;
  userText: string;
  /** rough relevance to a career profile, for sorting the list the user picks from */
  score: number;
}

const CAREER = /\b(research|paper|project|intern(ship)?|resume|cv|built|experiment|model|dataset|published|accepted|workshop|hackathon|deployed|benchmark|university|degree|led|thesis|experience)\b/gi;

type Raw = Record<string, any>;

function messageText(m: Raw): string {
  if (Array.isArray(m.content)) {
    const t = m.content.filter((c: Raw) => c?.type === "text" && typeof c.text === "string").map((c: Raw) => c.text).join("\n");
    if (t.trim()) return t;
  }
  return typeof m.text === "string" ? m.text : "";
}

export function parseClaudeExport(json: unknown): ChatConversation[] {
  if (!Array.isArray(json)) throw new Error("This does not look like Claude's conversations.json");
  const out: ChatConversation[] = [];
  for (const c of json as Raw[]) {
    const messages = c?.chat_messages;
    if (!Array.isArray(messages)) continue;
    const userText = messages.filter((m: Raw) => m?.sender === "human").map(messageText).filter((t: string) => t.trim()).join("\n\n").trim();
    if (!userText) continue;
    const hits = new Set((userText.match(CAREER) ?? []).map((w) => w.toLowerCase())).size;
    out.push({ id: String(c.uuid ?? out.length), title: String(c.name || "Untitled chat"), updatedAt: c.updated_at ?? null, userText, score: hits });
  }
  if (out.length === 0) throw new Error("No conversations with your messages were found in this file");
  return out.sort((a, b) => b.score - a.score || String(b.updatedAt).localeCompare(String(a.updatedAt)));
}
