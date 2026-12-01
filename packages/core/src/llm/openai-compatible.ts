import { LlmError, type CompletionRequest, type LlmProvider } from "./types.js";

export interface OpenAICompatibleOptions {
  apiKey: string;
  model: string;
  /** e.g. https://api.openai.com/v1, or any server implementing /chat/completions */
  baseUrl?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

/**
 * Adapter for any OpenAI-style /chat/completions endpoint (OpenAI, Azure-compatible
 * gateways, OpenRouter, vLLM, Ollama ...). Uses JSON mode and puts the schema in the
 * prompt, since constrained-schema support varies between servers.
 */
export class OpenAICompatibleProvider implements LlmProvider {
  readonly name = "openai-compatible";
  constructor(private opts: OpenAICompatibleOptions) {}

  async complete(req: CompletionRequest): Promise<string> {
    const f = this.opts.fetch ?? fetch;
    const base = (this.opts.baseUrl ?? "https://api.openai.com/v1").replace(/\/$/, "");
    const res = await f(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.opts.apiKey}`,
      },
      body: JSON.stringify({
        model: this.opts.model,
        max_tokens: req.maxTokens,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `${req.system}\n\nRespond with a single JSON object matching this JSON Schema:\n${JSON.stringify(req.jsonSchema)}`,
          },
          { role: "user", content: req.user },
        ],
      }),
      signal: AbortSignal.timeout(this.opts.timeoutMs ?? 60_000),
    }).catch((e: unknown) => {
      throw new LlmError(e instanceof Error ? e.message : String(e), "provider");
    });

    if (!res.ok) {
      throw new LlmError(`Provider returned HTTP ${res.status}`, "provider");
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }>;
    };
    const choice = data.choices?.[0];
    if (choice?.message?.refusal) throw new LlmError("The model declined this request.", "refusal");
    if (choice?.finish_reason === "length") throw new LlmError("The model's answer was cut off.", "invalid_output");
    return choice?.message?.content ?? "";
  }
}
