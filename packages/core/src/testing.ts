import type { CompletionRequest, LlmProvider } from "./llm/types.js";

/** Scripted provider for tests. Each call consumes the next response (string or function). */
export class FakeLlm implements LlmProvider {
  readonly name = "fake";
  calls: CompletionRequest[] = [];
  constructor(private script: Array<string | object | ((req: CompletionRequest) => string | object)>) {}

  async complete(req: CompletionRequest): Promise<string> {
    this.calls.push(req);
    const next = this.script.shift();
    if (next === undefined) throw new Error("FakeLlm: no scripted response left");
    const value = typeof next === "function" ? next(req) : next;
    return typeof value === "string" ? value : JSON.stringify(value);
  }
}
