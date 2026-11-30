export const APP_NAME = "ProofPulse";
export const APP_TAGLINE = "Evidence, not guesswork.";

/** Maximum characters accepted in the text area (trimmed). */
export const MAX_TEXT_LENGTH = 2000;

/** Default upload ceiling. Used on the client and enforced again on the server. */
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGE_MB = MAX_IMAGE_BYTES / (1024 * 1024);

export const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AcceptedImageMime = (typeof ACCEPTED_IMAGE_TYPES)[number];

/** Hard bounds for server-owned report data. */
export const MAX_SOURCES = 10;
export const MAX_EVIDENCE_ITEMS = 12;
export const MAX_CLAIM_LENGTH = 600;
export const MAX_SUMMARY_LENGTH = 1200;
export const MAX_RELEVANCE_LENGTH = 400;
export const MAX_UNKNOWNS = 5;
/** Room for the model's caveats plus the server's own disclosures. */
export const MAX_LIMITATIONS = 6;
export const MAX_URL_LENGTH = 2048;
export const MAX_EXCERPT_LENGTH = 360;
export const MAX_SUBCLAIMS = 4;
export const MAX_SUBCLAIM_LENGTH = 200;
export const MAX_QUOTE_LENGTH = 300;

/**
 * One bounded chance to fix a consistency failure. More passes add latency and
 * cost without adding evidence.
 */
export const MAX_CORRECTION_PASSES = 1;

/**
 * Hosts that only serve provider redirects. A source link may legitimately use
 * one, but it is never the publisher of the underlying page.
 */
export const OPAQUE_SOURCE_HOSTS = ["vertexaisearch.cloud.google.com"] as const;

/* --- Source verification (server-side page check) ----------------------- */

/**
 * Master switch. Verification is best-effort: every failure path degrades to a
 * recorded status rather than an error, so turning it off never breaks a run.
 */
export const SOURCE_VERIFICATION_ENABLED = true;

/** Redirects are followed manually and re-validated; more hops are a failure. */
export const MAX_REDIRECT_HOPS = 3;

/** Wall-clock budget for one request to a source host. */
export const PAGE_FETCH_TIMEOUT_MS = 6_000;

/**
 * Total budget for the whole verification pass. Sources are checked in
 * parallel, so this bounds the step instead of the per-source cost.
 */
export const VERIFY_TOTAL_BUDGET_MS = 20_000;

/** Response bodies larger than this are read only up to this many bytes. */
export const MAX_PAGE_BYTES = 200_000;

/**
 * How much page text is kept in memory for quotation matching. A quote from
 * further down the page simply will not match, which is reported as unverified
 * rather than guessed at.
 */
export const VERIFY_MATCH_WINDOW = 20_000;

/** Robots rules are cached per host for the lifetime of the instance. */
export const ROBOTS_CACHE_TTL_MS = 10 * 60 * 1000;

/** A robots file must answer fast, or we proceed without it. */
export const ROBOTS_TIMEOUT_MS = 2_500;

/**
 * Identification sent to source publishers. A real UA is required for robots
 * rules and rate limits to apply to us honestly.
 */
export const SOURCE_FETCH_USER_AGENT =
  "ProofPulse/0.1 (evidence verification; +self-hosted prototype)";

/** Per-step provider timeout. */
export const STEP_TIMEOUT_MS = 45_000;

/**
 * Search grounding is much slower than a plain completion. A measured run of
 * gemma-4-26b-a4b-it with the googleSearch tool took 45-97 seconds, but slow
 * runs have been observed past 120s, so the retrieval step gets a wider budget
 * than the default. Raise this before blaming the pipeline for a
 * "search step took too long" cutoff.
 */
export const SEARCH_TIMEOUT_MS = 180_000;

export const ASSESSMENT_TIMEOUT_MS = 120_000;

/** Best-effort, per-instance abuse protection. */
export const RATE_LIMIT_MAX_REQUESTS = 8;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

export const DEFAULT_GEMMA_MODEL = "gemma-4-26b-a4b-it";

export const SEARCH_PROVIDERS = ["gemini-grounding", "tavily"] as const;
export type SearchProviderName = (typeof SEARCH_PROVIDERS)[number];

export const PRIVACY_NOTICE =
  "Your input is sent to the configured AI/search provider for processing. This prototype does not save submissions. Avoid uploading private conversations or sensitive personal information.";

export const DEMO_PRIVACY_NOTICE =
  "Demo mode does not call an AI or search provider. This prototype does not save submissions. Avoid uploading private conversations or sensitive personal information.";
