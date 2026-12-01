# Architecture proposal

Product: a cross-browser AI job-application agent. It answers one question per
application field: *what does this job need, what evidence do we hold about this
applicant, and how should that evidence be presented?* It is deliberately **not**
a field-autofill tool; answer quality, grounding and transparency come before the
number of fields filled.

## 1. Guiding decisions

| Decision | Choice | Why |
|---|---|---|
| Repo shape | pnpm monorepo | The extension, web app and tests share the same domain logic. |
| Shared logic | `packages/core` (pure TypeScript) | One implementation of classification, retrieval, grounding and form detection, used server-side (answers) and in-page (forms). Easy to unit test without a browser. |
| Extension | WXT (`apps/extension`) | Builds Chrome, Edge, Firefox and Safari bundles from one codebase using the standard `browser.*` WebExtension API. |
| Web app + API | Next.js App Router, TypeScript, Tailwind (`apps/web`) | Dashboard and the only place LLM keys exist. |
| Data | Supabase (Postgres + Auth + Storage), RLS on every table | Per the brief; row-level security makes "one user can only read their own career data" a database guarantee, not an app convention. |
| AI | Provider-independent `LlmProvider` interface; Anthropic and OpenAI-compatible adapters | Server-side only. The extension never sees a model key. |
| Extension ↔ API | Extension holds a Supabase user JWT, calls the web API with `Authorization: Bearer` | No shared secret in the extension; the API verifies the JWT and applies the user's RLS. |

## 2. How truthfulness is enforced (the core differentiator)

Prompts alone do not stop fabrication, so the guarantees are structural:

1. **Provenance tiers on every fact.** `verified` (confirmed by the user and backed
   by an uploaded supporting document), `user_provided` (entered or confirmed by
   the user), `ai_suggested` (extracted/suggested by AI, not yet accepted).
   Only `verified` and `user_provided` records are ever turned into *evidence*.
   An `ai_suggested` record cannot reach the answer engine.
2. **Retrieve before generate.** Open-ended questions are classified, then matched
   against evidence items. If retrieval is too weak the engine returns
   `needs_input` with specific questions for the user and **does not call the LLM**.
3. **The model must cite.** The LLM receives only the retrieved evidence items,
   each with an id, and must return `{answer, evidence_ids, missing_info}` as JSON.
   Cited ids are checked against what was supplied; unknown ids are rejected.
4. **Post-hoc grounding check.** Numbers, percentages, currency amounts, years and
   capitalised proper nouns in the answer must appear in the cited evidence (or in
   the question / job text). Anything unsupported is reported as `ungrounded_claims`;
   the answer is downgraded to low confidence and flagged in the UI.
5. **Confidence is computed, not self-reported.** It derives from retrieval
   strength, evidence provenance and the grounding result. The LLM's own
   confidence is ignored.
6. **Sensitive categories never auto-generate.** Work authorisation, salary,
   demographic/EEO, disability, veteran status, criminal record, and consent
   checkboxes are filled only from an explicit saved user answer; otherwise they
   are left blank and surfaced for the user.
7. **No auto-submit.** The extension has no code path that clicks a submit control.

## 3. Components

```
apps/
  web/            Next.js: auth, profile review, CV import, applications dashboard, REST API
  extension/      WXT: content script (scan/fill/overlay), background (API client), options
packages/
  core/           domain types (zod), evidence builder, question classifier, retriever,
                  answer engine + grounding, job posting extraction + requirement matching,
                  CV text -> profile extraction, form scan/fill, LLM provider adapters
supabase/
  migrations/     schema + RLS
docs/
```

### Data flow: "Scan & Fill"

```
Content script                       Web API (server)                    LLM
--------------                       ----------------                    ---
extractJobPosting(document)  ──┐
scanForm(document)           ──┼──►  POST /api/v1/analyze-job   ────────► structured job profile
                               │     POST /api/v1/answers       ────────► per-question JSON
                               │       1. load profile (RLS)
                               │       2. build evidence (verified + user_provided only)
                               │       3. classify questions
                               │       4. direct-fill / refuse-sensitive / retrieve
                               │       5. call LLM only for open-ended + sufficient evidence
                               │       6. grounding check, compute confidence
                               ◄──   answers[] with evidence refs, confidence, missing_info
Review panel (user edits/approves)
fillForm(approved answers)  → sets values, dispatches framework-compatible events
user submits the application themselves
POST /api/v1/applications (save: job, answers, status)
```

Only the **selected evidence items** (not the whole profile) and the question go to
the LLM. Structured fields (name, email, links) are filled from the profile
without any LLM call.

### Cross-browser strategy

* Shared code uses the `browser.*` namespace through WXT's polyfill; no Chrome-only API
  without a fallback.
* Chrome/Edge: MV3. Firefox: MV3 with an event-page background (`background.scripts`,
  not a service worker). Safari: built by WXT then converted with
  `xcrun safari-web-extension-converter` (macOS + Xcode only) — see
  `docs/SAFARI.md`.
* Host access uses `optional_host_permissions`; users grant per-site access instead
  of a blanket `<all_urls>` at install. Known ATS hosts are listed up front for
  one-click activation.
* Safari on iOS/iPadOS is out of scope initially.

## 4. Database schema

Authoritative SQL: `supabase/migrations/0001_init.sql`. Summary:

| Table | Purpose | Notes |
|---|---|---|
| `profiles` | one row per user: contact details, links, summary | PK = `auth.users.id` |
| `documents` | uploaded CVs, certificates, etc. | file in Storage bucket `documents`; `extracted_text` |
| `cv_versions` | named CV variants | points to a document |
| `experiences`, `education`, `skills`, `projects`, `achievements` | structured career records | each has `provenance` + optional `source_document_id` |
| `saved_answers` | reusable answers to common questions | `provenance` defaults `user_provided` |
| `user_preferences` | sensitive-field answers (work authorisation, salary, EEO) | only used when explicitly set |
| `jobs` | analysed job postings | structured `analysis` jsonb |
| `applications` | tracking: status, dates, URL, CV version | status enum Draft/Applied/Interview/Rejected/Offer |
| `application_answers` | each generated answer | evidence refs, confidence, status (draft/approved/edited/filled) |

RLS: every table has `user_id = auth.uid()` policies; Storage policies scope objects
to `{user_id}/…` paths. Account deletion cascades from `auth.users`. Data export is
an API route that serialises all of a user's rows.

## 5. Milestones

Each milestone leaves the repo building and tested.

| # | Milestone | Status |
|---|---|---|
| M0 | Architecture, schema, monorepo scaffolding | this PR |
| M1 | Core: provenance/evidence, question classifier, retriever, answer engine + grounding, LLM providers (tested with fake providers) | this PR |
| M2 | Core: form detection + autofill (tested on DOM fixtures) | this PR |
| M3 | Core: job extraction (JSON-LD + heuristics), requirement matching, CV text → profile | this PR |
| M4 | Web: auth, profile CRUD/review, CV upload + extraction, API routes | planned |
| M5 | Extension: scan, review panel, fill, save (Chrome build) | planned |
| M6 | Applications dashboard, saved answers, CV versions | planned |
| M7 | Firefox/Edge builds verified; Safari packaging verified on a Mac | planned |
| M8 | Embedding-based retrieval (pgvector), custom comboboxes, file upload fields | later |

## 6. Technical risks

| Risk | Impact | Mitigation |
|---|---|---|
| ATS forms use custom widgets (React-Select, Workday comboboxes, shadow DOM, iframes) | Fields not detected or filled | Native controls first; scanner reports `unsupported` fields instead of guessing; open shadow roots traversed; `all_frames` content scripts; per-ATS adapters added from real pages. |
| Frameworks ignore programmatic `.value =` | Filled values vanish on re-render | Use native value setters + `input`/`change`/`blur` events; verify value after fill and report failures. |
| LLM invents details | Misrepresentation of applicant | Section 2: evidence-only context, citation check, grounding check, computed confidence, refuse-on-weak-evidence. Prompt text is not the only defence. |
| Prompt injection from job pages | A malicious posting steers the model | Job text is passed as quoted data in a separate delimited block; the model has no tools; output is schema-validated and grounded; nothing auto-submits. |
| Privacy of career data | Sensitive PII leaves device | Send only selected evidence; RLS; no passwords stored; deletion + export; keys server-side only; request logs exclude bodies. |
| Safari differences / distribution | Slower reach | Shared code, MV3 where supported, documented converter flow; macOS Safari first; requires Apple Developer account. Cannot be verified in CI on Linux. |
| Extension store review | Launch delay | Minimal permissions, clear privacy policy, optional host permissions. |
| Auth in an extension | Token leakage | Short-lived JWT, stored in extension local storage, API verifies it and enforces RLS per user. |
| LLM cost/latency | Slow Scan & Fill | Deterministic fills skip the LLM; one batched call per application; streaming and caching later. |
| Lexical retrieval misses paraphrases | `needs_input` shown when evidence exists | Synonym expansion per question type now; embeddings in M8. Errors fail safe (ask the user). |

## 7. What is verified vs. not (kept current in the README)

Core logic is covered by automated tests using fake LLM providers and DOM fixtures.
Anything requiring a live Supabase project, a real LLM key, a store-installed
extension, or Safari/Xcode is **not** exercised by CI and is marked as such.
