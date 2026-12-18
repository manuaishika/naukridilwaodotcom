import { providerFromEnv, type LlmProvider } from "@jobagent/core";

let cached: LlmProvider | null = null;

/** Thrown when no model is configured; routes turn it into a clear 503, not a vague 500. */
export class AiNotConfiguredError extends Error {
  override name = "AiNotConfiguredError";
}

/** Server-side only. API keys never leave the server. */
export function getProvider(): LlmProvider {
  if (cached) return cached;
  try {
    return (cached = providerFromEnv());
  } catch (e) {
    throw new AiNotConfiguredError(
      process.env.DEMO_MODE === "1"
        ? "AI features are switched off in demo mode (no API key configured). Everything else works."
        : `AI is not configured on this server: ${(e as Error).message}`,
    );
  }
}
