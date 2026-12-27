/**
 * Entry point for code that runs inside web pages (the browser extension's content script).
 * Deliberately excludes the LLM adapters and answer engine: model access is server-side only.
 */
export * from "./form/index";
export { mustAnswerYourself } from "./classify";
export { countWords, parseWordLimit } from "./limits";
export { extractJobPosting, htmlToText, elementText, type JobPosting } from "./job-page";
export type { AnswerResult, FormQuestion, EvidenceRef } from "./answer";
export type { JobProfile, RequirementMatch } from "./job";
export type { Confidence, Provenance } from "./types";
