# ProofPulse

**Evidence, not guesswork.**

ProofPulse turns a pasted claim or a single screenshot into a source-linked evidence
brief. It extracts one checkable claim, retrieves public sources through a configured
search provider, and asks a Gemma model to explain how each retrieved source relates to
that claim.

The output uses four plain-language verdicts — `Likely True`, `Likely False`,
`Partly True / Conflicting Evidence`, `Not Enough Evidence` — and never shows a numeric
confidence score. The model, schema, and reconciliation logic keep the technical labels
(`Supported`, `Contradicted`, `Mixed evidence`, `Insufficient evidence`); only the
interface and the copied report translate them.

## How it works

1. **Extract the claim.** The configured Gemma model isolates the main factual assertion
   from the text or image and keeps its qualifiers. If there is no checkable claim, the
   request stops with an explicit error.
2. **Retrieve sources.** The server searches with either Google Search grounding through
   the Gemini API (default) or Tavily, normalizes URLs, assigns source IDs (`s1…sN`), and
   keeps at most 10 sources. The model never supplies the URLs. Every source is stamped
   with a retrieval time and an initial verification status of "not opened".
3. **Check each source (optional).** The server then tries to open each retrieved URL —
   safely following provider redirects, refusing private or internal addresses, honouring
   `robots.txt`, and reading a capped slice of the page — and records an honest outcome:
   page opened and read, link opens but text not read, or could not be opened. Set
   `SOURCE_VERIFICATION=off` to skip this step; every failure degrades to a recorded
   status, never to an error, and an unreadable source is kept as a lead rather than proof.
4. **Assess the evidence.** The model receives only the retrieved sources and must map
   each one to `supports`, `contradicts`, or `context`, and break the claim into the parts
   it actually checks. The server reconciles the proposed verdict against those mappings,
   so a verdict cannot survive without matching evidence. A deterministic consistency
   layer then compares the model's own output against the retrieval record — quotations,
   figures, and whether the verdict follows its summary — before anything reaches you, and
   a second model call is never used to rubber-stamp the first. Missing search results
   produce a deterministic Not Enough Evidence report (internal value `Insufficient
   evidence`) without calling the model again.

## Modes

| Mode | Trigger | Behavior |
| --- | --- | --- |
| Live | `GEMINI_API_KEY` is set | Real extraction, search, and assessment. Provider failures are reported as errors; they never fall back to a sample. |
| Demo | `GEMINI_API_KEY` is missing | No model or search call. A fixed fixture is returned and every view keeps the label `Sample report — not a live analysis`. |

Demo fixtures use `example.org` URLs and fictional publishers, so nothing in them can be
mistaken for a retrieved source.

## Requirements

- Node.js 20.9 or newer (verified with Node 24.19.0)
- npm 10 or newer
- A Gemini API key that can call a Gemma model, for live analysis
- Optional: a Tavily API key if `SEARCH_PROVIDER=tavily`

## Setup

```powershell
npm install
Copy-Item .env.example .env.local
# Edit .env.local and set GEMINI_API_KEY
npm run dev
```

Open `http://localhost:3000`.

Without a key, the app starts in demo mode and the two sample buttons on the page work
immediately.

## Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Live mode only | — | Server-side key for the Gemini API. Never exposed to the browser. |
| `GEMMA_MODEL` | No | `gemma-4-26b-a4b-it` | Gemma model ID used for all three steps. |
| `SEARCH_PROVIDER` | No | `gemini-grounding` | Retrieval adapter: `gemini-grounding` or `tavily`. Any other value falls back to the default. |
| `SEARCH_API_KEY` | Tavily only | — | Tavily API key. If Tavily is selected without a key, the request fails with `search_not_configured`. |
| `SOURCE_VERIFICATION` | No | `on` | Server-side source page check. Set to `off` to rely on provider metadata only and never open a retrieved URL. |

## Model and retrieval notes

- **Gemma, via the Gemini API.** The default model is `gemma-4-26b-a4b-it`, a Gemma 4
  model ID. The ID is configurable and is never silently replaced with a Gemini-branded
  model. The response metadata in a live report shows the model ID that was used.
- **Search grounding.** The grounding adapter sends the retrieval prompt with the Gemini
  API `googleSearch` tool and reads `groundingMetadata.groundingChunks` for source URLs,
  titles, and domains. Google's Gemma 4 model documentation lists search grounding as a
  supported capability. If the configured model or key rejects grounding, the request
  fails with a message pointing to `SEARCH_PROVIDER=tavily`; it does not switch models.
- **Structured output is not assumed.** The assessment step first requests JSON mode,
  retries once without JSON mode if the provider rejects that request, and allows exactly
  one repair call if the returned JSON does not match the schema. A final shape failure is
  reported as `invalid_model_output`.
- **Source metadata.** Grounding chunks do not include publication dates, so live reports
  from that adapter omit dates rather than invent them. Tavily results can include a
  normalized `YYYY-MM-DD` date.
- **Grounding links and publishers.** Grounding returns Google redirect URLs
  (`vertexaisearch.cloud.google.com`) and often reports only the site domain as the chunk
  title. When the source page check runs, that redirect is followed safely and the resolved
  canonical URL is what the card links to, with a note that the result linked through a
  redirect host. The redirect host is never printed as the publisher, and page metadata is
  used only to fill fields the provider left empty — never to overwrite a known fact.
- **Excerpts and quotations.** Text is labelled by where it came from. A line copied from
  an opened page reads as a quotation from the source; a search snippet or briefing line
  is labelled as search-result text that was not verified against the page. A quotation the
  model invents that matches no retrieved text is removed before display, and the removal
  is disclosed.
- **Verification is best-effort.** The page check reads raw HTML without a headless
  browser, so JS-rendered pages may yield little text; it fails open when a `robots.txt`
  is slow or missing; and it judges the address as written, so DNS rebinding is out of
  scope. Because of this, "HTTP succeeded" is never reported as "verified" — the reader is
  always told how far the check actually got.
- **No fabricated provenance.** The model may reference only server-issued IDs. Unknown
  IDs are dropped, duplicate IDs keep the first relationship, and the URL, publisher, and
  date in a card always come from the retrieval record.
- **No numeric confidence.** The four labels and a short explanation are the entire
  assessment surface.

## API contract

`POST /api/analyze` accepts `multipart/form-data` with exactly one of:

- `text` — up to 2,000 characters
- `image` — one JPEG, PNG, or WebP file up to 8 MB; the server verifies magic bytes and
  ignores the declared MIME type
- `sample` — `mixed` or `insufficient`, demo mode only

Live mode responds with `application/x-ndjson`:

```json
{"type":"stage","stage":"extracting"}
{"type":"stage","stage":"retrieving"}
{"type":"stage","stage":"assessing"}
{"type":"result","report":{ ... }}
```

Failures after the stream starts arrive as
`{"type":"error","error":{"code":"…","message":"…","retryable":true}}`. Request-level
failures (validation, rate limit) return a JSON body in the same `error` shape with an
HTTP status code. Demo mode returns `{ "report": { ... }, "demo": true }` as JSON.

The route runs on Node.js with `maxDuration = 400`. Step budgets are 45 seconds for
claim extraction, 180 seconds for search grounding, and 120 seconds for assessment, plus a
20-second total budget for the optional source page check. Search grounding measured
45–97 seconds on the reference model, but slow runs have passed 120, so the retrieval step
carries the wider budget. The mobile client stops waiting after 420 seconds.

## Project structure

```text
app/
  api/analyze/route.ts     Request parsing, rate limit, demo mode, NDJSON stream
  layout.tsx, page.tsx     Shell and server-rendered page
  globals.css              Tailwind v4 theme tokens
components/                Input panel, progress, report, evidence cards, icons
lib/
  ai/                      Gemma client, prompts, JSON extraction
  analysis/                Claim extraction, assessment, report schema and builder
  retrieval/               Grounding + Tavily adapters, source normalization,
                           SSRF-safe page check (verify-source, robots, page-text)
  demo.ts                  Static sample fixtures
  validation.ts            URL, claim, date, and image-signature checks
tests/                     Vitest unit tests for deterministic logic
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint (Next.js core-web-vitals and TypeScript rules) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Run the Vitest suite once |
| `npm run test:watch` | Run Vitest in watch mode |

## Tests

The suite covers the parts that do not need network credentials:

- URL acceptance (http/https only, no embedded credentials) and hostname fallback
- Claim normalization, truncation, date normalization, and image magic-byte detection
- Assessment reconciliation, including downgrades when evidence does not match the
  proposed verdict
- Plain-language verdict mapping, so the interface and copied report never leak the
  internal label names
- Server-owned source mapping, unknown-ID rejection, deduplication, and source caps
- Sample fixture validity against the report schema, plus the exact sample label
- Copied-report formatting for sample reports
- Publisher handling: redirect hosts are never promoted to publisher, and a declared
  publisher wins over the URL host

The live model and search path is **not** covered by automated tests: it needs a
`GEMINI_API_KEY` and makes real network calls. It was exercised manually end-to-end with
`gemma-4-26b-a4b-it` and Gemini Search grounding; the Tavily adapter was not exercised.

## Privacy and security decisions

- API keys are read only in server code (`lib/config.ts`, route handlers).
- Submissions are not written to disk or a database.
- The server never fetches the retrieved URLs; it only stores them for rendering as
  `http(s)` links with `rel="noopener noreferrer"`. This avoids turning retrieval results
  into an SSRF vector.
- Model text is rendered as text through React, never as HTML.
- Operational logs contain a request ID, stage, duration, error code, and source count —
  not the claim, the image, or any key.
- The client validates the report with the same Zod schema the server uses before
  rendering it.
- A per-instance in-memory limiter allows 8 requests per 10 minutes per client key. It is
  abuse friction, not a distributed rate limiter.

## Accessibility

- Segmented input uses a real tablist with arrow-key navigation and roving tabindex.
- Field errors use `role="alert"`; the progress list announces real stages through
  `aria-live` and never simulates completion.
- The report heading receives focus when results arrive; reset returns focus to the input.
- Relationship and assessment meaning is conveyed with text and icons, not color alone.
- External links state that they open in a new tab.
- `prefers-reduced-motion` disables the report animation and smooth scrolling.

## Known limitations

- One search pass, at most 10 sources. The brief is not a systematic review.
- Retrieval quality depends on the claim's specificity and the search provider.
- Grounding results have no publication dates; only Tavily can supply dates.
- Grounding links are provider redirect URLs. They resolve to the underlying page, but the
  URL text itself does not show the publisher's domain.
- Screenshot reading depends on the configured Gemma model accepting image input. There is
  no OCR post-processing and no image-manipulation or deepfake detection.
- The assessment is model interpretation. Server-side reconciliation prevents verdicts
  without matching evidence, but it cannot catch every subtle misreading of a source.
- A missing search result is reported as insufficient evidence, not as disproof.
- Rate limiting is per server instance and resets on restart.
- No history, accounts, persistence, or background jobs.
- The Tavily adapter was written against current provider documentation but was not
  exercised end-to-end; the Gemini grounding path was.
- Live analysis is slow: one measured run took roughly three minutes because search
  grounding alone took about 75 seconds.

## Manual demo path

1. Run `npm run dev` without `GEMINI_API_KEY`. If you already created `.env.local` (or
   `.env`), comment the key out first — otherwise the app starts in live mode.
2. Confirm the **Demo mode** badge and the notice at the top of the page.
3. Select **Sample: conflicting evidence**. The report must show the banner
   `Sample report — not a live analysis`, three `example.org` source cards, and no source
   dates on the one fixture entry that has none.
4. Return with **Check another claim**, then select **Sample: not enough evidence**.
5. Paste any text and select **Analyze evidence**; the response is still a labelled sample,
   because no key is configured. This is intentional, not a failed live run.
6. Use **Copy report** and confirm the pasted text starts with the sample label.
