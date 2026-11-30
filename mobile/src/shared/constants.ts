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
export const MAX_LIMITATIONS = 4;
export const MAX_URL_LENGTH = 2048;
export const MAX_EXCERPT_LENGTH = 360;

/**
 * Hosts that only serve provider redirects. A source link may legitimately use
 * one, but it is never the publisher of the underlying page.
 */
export const OPAQUE_SOURCE_HOSTS = ["vertexaisearch.cloud.google.com"] as const;

/** Per-step provider timeout. */
export const STEP_TIMEOUT_MS = 45_000;

/**
 * Search grounding is much slower than a plain completion. A measured run of
 * gemma-4-26b-a4b-it with the googleSearch tool took 45-97 seconds, so the
 * retrieval step needs a larger budget than the default.
 */
export const SEARCH_TIMEOUT_MS = 120_000;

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
