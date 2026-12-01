export interface CompletionRequest {
  system: string;
  user: string;
  /** JSON Schema the response must satisfy (providers use native constrained decoding where available). */
  jsonSchema: Record<string, unknown>;
  maxTokens: number;
}

/**
 * Minimal provider contract: return the model's raw JSON text.
 * Validation, retries and parsing live in `generateStructured`, so every provider
 * gets identical safety behaviour.
 */
export interface LlmProvider {
  readonly name: string;
  complete(req: CompletionRequest): Promise<string>;
}

export class LlmError extends Error {
  constructor(
    message: string,
    readonly kind: "refusal" | "invalid_output" | "provider",
  ) {
    super(message);
    this.name = "LlmError";
  }
}
