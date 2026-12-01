/**
 * Grounding check: every checkable claim in a generated answer must be
 * traceable to the text the model was allowed to use.
 *
 * Checked claim kinds:
 *  - numbers, percentages, currency amounts, and years
 *  - proper nouns and acronyms (capitalised words not at the start of a sentence)
 *
 * This is deliberately conservative: it flags what it cannot confirm. A false
 * positive costs the user a glance; a false negative misrepresents them.
 */

const NUMBER_WORDS: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7",
  eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12", fifteen: "15",
  twenty: "20", thirty: "30", fifty: "50", hundred: "100", thousand: "1000", million: "1000000",
};

// Capitalised words that are not facts about the applicant.
const ALLOWED_CAPS = new Set(
  `I I'm I've I'd I'll January February March April May June July August September October November December
  Monday Tuesday Wednesday Thursday Friday Saturday Sunday English`.split(/\s+/),
);

function normalizeNumber(raw: string): string {
  return raw.replace(/[,$£€₹\s]/g, "").replace(/^0+(?=\d)/, "").toLowerCase();
}

export function extractNumberClaims(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/(?:[$£€₹]\s?)?\d[\d,]*(?:\.\d+)?\s?(?:%|k\b|m\b|bn\b|x\b)?/gi)) {
    const n = normalizeNumber(m[0]);
    if (n) out.add(n);
  }
  return [...out];
}

export function extractProperNouns(text: string): string[] {
  const out = new Set<string>();
  // Split into sentences, skip each sentence's first word (capitalised by grammar).
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    const words = sentence.match(/[A-Za-z0-9][A-Za-z0-9+#.&'’-]*/g) ?? [];
    words.forEach((w, i) => {
      const word = w.replace(/[.’']s?$/i, "").replace(/\.$/, "");
      if (!word || ALLOWED_CAPS.has(word)) return;
      const isAcronym = /^[A-Z][A-Z0-9+#&]{1,}$/.test(word);
      const isProper = /^[A-Z][a-z0-9]+/.test(word) || /^[a-z]+[A-Z]/.test(word); // Title or camelCase (iOS, eBay)
      if (i === 0) {
        // sentence-initial: only flag acronyms or camelCase brand names
        if (isAcronym || /^[a-z]+[A-Z]/.test(word)) out.add(word);
        return;
      }
      if (isAcronym || isProper) out.add(word);
    });
  }
  return [...out];
}

function haystack(sources: string[]): { text: string; numbers: Set<string> } {
  const joined = sources.join("\n");
  const numbers = new Set(extractNumberClaims(joined));
  // spelled-out numbers in sources also count ("five engineers" supports "5")
  for (const w of joined.toLowerCase().match(/[a-z]+/g) ?? []) {
    const n = NUMBER_WORDS[w];
    if (n) numbers.add(n);
  }
  return { text: joined.toLowerCase(), numbers };
}

export interface GroundingResult {
  ungrounded: string[];
}

/**
 * @param answer   generated text
 * @param sources  texts the model was allowed to use (cited evidence, question, job context)
 */
export function checkGrounding(answer: string, sources: string[]): GroundingResult {
  const { text, numbers } = haystack(sources);
  const ungrounded: string[] = [];

  for (const n of extractNumberClaims(answer)) {
    const bare = n.replace(/%|k$|m$|bn$|x$/g, "");
    if (!numbers.has(n) && !numbers.has(bare)) ungrounded.push(n);
  }

  for (const noun of extractProperNouns(answer)) {
    const needle = noun.toLowerCase();
    const re = new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
    if (!re.test(text)) ungrounded.push(noun);
  }

  return { ungrounded: [...new Set(ungrounded)] };
}
