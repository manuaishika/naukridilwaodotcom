import Anthropic from "@anthropic-ai/sdk";
import { LlmError, type CompletionRequest, type LlmProvider } from "./types.js";

export interface AnthropicProviderOptions {
  apiKey?: string;
  /** Defaults to env AI_MODEL, then claude-opus-5-5. */
  model?: string;
  /** Server-side refusal fallback to another model (recommended by Anthropic for this model). */
  serverSideFallbacks?: boolean;
  client?: Anthropic;
}

export class AnthropicProvider implements LlmProvider {
  readonly name = "anthropic";
  private client: Anthropic;
  private model: string;
  private fallbacks: boolean;

  constructor(opts: AnthropicProviderOptions = {}) {
    this.client = opts.client ?? new Anthropic({ apiKey: opts.apiKey });
    this.model = opts.model ?? process.env.AI_MODEL ?? "claude-opus-5-5";
    this.fallbacks = opts.serverSideFallbacks ?? true;
  }

  async complete(req: CompletionRequest): Promise<string> {
    const params = {
      model: this.model,
      max_tokens: req.maxTokens,
      system: req.system,
      messages: [{ role: "user" as const, content: req.user }],
      output_config: { format: { type: "json_schema" as const, schema: req.jsonSchema } },
    };

    try {
      const res = this.fallbacks
        ? await this.client.beta.messages.create({
            ...params,
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
          })
        : await this.client.messages.create(params);

      if (res.stop_reason === "refusal") {
        throw new LlmError("The model declined this request.", "refusal");
      }
      if (res.stop_reason === "max_tokens") {
        throw new LlmError("The model's answer was cut off (max_tokens).", "invalid_output");
      }
      const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      return text;
    } catch (e) {
      if (e instanceof LlmError) throw e;
      throw new LlmError(e instanceof Error ? e.message : String(e), "provider");
    }
  }
}
