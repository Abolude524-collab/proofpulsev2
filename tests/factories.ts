import type { ModelAnalysis } from "@/lib/analysis/report-schema";
import type { AssessmentResult } from "@/lib/analysis/assess-evidence";
import type {
  EvidenceItem,
  RetrievedSource,
  SourceVerification,
} from "@/lib/types";

/** Fixed clock so provenance assertions in tests are deterministic. */
export const FIXED_CLOCK = "2026-10-23T10:00:00.000Z";

export function verification(
  overrides: Partial<SourceVerification> = {},
): SourceVerification {
  return {
    status: "unverified",
    reason: "provider_metadata_only",
    checkedAt: null,
    ...overrides,
  };
}

/** A retrieved source with only the fields retrieval can honestly fill in. */
export function source(
  overrides: Partial<RetrievedSource> & { id: string; url: string },
): RetrievedSource {
  return {
    title: null,
    publisher: null,
    date: null,
    retrievedAt: FIXED_CLOCK,
    sourceType: "unclassified",
    verification: verification(),
    ...overrides,
  };
}

export function evidenceItem(
  overrides: Partial<EvidenceItem> & { id?: string } = {},
): EvidenceItem {
  return {
    id: "s1",
    title: "Title",
    publisher: "Publisher",
    url: "https://example.org/item",
    date: null,
    relevance: "This source speaks to the claim.",
    relationship: "supports",
    ...overrides,
  };
}

/** Model output shape, with the defaults tests do not care about. */
export function modelAnalysis(
  overrides: Partial<ModelAnalysis> = {},
): ModelAnalysis {
  return {
    assessment: "Supported",
    summary:
      "The retrieved sources address the claim directly and agree on the parts that matter.",
    subclaims: [],
    evidence: [],
    unknowns: [],
    limitations: [],
    ...overrides,
  };
}

/**
 * What the assessment step returns once the deterministic validator has run.
 * Tests that do not care about the validator pass an analysis through this.
 */
export function assessmentResult(
  analysis: ModelAnalysis,
  overrides: Partial<Omit<AssessmentResult, "analysis">> = {},
): AssessmentResult {
  return {
    analysis,
    corrections: [],
    issues: [],
    correctionPasses: 0,
    ...overrides,
  };
}
