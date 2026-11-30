import { SOURCE_VERIFICATION_ENABLED } from "@/lib/constants";
import type { ServerConfig } from "@/lib/config";
import { AnalyzeError } from "@/lib/errors";
import { retrieveWithGeminiGrounding } from "@/lib/retrieval/gemini-grounding";
import { retrieveWithTavily } from "@/lib/retrieval/tavily";
import type { RetrievalOutcome } from "@/lib/retrieval/types";
import {
  verifySources,
  type VerificationSummary,
} from "@/lib/retrieval/verify-source";

/** What the API route consumes: adapter output plus the page-check record. */
export type RetrievalResult = RetrievalOutcome & {
  verification: VerificationSummary;
};

/**
 * Single entry point for retrieval. The optional page check lives here rather
 * than in the route so every provider gets the same provenance treatment, and
 * so a source's verification status is decided by the server alone.
 */
export async function retrieveEvidence(
  claim: string,
  config: ServerConfig,
  signal?: AbortSignal,
): Promise<RetrievalResult> {
  if (!config.apiKey) {
    throw new AnalyzeError(
      "provider_unauthorized",
      "Live analysis is not configured on this server.",
    );
  }

  let outcome: RetrievalOutcome;
  if (config.searchProvider === "tavily") {
    if (!config.searchApiKey) throw new AnalyzeError("search_not_configured");
    outcome = await retrieveWithTavily({
      claim,
      apiKey: config.searchApiKey,
      signal,
    });
  } else {
    outcome = await retrieveWithGeminiGrounding({
      claim,
      apiKey: config.apiKey,
      model: config.model,
      signal,
    });
  }

  const verified = await verifySources(outcome.sources, {
    enabled: SOURCE_VERIFICATION_ENABLED && config.verifySources,
    signal,
  });

  return { ...outcome, sources: verified.sources, verification: verified.summary };
}
