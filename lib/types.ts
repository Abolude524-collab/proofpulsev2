export const ASSESSMENTS = [
  "Supported",
  "Contradicted",
  "Mixed evidence",
  "Insufficient evidence",
] as const;

export type Assessment = (typeof ASSESSMENTS)[number];

export const RELATIONSHIPS = ["supports", "contradicts", "context"] as const;

export type EvidenceRelationship = (typeof RELATIONSHIPS)[number];

export type RetrievalProvider = "gemini-grounding" | "tavily" | "sample";

/**
 * How far ProofPulse actually checked a source. Server-owned only — the model
 * never sets or changes this. `unverified` and `not_checked` are honest values,
 * not placeholders to be dressed up as verification.
 */
export const SOURCE_VERIFICATION_STATUSES = [
  /** Metadata came from the provider; no request was made to the page. */
  "unverified",
  /** Fixed sample data. No real source exists behind it. */
  "not_checked",
  /** The address (including any redirect) opened as a real http(s) page. */
  "link_checked",
  /** The page body was retrieved, so its text could be compared. */
  "content_verified",
  /** A check was attempted and failed, or was refused by the publisher. */
  "inaccessible",
] as const;

export type SourceVerificationStatus =
  (typeof SOURCE_VERIFICATION_STATUSES)[number];

/** Machine-readable cause, never a raw provider error or stack. */
export const VERIFICATION_REASONS = [
  /** Nothing beyond provider metadata is known; the page was never opened. */
  "provider_metadata_only",
  "redirect_resolved",
  "page_reachable",
  "page_body_read",
  "not_html",
  "response_status",
  "fetch_failed",
  "timeout",
  "robots_disallowed",
  "host_not_allowed",
  "too_many_hops",
  "unsafe_destination",
  "budget_exhausted",
  "verification_disabled",
  "sample_data",
] as const;

export type VerificationReason = (typeof VERIFICATION_REASONS)[number];

export type SourceVerification = {
  status: SourceVerificationStatus;
  reason: VerificationReason;
  /** ISO time of the check, or null when nothing was checked. */
  checkedAt: string | null;
  /** Canonical destination after safely following provider redirects. */
  resolvedUrl?: string;
};

/**
 * Coarse publisher kind inferred from the web address. Informational only: it
 * never changes a verdict, and `unclassified` is not an unreliable source.
 */
export const SOURCE_TYPES = [
  "official",
  "primary_research",
  "news",
  "social_or_opinion",
  "unclassified",
] as const;

export type SourceType = (typeof SOURCE_TYPES)[number];

/**
 * How a piece of quoted text reached the report. Only `page` may read as a
 * verified quotation from the source itself.
 */
export const QUOTE_KINDS = ["page", "search_snippet", "unverified"] as const;

export type QuoteKind = (typeof QUOTE_KINDS)[number];

/**
 * A source exactly as returned by the retrieval layer, normalized server-side.
 * `id` is assigned by ProofPulse and is the only identifier the model may use.
 */
export type RetrievedSource = {
  id: string;
  url: string;
  title: string | null;
  publisher: string | null;
  date: string | null;
  /** Provider-supplied text (search snippet). Never model-written. */
  excerpt?: string;
  /** Search-briefing sentences attributed to this source during grounding. Not a quotation. */
  notes?: string;
  /** When this record was created by the retrieval step. */
  retrievedAt: string;
  sourceType: SourceType;
  verification: SourceVerification;
  /** Short readable passage taken verbatim from the fetched page, when found. */
  pageQuote?: string;
  /**
   * Window of page text kept on the server for matching quotations. Never part
   * of the report payload and never sent to the client.
   */
  pageText?: string;
};

export type EvidenceItem = {
  id: string;
  title: string | null;
  publisher: string | null;
  url: string;
  date: string | null;
  relevance: string;
  relationship: EvidenceRelationship;
  sourceExcerpt?: string;
  /** Present when the reader is sent through a resolved redirect. */
  resolvedUrl?: string;
  /** Server-owned copy of the source's verification status. */
  verificationStatus?: SourceVerificationStatus;
  verificationReason?: VerificationReason;
  checkedAt?: string | null;
  sourceType?: SourceType;
  /** The subclaim this item was mapped to, when the run tracked subclaims. */
  subclaim?: string | null;
  /** Quote provenance for `sourceExcerpt`. */
  quoteKind?: QuoteKind;
};

export type EvidenceReport = {
  claim: string;
  assessment: Assessment;
  summary: string;
  supportingEvidence: EvidenceItem[];
  contradictingOrContextEvidence: EvidenceItem[];
  unknowns: string[];
  limitations: string[];
  mode: "live" | "sample";
  analyzedAt: string | null;
  model: string | null;
  retrieval: RetrievalProvider;
  searchQueries: string[];
  /** Parts of the claim the evidence was mapped against. */
  subclaims?: string[];
  /** Distinct publishers that supplied direct evidence, for corroboration honesty. */
  independentPublishers?: number;
  /** Set when the deterministic validator had to correct or qualify the output. */
  consistencyNotes?: string[];
};

export type AnalyzeStage = "extracting" | "retrieving" | "assessing";

export type AnalyzeErrorCode =
  | "invalid_input"
  | "text_too_long"
  | "unsupported_image_type"
  | "image_too_large"
  | "unreadable_image"
  | "image_unsupported"
  | "no_checkable_claim"
  | "search_not_configured"
  | "provider_unauthorized"
  | "provider_rate_limited"
  | "provider_timeout"
  | "provider_error"
  | "invalid_model_output"
  | "rate_limited"
  | "internal_error";

export type AnalyzeErrorPayload = {
  code: AnalyzeErrorCode;
  message: string;
  retryable: boolean;
};

export type AnalyzeStreamEvent =
  | { type: "stage"; stage: AnalyzeStage }
  | { type: "result"; report: EvidenceReport }
  | { type: "error"; error: AnalyzeErrorPayload };
