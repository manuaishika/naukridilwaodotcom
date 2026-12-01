import { AnthropicProvider } from "./anthropic";
import { OpenAICompatibleProvider } from "./openai-compatible";
import type { LlmProvider } from "./types";

export * from "./types";
export { generateStructured } from "./structured";
export { AnthropicProvider } from "./anthropic";
export { OpenAICompatibleProvider } from "./openai-compatible";

/**
 * Build a provider from environment variables (server-side only).
 *   AI_PROVIDER=anthropic|openai   (default anthropic)
 *   AI_MODEL, ANTHROPIC_API_KEY | OPENAI_API_KEY, OPENAI_BASE_URL
 */
export function providerFromEnv(env: Record<string, string | undefined> = process.env): LlmProvider {
  const which = (env.AI_PROVIDER ?? "anthropic").toLowerCase();
  if (which === "anthropic") {
    if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set");
    return new AnthropicProvider({ apiKey: env.ANTHROPIC_API_KEY, model: env.AI_MODEL });
  }
  if (which === "openai") {
    if (!env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not set");
    if (!env.AI_MODEL) throw new Error("AI_MODEL must be set for the openai provider");
    return new OpenAICompatibleProvider({
      apiKey: env.OPENAI_API_KEY,
      model: env.AI_MODEL,
      baseUrl: env.OPENAI_BASE_URL,
    });
  }
  throw new Error(`Unknown AI_PROVIDER: ${which}`);
}
