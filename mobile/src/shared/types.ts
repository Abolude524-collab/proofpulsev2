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
 * How far the server actually checked a source. Mirrors the server contract; the
 * mobile client only displays what the server recorded — it never runs a check.
 */
export const SOURCE_VERIFICATION_STATUSES = [
  "unverified",
  "not_checked",
  "link_checked",
  "content_verified",
  "inaccessible",
] as const;

export type SourceVerificationStatus =
  (typeof SOURCE_VERIFICATION_STATUSES)[number];

export const VERIFICATION_REASONS = [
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
  checkedAt: string | null;
  resolvedUrl?: string;
};

export const SOURCE_TYPES = [
  "official",
  "primary_research",
  "news",
  "social_or_opinion",
  "unclassified",
] as const;

export type SourceType = (typeof SOURCE_TYPES)[number];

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
  retrievedAt?: string;
  sourceType?: SourceType;
  verification?: SourceVerification;
  pageQuote?: string;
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
