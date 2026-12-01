import { providerFromEnv, type LlmProvider } from "@jobagent/core";

let cached: LlmProvider | null = null;

/** Server-side only. API keys never leave the server. */
export function getProvider(): LlmProvider {
  return (cached ??= providerFromEnv());
}
