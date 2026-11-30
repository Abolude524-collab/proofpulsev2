import { z } from "zod";

import {
  MAX_CLAIM_LENGTH,
  MAX_LIMITATIONS,
  MAX_RELEVANCE_LENGTH,
  MAX_SUBCLAIM_LENGTH,
  MAX_SUBCLAIMS,
  MAX_SUMMARY_LENGTH,
  MAX_UNKNOWNS,
  MAX_URL_LENGTH,
} from "@/lib/constants";
import {
  ASSESSMENTS,
  QUOTE_KINDS,
  RELATIONSHIPS,
  SOURCE_TYPES,
  SOURCE_VERIFICATION_STATUSES,
  VERIFICATION_REASONS,
} from "@/lib/types";
import { isValidHttpUrl } from "@/lib/validation";

export const assessmentSchema = z.enum(ASSESSMENTS);
export const relationshipSchema = z.enum(RELATIONSHIPS);

/**
 * Shape requested from Gemma for the assessment step.
 * Kept deliberately flat so small/quantized models can follow it.
 * Everything here is untrusted: the deterministic validator in
 * `lib/analysis/validate-report.ts` decides what actually reaches the brief.
 */
export const modelAnalysisSchema = z.object({
  assessment: assessmentSchema,
  summary: z.string().min(20).max(1500),
  subclaims: z
    .array(z.string().min(6).max(MAX_SUBCLAIM_LENGTH))
    .max(MAX_SUBCLAIMS)
    .default([]),
  evidence: z
    .array(
      z.object({
        sourceId: z.string().min(1).max(12),
        relationship: relationshipSchema,
        relevance: z.string().min(10).max(600),
        /** Must match one of the returned subclaims, or it is discarded. */
        subclaim: z.string().max(MAX_SUBCLAIM_LENGTH).optional(),
        /** Only text found verbatim in retrieved material survives validation. */
        quote: z.string().min(12).max(400).optional(),
      }),
    )
    .max(24)
    .default([]),
  unknowns: z.array(z.string().min(3).max(400)).max(8).default([]),
  limitations: z.array(z.string().min(3).max(400)).max(6).default([]),
});

export type ModelAnalysis = z.infer<typeof modelAnalysisSchema>;

export const evidenceItemSchema = z.object({
  id: z.string().min(1).max(12),
  title: z.string().max(300).nullable(),
  publisher: z.string().max(200).nullable(),
  url: z.string().max(MAX_URL_LENGTH).refine(isValidHttpUrl, "Invalid source URL"),
  date: z.string().max(10).nullable(),
  relevance: z.string().min(1).max(MAX_RELEVANCE_LENGTH),
  relationship: relationshipSchema,
  sourceExcerpt: z.string().max(1200).optional(),
  resolvedUrl: z.string().max(MAX_URL_LENGTH).refine(isValidHttpUrl).optional(),
  verificationStatus: z.enum(SOURCE_VERIFICATION_STATUSES).optional(),
  verificationReason: z.enum(VERIFICATION_REASONS).optional(),
  checkedAt: z.string().max(40).nullable().optional(),
  sourceType: z.enum(SOURCE_TYPES).optional(),
  subclaim: z.string().max(MAX_SUBCLAIM_LENGTH).nullish(),
  quoteKind: z.enum(QUOTE_KINDS).optional(),
});

/** Validated on the server before sending and on the client before rendering. */
export const reportSchema = z.object({
  claim: z.string().min(1).max(MAX_CLAIM_LENGTH),
  assessment: assessmentSchema,
  summary: z.string().min(1).max(MAX_SUMMARY_LENGTH),
  supportingEvidence: z.array(evidenceItemSchema).max(12),
  contradictingOrContextEvidence: z.array(evidenceItemSchema).max(12),
  unknowns: z.array(z.string().min(1).max(400)).max(MAX_UNKNOWNS),
  limitations: z.array(z.string().min(1).max(400)).max(MAX_LIMITATIONS),
  mode: z.enum(["live", "sample"]),
  analyzedAt: z.string().nullable(),
  model: z.string().max(80).nullable(),
  retrieval: z.enum(["gemini-grounding", "tavily", "sample"]),
  searchQueries: z.array(z.string().max(300)).max(6),
  subclaims: z.array(z.string().min(1).max(MAX_SUBCLAIM_LENGTH)).max(MAX_SUBCLAIMS).optional(),
  independentPublishers: z.number().int().min(0).max(12).optional(),
  consistencyNotes: z.array(z.string().min(1).max(400)).max(6).optional(),
});
