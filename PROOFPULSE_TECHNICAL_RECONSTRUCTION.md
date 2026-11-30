# ProofPulse — Technical Reconstruction

**Audit date:** 2026-11-22
**Scope:** Repository at `C:\Users\Enoch Abolude\Desktop\proofpulsev2` (web app, shared library, tests, docs) plus the nested `mobile/` project.
**Mode:** Read-only. No application code, configuration, dependency, or external service was modified. No live provider calls were made during this audit.
**Purpose:** Produce an evidence-based reconstruction for a 7-day LinkedIn technical series.

---

## Evidence labeling

Every material claim in this document is tagged:

- **[Fact]** — directly observable in source code, configuration, tests, or command output captured during this audit.
- **[Inference]** — a reasoned conclusion drawn from code structure or documented intent, but not directly proven by execution.
- **[Unknown]** — cannot be established from the available repository evidence.

Line references use the form `path/to/file.ts:123`. Where a behavior spans a block, a range is given.

**What this audit did not do:** it did not run the live analysis path (that requires `GEMINI_API_KEY` and real network calls), did not inspect `.env` values, and did not reconstruct development chronology beyond what Git records.

---

## 1. Executive Summary

ProofPulse is a Next.js web application that takes a pasted claim or a single screenshot, streams a three-stage AI analysis over NDJSON, and renders a source-linked "evidence brief" with one of four plain-language verdicts. A separate Expo/React Native client in `mobile/` targets the same API. **[Fact]**

**Core architecture**

- One POST endpoint, `app/api/analyze/route.ts`, runs claim extraction → evidence retrieval → evidence assessment and streams stage events plus a final report. **[Fact]** (`app/api/analyze/route.ts:233-325`)
- One model family does all three stages: the default is `gemma-4-26b-a4b-it` via the `@google/genai` SDK against the Gemini API. **[Fact]** (`lib/constants.ts:107`, `lib/ai/gemma.ts`)
- Retrieval defaults to Gemini API Google Search grounding; a Tavily adapter is optional. **[Fact]** (`lib/config.ts:13-31`, `lib/retrieval/index.ts`, `lib/retrieval/tavily.ts`)
- This is **not** a multi-agent system. There are three sequential prompt stages and deterministic TypeScript post-processing, not autonomous agents. **[Fact]** (`lib/analysis/*`, `lib/ai/prompts.ts`)

**What is genuinely strong**

- Server-owned provenance: the model may only reference opaque source IDs (`s1`…`sN`), never URLs; URLs and publishers come from the retrieval record. **[Fact]** (`lib/analysis/assess-evidence.ts`, `lib/analysis/build-report.ts`)
- Deterministic verification layer with named issue codes for invented quotes, unknown sources, duplicate sources, verdict conflicts, overclaims, untraceable numbers, and unacknowledged conflicts. **[Fact]** (`lib/analysis/validate-report.ts`)
- Verdict reconciliation independent of the model's proposal. **[Fact]** (`lib/analysis/build-report.ts:55-80`)
- SSRF-hardened source verification with manual redirect revalidation, private-address blocking, size caps, timeouts, and best-effort robots checks. **[Fact]** (`lib/retrieval/verify-source.ts`, `lib/validation.ts`)
- A deterministic no-sources path that never calls the model. **[Fact]** (`lib/analysis/build-report.ts:341`, `app/api/analyze/route.ts:260-270`)
- Demo mode returns fixed fixtures with no model or search call. **[Fact]** (`lib/demo.ts`, `app/api/analyze/route.ts:192-209`)

**Where the system is weaker than its own documentation**

1. **README contradiction (material):** `README.md:204` states "The server never fetches the retrieved URLs." The implementation does fetch them when `SOURCE_VERIFICATION` is not `off`, and verification is on by default. **[Fact]** (`lib/config.ts:30`, `lib/retrieval/verify-source.ts:52`, `lib/constants.ts:52`)
2. **README MIME claim:** `README.md:126` says the server "verifies magic bytes and… ignores the declared MIME type." The route first rejects any declared type outside the accepted list, then sniffs bytes. **[Fact]** (`app/api/analyze/route.ts:124`, `:139`)
3. **A verdict can rest on sources that were never opened.** `isDecisive()` excludes only `inaccessible`; `unverified` and `not_checked` sources count toward the verdict. **[Fact]** (`lib/analysis/build-report.ts:47-49`)
4. **Client/server timeout mismatch:** the web client aborts at 300 s while the server permits 400 s. **[Fact]** (`components/proofpulse-app.tsx:37`, `app/api/analyze/route.ts:27`)
5. **Mobile duplicates shared logic with drift** (limitations cap 4 vs 6; search timeout 120 s vs 180 s) and validates reports structurally rather than with Zod. **[Fact]** (`mobile/src/shared/constants.ts:26`, `:44`; server `lib/constants.ts:27`, `:99`; `mobile/src/services/api.ts`)

**Build health at audit time**

- `npm run typecheck`: passes. **[Fact]**
- `npm test`: 68 tests pass in 5 test files. **[Fact]**
- `npm run lint`: 9 problems (8 errors, 1 warning), all in `mobile/`. Root lint includes mobile files because the root TypeScript/ESLint scope covers them. **[Fact]**
- Root is **not** a Git repository; `mobile/` has one commit ("Initial commit") plus 17 modified files. Therefore development chronology cannot be reconstructed. **[Fact]**

---

## 2. Product Overview

### 2.1 Problem and promise

ProofPulse is positioned as an evidence-first claim checker: rather than returning a number, it returns a short brief with supporting/contradicting sources, quotes, verification labels, and a plain-language verdict. **[Fact]** (`README.md:5-14`, `design (4).md`)

The product deliberately refuses a numeric confidence score. The four internal verdicts are `Supported`, `Contradicted`, `Mixed evidence`, and `Insufficient evidence`; the user-facing labels are `Likely True`, `Likely False`, `Partly True / Conflicting Evidence`, and `Not Enough Evidence`. **[Fact]** (`lib/types.ts`, `lib/assessment-display.ts`)

> **Accuracy caveat:** ProofPulse does not claim to guarantee factual accuracy. The verdict is bounded by retrieved sources, one search pass, and automated consistency checks. This report must not be read as asserting otherwise.

### 2.2 Primary user and use case

**[Inference]** The design targets a general reader who wants a quick, sourced second opinion on a viral or forwarded claim, using either text or a screenshot. The UI microcopy, privacy notice, and screenshot-specific extraction path support this reading. The exact target persona is not documented in code.

### 2.3 Inputs and limits

| Input | Limit | Evidence |
|---|---|---|
| Text claim | 2,000 characters (trimmed) | `lib/constants.ts:5` |
| Image | One JPEG/PNG/WebP up to 8 MB | `lib/constants.ts:8-17` |
| Mixed text + image | Rejected | `app/api/analyze/route.ts` parse logic |
| Sources per report | 10 | `lib/constants.ts:20` |
| Evidence items | 12 | `lib/constants.ts:21` |

### 2.4 Explicit non-goals (documented)

From `prd (8).md` and the codebase: no accounts, no authentication, no saved history, no database, no payments, no systematic literature review, and no print-friendly report (P1 item not implemented). **[Fact]** (`prd (8).md`; absence of any DB/ORM/auth dependency in `package.json`)

---

## 3. Complete Architecture

### 3.1 Layers

| Layer | Responsibility | Key files |
|---|---|---|
| App shell | Page, metadata, global styles, forced dynamic rendering | `app/page.tsx`, `app/layout.tsx`, `app/globals.css` |
| API route | Parse/validate input, rate limit, orchestrate stages, stream NDJSON | `app/api/analyze/route.ts` |
| Analysis | Claim extraction, assessment, validation, report assembly | `lib/analysis/*` |
| AI access | GenAI client, timeouts, retries, prompts, JSON parsing | `lib/ai/*` |
| Retrieval | Provider adapters, normalization, source verification | `lib/retrieval/*` |
| Domain/shared | Types, constants, validation, errors, formatting, demo fixtures | `lib/*.ts` |
| Web UI | State machine, streaming reader, report rendering | `components/*` |
| Mobile client | Expo app consuming the same endpoint | `mobile/src/*` |
| Tests | Unit/integration-style tests with mocked providers | `tests/*` |

### 3.2 Request lifecycle

1. Client POSTs `multipart/form-data` (text and/or image, optional sample kind). **[Fact]**
2. Route parses content length, selects exactly one input, enforces lengths and image type/size. **[Fact]** (`app/api/analyze/route.ts:59-155`)
3. Rate limit check (8 requests / 10 min per client key). **[Fact]** (`app/api/analyze/route.ts:161-178`, `lib/rate-limit.ts`)
4. If no API key: demo path returns a fixture. If live and `sample` supplied: rejected. **[Fact]** (`app/api/analyze/route.ts:192-219`)
5. NDJSON stream begins with headers `Content-Type: application/x-ndjson` and `Cache-Control: no-store`. **[Fact]** (`app/api/analyze/route.ts:327-333`)
6. Stage `extracting` → `extractClaim`. **[Fact]**
7. Stage `retrieving` → `retrieveEvidence`. **[Fact]**
8. If zero sources: deterministic `Insufficient evidence` report, no assessment call. **[Fact]**
9. Stage `assessing` → `assessEvidence` → `buildLiveReport`. **[Fact]**
10. Server validates the final report with `reportSchema`; emits `result` or a sanitized `error` event. **[Fact]** (`app/api/analyze/route.ts:287-315`)

### 3.3 Stream contract

Events observed in source: `stage`, `result`, `error`, with stages `extracting`, `retrieving`, `assessing`. **[Fact]** (`lib/types.ts`, `app/api/analyze/route.ts:233-325`)

**[Inference]** The client depends on event ordering but treats unknown events defensively; the web reader parses line-by-line and validates the final `report`.

### 3.4 Deployment assumptions

- Node.js runtime, not Edge. **[Fact]** (`app/api/analyze/route.ts:24`)
- `maxDuration = 400` seconds. **[Fact]** (`app/api/analyze/route.ts:27`)
- No persistence layer is required for correctness. **[Fact]** (no DB dependency or client)
- `next.config.ts` includes a development-only `allowedDevOrigins` entry for an ngrok host; this is not a production deployment configuration. **[Fact]** (`next.config.ts`)

---

## 4. User Journey

### 4.1 Web flow

1. **Landing/input.** The user sees a calm input workspace with two tabs (text, screenshot), a character counter, a privacy notice, and a primary action. Tabs implement roving tabindex and arrow-key navigation. **[Fact]** (`components/input-panel.tsx`)
2. **Submission.** Client-side checks reject empty input, oversized text, unsupported image type, and images over 8 MB before upload. **[Fact]** (`components/proofpulse-app.tsx:230-260`)
3. **Progress.** Three real stages are displayed; the UI does not fake completion. **[Fact]** (`components/analysis-progress.tsx`)
4. **Result.** Report view shows: claim, subclaims (if any), verdict, summary, supporting evidence, contradicting/contextual evidence, search queries (collapsible), unknowns, limitations, methodology, trust checks, and copy/reset actions. **[Fact]** (`components/report-view.tsx`, `components/evidence-card.tsx`)
5. **Demo fallback.** If the server has no API key, the response is a sample report and the UI shows the exact label `Sample report — not a live analysis`. **[Fact]** (`lib/demo.ts`, `README.md:46`, `components/report-view.tsx`)

### 4.2 Accessibility behaviors implemented

- Real tablist with arrow-key navigation. **[Fact]** (`components/input-panel.tsx`)
- Error messages use `role="alert"`. **[Fact]**
- Report heading receives focus when results arrive; reset returns focus to input. **[Fact]** (`components/proofpulse-app.tsx`)
- Relationship/verification meaning conveyed with text and icons, not color alone. **[Fact]** (`components/evidence-card.tsx`)
- External links announce that they open in a new tab. **[Fact]** (`components/evidence-card.tsx`)
- `prefers-reduced-motion` disables report animation and smooth scrolling. **[Fact]** (`app/globals.css`, `components/proofpulse-app.tsx`)

**Partial implementation (documentation overstates it):** `README.md:219` says the progress list "announces real stages through `aria-live`." The live region wraps a static heading; the step list sits outside it. Stage changes are therefore not fully announced by the current markup. **[Fact]** (`components/analysis-progress.tsx`)

### 4.3 Mobile flow

- `HomeScreen` accepts text or image, shows a demo banner when `EXPO_PUBLIC_DEMO_MODE` is set, calls the API over XHR, and navigates to `ReportScreen`. **[Fact]** (`mobile/src/screens/HomeScreen.tsx`, `mobile/src/services/api.ts`, `mobile/src/hooks/useAnalysis.ts`)
- `ReportScreen` renders a sample banner, verdict badge, summary, evidence groups, collapsible queries, and copy action. Its banner wording differs from the exact web sample label. **[Fact]** (`mobile/src/screens/ReportScreen.tsx`)
- Image picker accepts JPEG/PNG/WebP only and rejects HEIC/HEIF, despite the API service containing HEIC/HEIF MIME mappings. **[Fact]** (`mobile/src/hooks/useImagePicker.ts`, `mobile/src/services/api.ts`)

---

## 5. AI and Claim Investigation Pipeline

### 5.1 Stage 1 — Claim extraction

- Text path: a prompt normalizes the submission into a single checkable claim. **[Fact]** (`lib/analysis/extract-claim.ts`, `lib/ai/prompts.ts`)
- Image path: the image is sent for transcription/extraction; the declared MIME is checked first, then magic bytes are sniffed. **[Fact]** (`app/api/analyze/route.ts:119-145`)
- Rejects `NO_CHECKABLE_CLAIM` and claims shorter than 8 characters. **[Fact]** (`lib/analysis/extract-claim.ts`)
- Timeout: 45 s. **[Fact]** (`lib/constants.ts:90`)
- Output is cleaned into plain text: fences removed, labels stripped, quotes trimmed, whitespace collapsed, length capped. **[Fact]** (`lib/validation.ts` `normalizeExtractedClaim`)

### 5.2 Stage 2 — Retrieval

- Default: Gemini API Google Search grounding via `tools: [{ googleSearch: {} }]`. **[Fact]** (`lib/ai/gemma.ts:164`)
- Optional: Tavily search adapter (10 results, dates when available). **[Fact]** (`lib/retrieval/tavily.ts`)
- Timeout: 180 s server-side. **[Fact]** (`lib/constants.ts:99`)
- Grounding results typically lack publication dates; Tavily can supply them. **[Fact]** (`README.md` limitations; `lib/retrieval/gemini-grounding.ts`)
- Sources are normalized to `s1`…`sN`, deduplicated by exact URL, capped at 10, and start as `unverified`. **[Fact]** (`lib/retrieval/types.ts`, `lib/constants.ts:20`)
- Optional post-retrieval verification fetches pages with SSRF guards. **[Fact]** (`lib/retrieval/verify-source.ts`)

### 5.3 Stage 3 — Evidence assessment

- The model receives server-owned source views (ID, title, publisher, URL, excerpt) and must map evidence to IDs. **[Fact]** (`lib/analysis/assess-evidence.ts`)
- Output is JSON-mode (`responseMimeType: "application/json"`), temperature 0.2. **[Fact]** (`lib/ai/gemma.ts:159-167`)
- Prompt rules include: no numeric confidence, verbatim quotes, acknowledge conflicts, do not invent sources. **[Fact]** (`lib/ai/prompts.ts`)
- One format repair if the first response is not parseable JSON; the repair is shape-only. **[Fact]** (`lib/analysis/assess-evidence.ts:129-142`)
- One bounded consistency-correction pass (`MAX_CORRECTION_PASSES = 1`). **[Fact]** (`lib/constants.ts:38`, `lib/analysis/assess-evidence.ts:148-175`)
- The corrected answer is kept only if it has fewer deterministic issues; an unparseable correction is discarded. **[Fact]** (`lib/analysis/assess-evidence.ts:150-175`)

### 5.4 Provider behavior and failure handling

- Retries: up to 3 attempts for 429/5xx. **[Fact]** (`lib/ai/gemma.ts`)
- Timeouts use abort signals. **[Fact]** (`lib/ai/gemma.ts`)
- Errors are mapped to typed `AnalyzeError` codes with retryability metadata. **[Fact]** (`lib/errors.ts`)
- Streaming errors are sanitized before emission; raw provider messages are not forwarded. **[Fact]** (`app/api/analyze/route.ts:304-315`)

### 5.5 What "multi-agent" would mean here

There is no planner/executor split, no tool-using agents, no inter-agent messages, and no independent judge model. The stages are fixed prompts executed sequentially by one model. Calling this a "multi-agent architecture" would be inaccurate. **[Fact]**

---

## 6. Evidence Retrieval and Source Evaluation

### 6.1 Retrieval providers

| Provider | Default | Dates | Briefing | Notes |
|---|---|---|---|---|
| `gemini-grounding` | Yes | Usually none | Yes | Uses Google Search grounding; links may be provider redirects |
| `tavily` | No | Sometimes | No | Optional adapter; not exercised end-to-end per README |

**[Fact]** (`lib/config.ts:13-31`, `lib/constants.ts:109`, `README.md` limitations)

Provider selection is validated: an unrecognized `SEARCH_PROVIDER` falls back to `gemini-grounding`. **[Fact]** (`lib/config.ts:19-23`)

### 6.2 Source verification (server-side page check)

When enabled (default), the server attempts to fetch each source URL. **[Fact]** (`lib/config.ts:30`, `lib/constants.ts:52`)

- Only absolute `http(s)` URLs without embedded credentials are eligible. **[Fact]** (`lib/validation.ts`)
- Private, loopback, link-local, and blocked hostnames are rejected; the public-suffix list includes `com.ng`. **[Fact]** (`lib/validation.ts` `isBlockedHostname`)
- Redirects are followed manually, each hop revalidated; max 3 hops. **[Fact]** (`lib/constants.ts` `MAX_REDIRECT_HOPS`, `lib/retrieval/verify-source.ts`)
- HTML read is capped at 200 KB; per-fetch timeout 6 s; total verification budget 20 s. **[Fact]** (`lib/constants.ts`, `lib/retrieval/verify-source.ts`)
- robots.txt is checked best-effort. **[Fact]** (`lib/retrieval/robots.ts`)
- Verification never throws; failures degrade to a recorded status. **[Fact]** (`lib/retrieval/verify-source.ts`)

**Status vocabulary:** `unverified`, `not_checked`, `link_checked`, `content_verified`, `inaccessible`. **[Fact]** (`lib/types.ts`)

### 6.3 Quote and claim checks

- Model quotes are matched against retrieved excerpts/page text; unmatched quotes are downgraded or dropped with an issue code. **[Fact]** (`lib/analysis/validate-report.ts`, `lib/analysis/build-report.ts` `quoteFor`)
- Numeric claims must be traceable to source text; untraceable numbers raise `numeric_untraceable`. **[Fact]** (`lib/analysis/validate-report.ts`)
- Subclaims must be supported by the model's own evidence mapping; unsupported subclaims are dropped. **[Fact]** (`lib/analysis/validate-report.ts`)
- Conflicts must be acknowledged when both support and contradiction exist. **[Fact]** (`lib/analysis/validate-report.ts` `conflict_not_acknowledged`)
- Independent publisher count is computed server-side. **[Fact]** (`lib/analysis/build-report.ts`)

### 6.4 Credibility ranking

There is no domain-authority score, no source-quality tiering, and no recency weighting beyond whatever the provider returns. The system relies on source diversity, verification status, quote matching, and explicit limitations text. **[Fact]** (absence of scoring code in `lib/retrieval/*` and `lib/analysis/*`)

---

## 7. Citation System

### 7.1 Server-owned provenance

- The model sees sources as opaque IDs and may only cite those IDs. **[Fact]** (`lib/analysis/prompts.ts`, `lib/analysis/assess-evidence.ts`)
- URLs, publishers, and dates are attached by the server from the retrieval record, not accepted from model output. **[Fact]** (`lib/analysis/build-report.ts` source mapping)
- Unknown or duplicate source IDs raise `unknown_source` / `duplicate_source`. **[Fact]** (`lib/analysis/validate-report.ts`)

### 7.2 Citation display

- Evidence cards show relationship (supports/contradicts/context), verification status, publisher, and excerpt provenance. **[Fact]** (`components/evidence-card.tsx`)
- Quote provenance distinguishes page-verified text from snippet-only text. **[Fact]** (`lib/analysis/build-report.ts` `quoteFor`, `lib/types.ts` `QuoteKind`)
- Redirect hosts (e.g., `vertexaisearch.cloud.google.com`) are never used as the visible publisher; a publisher fallback is applied. **[Fact]** (`lib/constants.ts:44`, `lib/format.ts`, `lib/retrieval/types.ts`)
- External links open in a new tab with `rel="noopener noreferrer"`. **[Fact]** (`components/evidence-card.tsx`)

### 7.3 Copied report text

- `buildReportText` produces plain-text citations and includes the sample label and disclaimers for demo reports. **[Fact]** (`lib/report-text.ts`)
- The copied verdict uses the plain-language label, not the internal enum. **[Fact]** (`tests/assessment-display.test.ts`)

### 7.4 Mobile citation parity

- Mobile renders the same evidence structure but its shared modules are copies, not imports from the web app. **[Fact]** (`mobile/src/shared/*`)
- The mobile sample banner wording differs from the exact web label. **[Fact]** (`mobile/src/screens/ReportScreen.tsx`)

---

## 8. Verdict and Assessment Logic

### 8.1 The four verdicts

| Internal | User-facing | Meaning |
|---|---|---|
| `Supported` | Likely True | Decisive sources support and none contradict |
| `Contradicted` | Likely False | Decisive sources contradict and none support |
| `Mixed evidence` | Partly True / Conflicting Evidence | Both support and contradiction exist |
| `Insufficient evidence` | Not Enough Evidence | No usable evidence, or no decisive source |

**[Fact]** (`lib/types.ts`, `lib/assessment-display.ts`)

### 8.2 Deterministic reconciliation

`reconcileAssessment(proposed, items)` overrides the model when the mapped evidence does not justify the proposal:

- No decisive items → `Insufficient evidence`.
- Proposed `Supported` with zero supports → `Insufficient evidence`.
- Proposed `Supported` with any contradiction → `Mixed evidence`.
- Proposed `Contradicted` with zero contradictions → `Insufficient evidence`.
- Proposed `Contradicted` with any support → `Mixed evidence`.

**[Fact]** (`lib/analysis/build-report.ts:55-80`)

### 8.3 The "decisive" rule and its gap

`isDecisive()` returns true for everything except `inaccessible`. Therefore `unverified` (never fetched) and `not_checked` sources can carry a verdict. **[Fact]** (`lib/analysis/build-report.ts:47-49`)

**[Inference]** This is a deliberate recall-over-precision tradeoff: verification is best-effort, and requiring `content_verified` would frequently produce "Not Enough Evidence" when robots.txt or paywalls block fetching. The cost is that a snippet-level source can support a confident-sounding label. This must be described honestly in public content.

### 8.4 Qualification and downgrades

- `qualifyVerdict()` downgrades verdicts when evidence is thin or verification is weak. **[Fact]** (`lib/analysis/build-report.ts:210`)
- A verification limitation is added to the report when sources were not content-verified. **[Fact]** (`lib/analysis/build-report.ts:291` area)
- A report with zero sources is built deterministically as `Insufficient evidence` without a model call. **[Fact]** (`lib/analysis/build-report.ts:341`, `app/api/analyze/route.ts:260-270`)

### 8.5 No numeric confidence

No probability, score, or percentage is produced or displayed. The validator strips confidence-like fields if a model emits them. **[Fact]** (`lib/analysis/validate-report.ts`, `README.md:118`)

### 8.6 Validator issue codes

Observed codes include: `unknown_source`, `duplicate_source`, `verdict_conflict`, `unverified_basis`, `overclaim_language`, `numeric_untraceable`, `verdict_summary_conflict`, `conflict_not_acknowledged`, `invented_quote`, `unsupported_subclaim`. **[Fact]** (`lib/analysis/validate-report.ts`)

---

## 9. Database and Data Flow

### 9.1 Persistence

There is no database, ORM, file store, or cache of reports. Each request is analyzed in memory and discarded. **[Fact]** (no DB/ORM dependencies in `package.json`; no persistence calls in `app/api/analyze/route.ts`)

### 9.2 In-memory rate limiter

- Map keyed by client key; 8 requests per 10 minutes; cleanup when the map grows large. **[Fact]** (`lib/rate-limit.ts`, `lib/constants.ts:104-105`)
- Client key is derived from `x-forwarded-for`, then `x-real-ip`, then `"anonymous"`. **[Fact]** (`app/api/analyze/route.ts:53-57`)
- This is per-instance and spoofable at the header level; it is abuse friction, not a distributed limiter. **[Fact]** (`README.md` acknowledges this)

### 9.3 Data leaving the server

- Claim text or image goes to the configured AI provider. **[Fact]** (`README.md`, `lib/ai/gemma.ts`)
- Retrieval queries go to the configured search provider. **[Fact]** (`lib/retrieval/*`)
- When verification is on, the server fetches third-party source URLs. **[Fact]** (`lib/retrieval/verify-source.ts`)
- Logs contain request ID, stage, duration, error code, and source count — not claim text, image data, or keys. **[Fact]** (`app/api/analyze/route.ts:293-303`)

### 9.4 Report object flow

1. Raw model analysis → `modelAnalysisSchema`. **[Fact]** (`lib/analysis/report-schema.ts`)
2. Validator produces issues/corrections. **[Fact]** (`lib/analysis/validate-report.ts`)
3. Builder maps server sources, labels quotes, dedupes, caps, reconciles, qualifies. **[Fact]** (`lib/analysis/build-report.ts`)
4. `reportSchema` validates the final payload. **[Fact]** (`app/api/analyze/route.ts:287`)
5. Web client re-validates with the same `reportSchema`. **[Fact]** (`components/proofpulse-app.tsx:146`, `:351`)
6. Mobile client performs a structural check, not Zod. **[Fact]** (`mobile/src/services/api.ts`)

---

## 10. Security and Reliability

### 10.1 Secrets

- Keys are read only from server-side environment variables: `GEMINI_API_KEY`, `SEARCH_API_KEY` (names verified in `.env.example`; values not read). **[Fact]**
- No key is exposed to the client bundle. **[Fact]** (only `lib/config.ts` and server route import config)
- `GEMMA_MODEL`, `SEARCH_PROVIDER`, and `SOURCE_VERIFICATION` are the other server configuration variables. **[Fact]** (`lib/config.ts`, `.env.example`)

### 10.2 SSRF defenses

- Scheme allowlist (`http`/`https`), no embedded credentials. **[Fact]** (`lib/validation.ts`)
- Private/loopback/link-local IP detection for IPv4 and IPv6. **[Fact]** (`lib/validation.ts`)
- Manual redirect following with revalidation of every hop. **[Fact]** (`lib/retrieval/verify-source.ts`)
- **Gap:** hostname checks operate without DNS resolution, so a public hostname resolving to a private address is not blocked at resolution time. **[Inference]** (no resolver call in `lib/validation.ts`)
- **Gap:** the robots.txt fetch uses `redirect: "follow"` rather than the manual hop guard used for page fetches. **[Fact]** (`lib/retrieval/robots.ts`)

### 10.3 Prompt-injection and output safety

- Prompts instruct the model to treat retrieved content as untrusted and ignore embedded instructions. **[Fact]** (`lib/ai/prompts.ts`)
- Model text is rendered as React text, never HTML. **[Fact]** (`components/report-view.tsx`, `components/evidence-card.tsx`)
- The model cannot introduce URLs; only server-mapped source IDs become links. **[Fact]** (`lib/analysis/assess-evidence.ts`)

### 10.4 Error handling

- Centralized `AnalyzeError` with stable codes and retryability. **[Fact]** (`lib/errors.ts`)
- Client-facing errors are sanitized payloads. **[Fact]** (`app/api/analyze/route.ts:304-315`)
- Non-JSON model output gets one shape-only repair, then fails cleanly. **[Fact]** (`lib/analysis/assess-evidence.ts:129-142`)

### 10.5 Reliability characteristics

- Provider retries for 429/5xx; timeouts per stage. **[Fact]** (`lib/ai/gemma.ts`)
- Verification is parallelized and never fatal. **[Fact]** (`lib/retrieval/verify-source.ts`)
- No-sources path cannot fail on model output. **[Fact]** (`lib/analysis/build-report.ts:341`)
- **Client/server budget mismatch:** web aborts at 300 s; server allows 400 s. A slow-but-valid server run can be aborted client-side. **[Fact]** (`components/proofpulse-app.tsx:37`, `app/api/analyze/route.ts:27`)
- **Live path not covered by automated tests.** **[Fact]** (`README.md` test note; `tests/*` use mocked providers)

---

## 11. Engineering Decisions

The table separates decisions that are documented from those inferred from code. Rationale is only asserted where the repository states it.

| Decision | Evidence | Rationale (source) | Tradeoff |
|---|---|---|---|
| One model for all stages instead of multiple agents | `lib/ai/gemma.ts`, `lib/analysis/*` | Not documented | Simpler, cheaper; no independent judge |
| Server owns source URLs | `lib/analysis/assess-evidence.ts`, `lib/analysis/build-report.ts` | Comment: server-owned, openable sources | Model cannot cite arbitrary web pages |
| Deterministic verdict reconciliation | `lib/analysis/build-report.ts:55` | Comment: relationships decide defensibility | Can override a reasonable model judgment |
| No numeric confidence | `README.md:118`, `lib/analysis/validate-report.ts` | Stated product stance | Less "sciency" output; avoids false precision |
| One correction pass | `lib/constants.ts:38` | Inline comment: more passes add latency/cost without evidence | Some fixable issues remain |
| Best-effort verification with statuses | `lib/constants.ts:52`, `lib/retrieval/verify-source.ts` | Comment: failures degrade, never break a run | Unopened sources can still count |
| Demo mode without provider calls | `lib/demo.ts`, route demo branch | Documented demo path | Demo content is fictional by design |
| In-memory rate limiting | `lib/rate-limit.ts` | README calls it abuse friction | Per-instance, spoofable |
| No database | `package.json`, route | Privacy stance: submissions not saved | No history, no analytics, no audit trail |
| NDJSON streaming | `app/api/analyze/route.ts` | Stage visibility during slow search | Custom client parser required |
| Duplicated mobile shared code | `mobile/src/shared/*` | Not documented | Drift (see §12.1) |

**[Inference]** The overall design optimizes for demonstrable trustworthiness of the *rendered* brief (provenance, quote matching, explicit limitations) over breadth of retrieval or answer confidence. That is consistent across the code, README, and design spec, but it is an interpretation, not a recorded decision.

---

## 12. Implementation Status Matrix

| Capability | Status | Evidence |
|---|---|---|
| Text claim input | Implemented | `app/api/analyze/route.ts`, `components/input-panel.tsx` |
| Screenshot input | Implemented | route image path, `useImagePicker.ts` |
| Claim extraction | Implemented, tested with mocks | `lib/analysis/extract-claim.ts`, `tests/*` |
| Gemini grounding retrieval | Implemented | `lib/retrieval/gemini-grounding.ts` |
| Tavily retrieval | Implemented, not E2E-verified | `lib/retrieval/tavily.ts`, README |
| Source verification | Implemented, default on | `lib/config.ts:30`, `lib/retrieval/verify-source.ts` |
| Robots.txt check | Implemented, best-effort | `lib/retrieval/robots.ts` |
| Deterministic validator | Implemented, tested | `lib/analysis/validate-report.ts`, `tests/evidence-integrity.test.ts` |
| Verdict reconciliation | Implemented, tested | `lib/analysis/build-report.ts`, `tests/build-report.test.ts` |
| NDJSON streaming (web) | Implemented | `app/api/analyze/route.ts`, `components/proofpulse-app.tsx` |
| NDJSON streaming (mobile) | Implemented via XHR | `mobile/src/services/api.ts` |
| Zod report validation (web) | Implemented | `components/proofpulse-app.tsx:146` |
| Zod report validation (mobile) | Not implemented (structural check) | `mobile/src/services/api.ts` |
| Demo mode (web) | Implemented | `lib/demo.ts`, route demo branch |
| Demo mode (mobile) | Implemented via env flag | `mobile/src/screens/HomeScreen.tsx` |
| Rate limiting | Implemented, per-instance | `lib/rate-limit.ts` |
| Accessibility: tabs, focus, reduced motion | Implemented | `components/*`, `app/globals.css` |
| Accessibility: full live-region stage announcements | Partial | `components/analysis-progress.tsx` |
| Print-friendly report (P1) | Documented, not implemented | `prd (8).md` |
| Pre-retrieval claim review (optional) | Documented, not implemented | `prd (8).md` |
| Accounts/auth/history/payments | Not implemented (non-goal) | `prd (8).md`, `package.json` |
| Database/persistence | Not implemented (non-goal) | `package.json`, route |
| Live-provider E2E test | Not implemented | `tests/*` use mocks |
| API-route tests | Not implemented | no route test file |
| Web UI tests | Not implemented | no component test file |
| Mobile tests | Not implemented | no test files under `mobile/` |
| Lint clean | No (mobile only) | `npm run lint` → 9 problems |
| Typecheck clean | Yes | `npm run typecheck` |
| Unit tests | 68 passing / 5 files | `npm test` |

### 12.1 Documentation drift register

| Claim | Location | Reality | Severity |
|---|---|---|---|
| "The server never fetches the retrieved URLs" | `README.md:204` | It does when verification is on (default) | High — security/privacy claim |
| "Ignores the declared MIME type" | `README.md:126` | Declared type must first be in the allowlist | Medium |
| Progress list announces stages via `aria-live` | `README.md:219` | Live region wraps static heading only | Medium |
| Client validates with "the same Zod schema" | `README.md:210` | True for web; mobile uses structural checks | Medium |
| "Every view keeps the label" in demo | `README.md:46` | Mobile banner wording differs; env-dependent | Low |
| Mobile constants match server | — | `MAX_LIMITATIONS` 4 vs 6; `SEARCH_TIMEOUT_MS` 120 s vs 180 s | Medium |
| `mobile/AGENTS.md` says Expo Router | `mobile/AGENTS.md` | Implementation uses React Navigation | Low (developer guidance) |

These should be corrected before public technical posts quote them.

---

## 13. Git History and Timeline

- **Root project:** not a Git repository. `git rev-parse --is-inside-work-tree` returns "fatal: not a git repository". **[Fact]**
- **`mobile/`:** one commit, `a516bae Initial commit`, with 17 modified/untracked entries in the working tree at audit time. **[Fact]**
- **Consequence:** no commit chronology, branch history, or authorship timeline exists for the main application. Any statement about when features were built, in what order, or what problems were encountered during development **cannot be supported** by this repository. **[Fact]**
- File modification timestamps exist but only show filesystem times; they do not establish when ideas were conceived or when work began. **[Inference]**
- The project documents a 5-hour hackathon MVP scope (`prd (8).md`), but this is a scope statement, not a dated record of work. **[Fact]** for the document; **[Unknown]** for the actual elapsed time.

> **Rule for the LinkedIn series:** do not narrate a development journey, debugging session, or "I struggled with X" story unless it is independently true and can be told from memory. This report supplies code-grounded facts, not lived chronology.

---

## 14. Known Limitations

### 14.1 Product limitations

- One search pass, at most 10 sources; not a systematic review. **[Fact]**
- Retrieval quality depends on claim specificity and provider behavior. **[Fact]**
- Gemini grounding rarely supplies publication dates. **[Fact]**
- Grounding links may be provider redirects. **[Fact]**
- No source credibility ranking. **[Fact]**
- No language guarantees beyond the prompt; behavior for non-English claims is not tested. **[Unknown]**

### 14.2 Verdict limitations

- A verdict may rest on sources that were never opened (`unverified`, `not_checked`). **[Fact]**
- `inaccessible` is the only status excluded from decisive evidence. **[Fact]**
- One correction pass may leave some consistency issues unresolved. **[Fact]**
- The validator reduces but does not eliminate hallucinated quotes or unsupported framing. **[Inference]**
- "Likely True" is a plain-language label, not a calibrated probability. **[Fact]**

### 14.3 Technical limitations

- Web client timeout (300 s) is shorter than the server budget (400 s). **[Fact]**
- Rate limiting is per-instance and keyed on spoofable headers. **[Fact]**
- robots.txt fetching does not use the manual redirect guard. **[Fact]**
- Hostname blocking does not resolve DNS before connecting. **[Inference]**
- Mobile duplicates shared logic and has drifted from the server. **[Fact]**
- No automated coverage of the live provider path, the API route, the web UI, or mobile. **[Fact]**
- `npm run lint` fails on mobile files. **[Fact]**

### 14.4 Documentation limitations

- README statements about fetching, MIME handling, accessibility, and validation are inaccurate or incomplete. **[Fact]** (see §12.1)
- `master-ai-agent-prompt (1).md` is empty (0 bytes) and carries no usable information. **[Fact]**

---

## 15. Seven-Day LinkedIn Content Plan

### 15.0 Before you post: corrections and guardrails

1. **Do not reuse the Day 1 anecdote from the earlier campaign** ("I almost shared a screenshot that was 90% true…") unless it actually happened to you. It is not supported by any repository evidence, and presenting it as lived experience would be fabrication. The replacement below uses a present-tense, design-based hook instead.
2. **Never claim ProofPulse guarantees accuracy.** Say "designed to make the evidence inspectable," not "gets the truth right."
3. **Never call it multi-agent.** It is one model, three stages, plus deterministic checks.
4. **Correct the README before quoting it** on fetching, MIME, aria-live, and Zod parity. Post the corrected behavior, not the old claim.
5. **Do not show `.env`, keys, request headers, or provider dashboards.** Show only code, fixtures, and UI.
6. **Be explicit that the verdict can rest on unopened sources** if you discuss verification. This is a strength of honesty, not a weakness to hide.

---

### Day 1 — What ProofPulse is, and the design stance behind it

**Central message:** ProofPulse is an evidence brief, not an answer machine. It refuses to output a confidence score and instead shows sources, quotes, and explicit unknowns.

**Opening hook:**
> "Most claim-checkers give you a number. I built one that refuses to — and that refusal is the feature."

**Factual talking points**
1. One claim or one screenshot goes in; a source-linked brief comes out. (`README.md:5-14`)
2. Four verdicts only, mapped to plain language: Likely True, Likely False, Partly True / Conflicting Evidence, Not Enough Evidence. (`lib/assessment-display.ts`)
3. No numeric confidence anywhere; the validator strips confidence-like fields. (`lib/analysis/validate-report.ts`, `README.md:118`)
4. Every report carries a limitations section and, when relevant, a verification limitation. (`lib/analysis/build-report.ts`)
5. The UI deliberately puts evidence before the verdict. (`design (4).md`, `components/report-view.tsx`)

**Relevant files:** `README.md`, `lib/types.ts`, `lib/assessment-display.ts`, `components/report-view.tsx`

**Suggested visual:** A clean screenshot of a report with the verdict badge and the four-label legend. Avoid showing a real person's claim; use the demo fixture or a neutral public claim.

**Claims requiring caution:** Do not say it "verifies facts" or "detects misinformation." Say it "retrieves and structures evidence for inspection."

**Closing question:** "Would you trust a verdict more or less if it refused to give you a percentage?"

---

### Day 2 — The three-stage pipeline (and why it isn't multi-agent)

**Central message:** Extraction → retrieval → assessment, executed sequentially by one model, with deterministic TypeScript between the model and the user.

**Opening hook:**
> "Three stages, one model, zero agents. Here's the pipeline behind ProofPulse."

**Factual talking points**
1. Stage 1 extracts a single checkable claim; it rejects `NO_CHECKABLE_CLAIM` and very short text. (`lib/analysis/extract-claim.ts`)
2. Stage 2 retrieves via Gemini Google Search grounding by default, with an optional Tavily adapter. (`lib/config.ts`, `lib/retrieval/*`)
3. Stage 3 assesses evidence against server-supplied source IDs. (`lib/analysis/assess-evidence.ts`)
4. The API streams NDJSON stage events so the UI shows real progress. (`app/api/analyze/route.ts:233-325`)
5. It is not multi-agent: no planner, no tool loop, no second judge model. (`lib/analysis/*`)

**Relevant files:** `app/api/analyze/route.ts`, `lib/analysis/extract-claim.ts`, `lib/analysis/assess-evidence.ts`, `lib/retrieval/index.ts`

**Suggested visual:** A simple three-box diagram you draw yourself (the app has no diagram asset). Label the deterministic layer underneath.

**Claims requiring caution:** Do not imply the model "collaborates" or "debates." Do not claim latency numbers you have not measured.

**Closing question:** "When does a pipeline stop being an agent — and does the distinction matter to users?"

---

### Day 3 — Server-owned provenance: the model never supplies a URL

**Central message:** The model can only reference opaque IDs; URLs and publishers come from the retrieval record, which blocks a whole class of citation hallucination.

**Opening hook:**
> "The AI in ProofPulse is not allowed to type a URL. That constraint does more for trust than any prompt."

**Factual talking points**
1. Sources are normalized to `s1`…`sN` and the model may only cite those IDs. (`lib/retrieval/types.ts`, `lib/ai/prompts.ts`)
2. Unknown IDs trigger `unknown_source`; duplicates trigger `duplicate_source`. (`lib/analysis/validate-report.ts`)
3. URLs, publishers, and dates are attached server-side after validation. (`lib/analysis/build-report.ts`)
4. Provider redirect hosts are never shown as the publisher. (`lib/format.ts`, `lib/constants.ts:44`)
5. Quotes are matched against retrieved text; invented quotes are flagged. (`lib/analysis/validate-report.ts`)

**Relevant files:** `lib/analysis/assess-evidence.ts`, `lib/analysis/validate-report.ts`, `lib/analysis/build-report.ts`, `lib/format.ts`

**Suggested visual:** A cropped code view of the source-ID mapping plus an evidence card showing publisher and verification label. Redact any local paths.

**Claims requiring caution:** Say "reduces citation hallucination," not "eliminates it." Say "server-owned," not "verified truth."

**Closing question:** "Should an AI ever be allowed to invent a citation if it's probably right?"

---

### Day 4 — Deterministic verdict logic and quote checks

**Central message:** The model proposes a verdict; deterministic code decides whether the evidence actually supports it.

**Opening hook:**
> "The model suggests a verdict. TypeScript has veto power."

**Factual talking points**
1. `reconcileAssessment` overrides the proposal when mapped evidence doesn't justify it. (`lib/analysis/build-report.ts:55-80`)
2. No decisive evidence → `Insufficient evidence`. Support plus contradiction → `Mixed evidence`. (`lib/analysis/build-report.ts`)
3. `qualifyVerdict` downgrades thin or weakly verified conclusions. (`lib/analysis/build-report.ts:210`)
4. Named issue codes cover overclaims, untraceable numbers, verdict/summary conflicts, and unacknowledged conflicts. (`lib/analysis/validate-report.ts`)
5. One bounded correction pass; a worse correction is discarded. (`lib/constants.ts:38`, `lib/analysis/assess-evidence.ts:148-175`)

**Relevant files:** `lib/analysis/build-report.ts`, `lib/analysis/validate-report.ts`, `lib/constants.ts`, `tests/build-report.test.ts`, `tests/evidence-integrity.test.ts`

**Suggested visual:** A terminal screenshot of the test run showing 68 passing tests, or a table of issue codes. Do not show environment variables.

**Claims requiring caution:** Be honest that `unverified` sources can still support a verdict; the "decisive" rule only excludes `inaccessible`. Do not call the checks "proof."

**Closing question:** "How much of an AI product's reliability should live in prompts versus plain code?"

---

### Day 5 — Source verification with SSRF guards

**Central message:** ProofPulse optionally fetches retrieved pages — carefully — and records a verification status instead of failing the run.

**Opening hook:**
> "Fetching a URL an AI found on the internet is a security problem. Here's how the page check is fenced."

**Factual talking points**
1. Only absolute HTTP(S) URLs without embedded credentials are eligible. (`lib/validation.ts`)
2. Private/loopback/link-local hosts are blocked; redirects are followed manually and revalidated, max 3 hops. (`lib/retrieval/verify-source.ts`)
3. HTML reads are capped at 200 KB, 6 s per fetch, 20 s total budget. (`lib/constants.ts`, `lib/retrieval/verify-source.ts`)
4. robots.txt is checked best-effort. (`lib/retrieval/robots.ts`)
5. Failures become statuses: `unverified`, `not_checked`, `link_checked`, `content_verified`, `inaccessible`. (`lib/types.ts`)

**Relevant files:** `lib/retrieval/verify-source.ts`, `lib/retrieval/robots.ts`, `lib/validation.ts`, `lib/constants.ts`

**Suggested visual:** A status legend rendered from the app, or an annotated code crop of the redirect revalidation. Do not show real fetched pages.

**Claims requiring caution:** **Correct the README here.** It currently says the server never fetches sources (`README.md:204`); that is false. Also disclose the two gaps: no DNS resolution before blocking, and robots fetch uses automatic redirects.

**Closing question:** "Is best-effort verification with honest labels better than all-or-nothing verification?"

---

### Day 6 — Design constraints: no database, one correction pass, demo mode

**Central message:** The product's privacy and cost constraints are visible in the architecture, not just the marketing copy.

**Opening hook:**
> "No database, no accounts, no saved history. What does an evidence tool look like when it forgets you immediately?"

**Factual talking points**
1. No database or persistence layer; reports exist only for the request. (`package.json`, `app/api/analyze/route.ts`)
2. Rate limiting is an in-memory 8-per-10-minutes map, explicitly described as abuse friction. (`lib/rate-limit.ts`, `README.md`)
3. Demo mode returns fixed fixtures with no model or search call when `GEMINI_API_KEY` is absent. (`lib/demo.ts`, route demo branch)
4. Logs record request ID, stage, duration, error code, and source count — not claim text or images. (`app/api/analyze/route.ts:293-303`)
5. Exactly one correction pass, because more passes add latency and cost without new evidence. (`lib/constants.ts:34-38`)

**Relevant files:** `lib/rate-limit.ts`, `lib/demo.ts`, `lib/constants.ts`, `app/api/analyze/route.ts`

**Suggested visual:** The demo banner and a fictional example.org evidence card, clearly labeled as sample data.

**Claims requiring caution:** Do not tell a "we hit the rate limit in production" story. Frame these as visible design constraints. Do not imply the limiter is robust against distributed abuse.

**Closing question:** "Would you accept weaker abuse protection in exchange for zero stored data?"

---

### Day 7 — Honest limitations, test coverage, and what's next

**Central message:** The most useful engineering artifact is an accurate map of what is tested, what is mocked, and what is still unproven.

**Opening hook:**
> "Here's what ProofPulse does not do — and why publishing that list is part of the product."

**Factual talking points**
1. 68 unit tests across 5 files cover validation, retrieval normalization, report building, evidence integrity, and verdict display. (`tests/*`)
2. The live provider path is not automated-tested; it needs a key and real network calls. (`README.md` test note)
3. There are no API-route, web UI, or mobile tests. (`tests/*` inventory)
4. One search pass and at most 10 sources; not a systematic review. (`lib/constants.ts:20`, README)
5. Known gaps: client timeout shorter than server budget; mobile constants have drifted; lint fails on mobile. (`components/proofpulse-app.tsx:37`, `mobile/src/shared/constants.ts`, `npm run lint`)

**Relevant files:** `tests/`, `README.md` (limitations), `mobile/src/shared/constants.ts`, `package.json`

**Suggested visual:** A test-run screenshot (68 passing) beside a simple "tested vs untested" checklist you author.

**Claims requiring caution:** Do not present mocked tests as proof the live path works. Do not claim production readiness. If you mention "next steps," label them as intentions, not completed work.

**Closing question:** "What would you test first if this were your project — the live model path or the mobile client?"

---

### 15.1 Posting mechanics (carried over, still valid)

- Put the link in the first comment, not the post body, to protect reach.
- One visual per post; screenshots of code must be cropped and free of local paths, keys, and personal data.
- Reply to technical questions with file-level specifics; link the repository when it is public.
- Keep the "what it does not do" sentence in every post that mentions verdicts.

### 15.2 Claims to avoid across the series

- "Guarantees accuracy" / "fact-checked" / "truth score."
- "Multi-agent" / "agentic."
- "Never fetches sources" (false per implementation).
- "Fully tested" (live path, API route, UI, and mobile are untested).
- "Production-ready" (no deployment config, lint failures, no E2E).
- Any invented user story, debugging anecdote, or timeline.

---

## 16. Outstanding Questions

These cannot be resolved from the repository and would need the author, deployment logs, or provider dashboards.

1. What deployment target is intended (Vercel, container, other), and does its function timeout match `maxDuration = 400`? **[Unknown]**
2. Was the live Gemini/Tavily path manually exercised after the most recent code changes? **[Unknown]**
3. Is `gemma-4-26b-a4b-it` chosen for cost, latency, availability, or another reason? No rationale is recorded. **[Unknown]**
4. Should `unverified` sources be allowed to carry a verdict, or was that an unintended consequence of the `inaccessible`-only exclusion? **[Unknown]**
5. Was the `mobile/` project a parallel experiment or an intended second client? `mobile/AGENTS.md` conflicts with the implementation. **[Unknown]**
6. Is the mobile app meant to reach feature parity (Zod validation, constants, sample labels)? **[Unknown]**
7. Are there privacy or retention requirements beyond "do not save submissions"? No policy document exists in the repo. **[Unknown]**
8. Should robots.txt fetching use the same manual redirect guard as page fetches? This looks like an oversight rather than a decision. **[Inference]**
9. Is the web 300 s client timeout intentional, or should it exceed the 400 s server budget? **[Unknown]**
10. What is the intended audience and distribution plan for the LinkedIn series (recruiters, founders, engineers)? **[Unknown]**

---

## Appendix A — Verification commands run

| Command | Result |
|---|---|
| `npm run typecheck` | Passed |
| `npm test` | 68 passed / 5 files |
| `npm run lint` | 9 problems (8 errors, 1 warning), all in `mobile/` |
| `git rev-parse --is-inside-work-tree` (root) | "not a git repository" |
| `git log --oneline` (`mobile/`) | one commit: `a516bae Initial commit` |
| `git status --porcelain` (`mobile/`) | 17 modified/untracked entries |

Lint diagnostics observed:
- `mobile/src/components/ImagePicker.tsx:56` — `jsx-a11y/alt-text` warning.
- `mobile/src/components/InputPanel.tsx:61`, `:64`, `:74` — `react-hooks/refs`, `react-hooks/set-state-in-effect`.
- `mobile/src/screens/HomeScreen.tsx:44` — `react-hooks/refs`.

No application code, configuration, dependencies, or external services were changed.

---

## Appendix B — Source map

**Application**
- `app/page.tsx`, `app/layout.tsx`, `app/globals.css`
- `app/api/analyze/route.ts`
- `components/proofpulse-app.tsx`, `input-panel.tsx`, `analysis-progress.tsx`, `report-view.tsx`, `evidence-card.tsx`, `assessment.tsx`, `how-it-works.tsx`

**Domain and analysis**
- `lib/types.ts`, `constants.ts`, `config.ts`, `errors.ts`, `rate-limit.ts`, `validation.ts`, `format.ts`, `report-text.ts`, `assessment-display.ts`, `demo.ts`
- `lib/analysis/extract-claim.ts`, `assess-evidence.ts`, `validate-report.ts`, `build-report.ts`, `report-schema.ts`
- `lib/ai/gemma.ts`, `prompts.ts`, `parse.ts`
- `lib/retrieval/index.ts`, `gemini-grounding.ts`, `tavily.ts`, `types.ts`, `verify-source.ts`, `robots.ts`, `page-text.ts`

**Mobile**
- `mobile/src/services/api.ts`, `hooks/useAnalysis.ts`, `hooks/useImagePicker.ts`
- `mobile/src/screens/HomeScreen.tsx`, `ReportScreen.tsx`
- `mobile/src/shared/*`, `mobile/src/components/*`, `mobile/src/theme/*`

**Tests and docs**
- `tests/validation.test.ts`, `retrieval-and-demo.test.ts`, `build-report.test.ts`, `evidence-integrity.test.ts`, `assessment-display.test.ts`, `factories.ts`
- `README.md`, `prd (8).md`, `design (4).md`, `mobile/AGENTS.md`, `.env.example`, `next.config.ts`, `package.json`

---

*End of reconstruction.*
