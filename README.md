# Job Application Agent

A cross-browser AI assistant that helps you complete job applications **truthfully**. It
doesn't just fill fields. For each question it asks: *what does this application need, what
evidence do we hold about you, and how should that evidence be presented?* Every generated
answer shows its sources, and the assistant never submits an application.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the architecture, data model, milestones and risks.

## How it avoids making things up

* **Provenance:** every profile fact is `verified`, `user_provided` or `ai_suggested`. AI-extracted
  CV data stays `ai_suggested` and is **excluded from all answers** until you confirm it.
* **Retrieve, then write:** if your profile has no evidence for a question the assistant asks you; it
  does not call the model to improvise.
* **Cited and checked:** the model must cite the evidence items it used; numbers, dates, employers
  and tool names in its answer are checked against that evidence, and anything unsupported is flagged.
* **Confidence is computed**, not self-reported by the model.
* **Sensitive questions** (work authorisation, salary, diversity, criminal record, consent boxes)
  are filled only from answers you explicitly saved, and consent boxes are never ticked.
* **No auto-submit:** there is no code path that clicks submit/next. A test asserts it.

## Layout

| Path | What |
|---|---|
| `packages/core` | Pure TypeScript domain logic (classifier, retrieval, grounding, answer engine, job/CV analysis, form scan/fill, LLM adapters) |
| `apps/web` | Next.js dashboard + API (the only place model keys exist) |
| `apps/extension` | WXT extension: Chrome, Edge, Firefox, Safari builds from one codebase |
| `supabase/migrations` | Postgres schema with row-level security |
| `docs` | Architecture and Safari packaging |

## Run it

```bash
pnpm install
pnpm test          # all unit/integration tests
pnpm typecheck
```

**Web app** (needs a Supabase project and an LLM key):

1. Create a Supabase project and run `supabase/migrations/0001_init.sql` (SQL editor or `supabase db push`).
2. `cp apps/web/.env.example apps/web/.env.local` and fill it in.
3. `pnpm --filter @jobagent/web dev`

**Extension**:

1. `cp apps/extension/.env.example apps/extension/.env` and fill it in (web app origin, Supabase URL + public anon key).
2. `pnpm --filter @jobagent/extension build` (or `build:firefox`, `build:edge`, `build:safari`), then load `apps/extension/.output/<browser>-mv3` as an unpacked extension.
3. In the web app open **Extension → Connect browser extension**.
4. Open a job application and click the toolbar button → **Open assistant on this page**.

AI provider is chosen by env: `AI_PROVIDER=anthropic` (default model `claude-opus-5-5`, override with `AI_MODEL`) or
`AI_PROVIDER=openai` for any OpenAI-compatible endpoint.

## Try the web app with no accounts or keys (demo mode)

```bash
pnpm install
DEMO_MODE=1 pnpm --filter @jobagent/web dev      # or: build, then DEMO_MODE=1 ... start
```

Open http://localhost:3000. Demo mode swaps Supabase for an in-memory stand-in seeded with a **fictional**
applicant, so every page and every API route (apart from the AI ones) works: applications and status changes,
profile review (“Looks right” / “Confirm all”), editing records, settings, data export. A banner on every page says
it is a demo, and “Reset sample data” restores the seed. AI features (answer generation, job analysis, CV
extraction) are **off** in demo mode and return a clear message; add a model key to use them. It is
off unless `DEMO_MODE=1` is set exactly.

### Screenshots

| | |
|---|---|
| ![Landing page](docs/screenshots/landing.png) | ![Applications dashboard](docs/screenshots/dashboard.png) |
| ![Profile review](docs/screenshots/profile.png) | ![Dashboard on a phone](docs/screenshots/mobile-dashboard.png) |

The extension panel (the real built script on a sample application form). **The API replies in these two
shots are canned**, because no model or backend was connected; the filling and review behaviour is the real code:

| Review before filling | After “Fill application” |
|---|---|
| ![Panel: review](docs/screenshots/extension-panel-review.png) | ![Panel: filled](docs/screenshots/extension-panel-filled.png) |

The product name “Jobwise” is a placeholder: change `APP_NAME` in `apps/web/src/lib/brand.ts`.

## What is and isn't verified

Verified by automated tests (148 passing): classification, evidence/provenance filtering, retrieval,
grounding, the answer engine (with a scripted fake model), CV-extraction hallucination filtering, job
extraction, form detection/fill/validation on DOM fixtures, the database schema + row-level security
(in an in-process Postgres with Supabase stubs), session/token handling, the assistant's review flow,
and the real built extension bundles (minimal permissions, no SDK/keys shipped, injected script mounts).

**Not verified** (no credentials, browsers or Mac available in the build environment):

* Any call to a real LLM. The Anthropic adapter type-checks against the SDK, but has not been run; the
  OpenAI-compatible adapter has not been run either. Answer *quality* is therefore untested.
* A live Supabase project: real auth and storage. The API routes are exercised end to end only against the in-memory demo store.
* Loading the extension in Chrome/Edge/Firefox/Safari, or filling a real ATS (Greenhouse, Lever, Workday…).
  Real pages will expose cases the fixtures don't.
* PDF/DOCX text extraction on real-world CVs. PDF text extraction is tested on a hand-built PDF; DOCX is not tested.
* Safari conversion/signing (see [docs/SAFARI.md](docs/SAFARI.md)).

**Known gaps:** custom dropdowns (React-Select, Workday), file-upload fields, rich-text editors and
cross-origin iframes are detected but not filled; scanned PDFs need OCR; no rate limiting beyond input
size caps; CV-version management UI and answer-history view are not built; retrieval is lexical
(embeddings are planned) so paraphrased evidence may be missed. In that case the assistant asks you
rather than guessing.

## What leaves your browser

When you press *Generate answers*: the field labels and options on the page, the job description text,
and your sign-in token go to the web API. The API sends the model only the question, the job summary, and the
few evidence items retrieved for that question. Contact fields and sensitive answers are filled locally
from your profile without being sent to a model. Passwords from application sites are never read or stored.
