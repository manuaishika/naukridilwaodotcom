import { z } from "zod";
import { LlmError, type LlmProvider } from "./types.js";

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // tolerate ```json fences or leading prose from providers without constrained decoding
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
    const candidate = fenced?.[1] ?? trimmed.slice(trimmed.indexOf("{"), trimmed.lastIndexOf("}") + 1);
    return JSON.parse(candidate);
  }
}

/**
 * Ask the provider for JSON and validate it against a zod schema.
 * On invalid output, retries once with the validation error appended.
 */
export async function generateStructured<S extends z.ZodType>(
  provider: LlmProvider,
  opts: { system: string; user: string; schema: S; maxTokens?: number },
): Promise<z.infer<S>> {
  const jsonSchema = z.toJSONSchema(opts.schema) as Record<string, unknown>;
  delete jsonSchema.$schema;
  let user = opts.user;
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await provider.complete({
      system: opts.system,
      user,
      jsonSchema,
      maxTokens: opts.maxTokens ?? 2048,
    });
    try {
      const parsed = opts.schema.safeParse(extractJson(raw));
      if (parsed.success) return parsed.data;
      lastError = parsed.error.message;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
    user = `${opts.user}\n\nYour previous reply was not valid. Problem: ${lastError.slice(0, 500)}\nReturn only JSON matching the schema.`;
  }
  throw new LlmError(`Model returned invalid structured output: ${lastError.slice(0, 200)}`, "invalid_output");
}
