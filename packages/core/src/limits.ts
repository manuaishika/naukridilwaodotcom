/** Word limits are usually stated in the question itself ("Please use 100 words or less"). */
export function parseWordLimit(question: string): number | null {
  const q = question.toLowerCase().replace(/\s+/g, " ");
  const patterns = [
    /(\d{2,4})\s*(?:words?)\s*(?:or less|or fewer|max(?:imum)?|limit)/,
    /(?:no more than|not more than|at most|up to|under|below|within|max(?:imum)?(?: of)?|limit(?:ed)?(?: your (?:answer|response))? to|less than|fewer than)\s*(\d{2,4})\s*words?/,
    /\d{2,4}\s*(?:-|\u2013|to)\s*(\d{2,4})\s*words?/,
    /\((\d{2,4})\s*words?\)/,
  ];
  for (const p of patterns) {
    const m = q.match(p);
    if (m) return Number(m[1]);
  }
  return null;
}

export const countWords = (text: string): number => text.trim().split(/\s+/).filter(Boolean).length;
