import type { ZodError } from "zod";

import { generateGemma } from "@/lib/ai/gemma";
import { extractJsonObject } from "@/lib/ai/parse";
import {
  ASSESSMENT_SYSTEM_PROMPT,
  buildAssessmentPrompt,
  buildCorrectionPrompt,
  buildRepairPrompt,
} from "@/lib/ai/prompts";
import { AnalyzeError } from "@/lib/errors";
import {
  modelAnalysisSchema,
  type ModelAnalysis,
} from "@/lib/analysis/report-schema";
import {
  validateAnalysis,
  type ValidationIssue,
} from "@/lib/analysis/validate-report";
import { ASSESSMENT_TIMEOUT_MS, MAX_CORRECTION_PASSES } from "@/lib/constants";
import type { AssessmentSource } from "@/lib/ai/prompts";
import type { RetrievedSource } from "@/lib/types";
import { verificationPromptLabel } from "@/lib/format";

function summarizeIssues(error: ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
    .join("; ");
}

function parseAnalysis(raw: string): ModelAnalysis | { error: string } {
  const json = extractJsonObject(raw);
  if (!json) return { error: "Response did not contain a JSON object." };

  const parsed = modelAnalysisSchema.safeParse(json);
  if (!parsed.success) {
    return { error: summarizeIssues(parsed.error) };
  }

  return parsed.data;
}

/** The prompt only ever sees server-owned source data. */
function toAssessmentSources(sources: RetrievedSource[]): AssessmentSource[] {
  return sources.map((source) => ({
    id: source.id,
    title: source.title,
    publisher: source.publisher,
    url: source.url,
    date: source.date,
    excerpt: source.excerpt,
    notes: source.notes,
    pageQuote: source.pageQuote,
    verificationLabel: verificationPromptLabel(source.verification),
  }));
}

export type AssessmentResult = {
  analysis: ModelAnalysis;
  /** Applied without judgement, and disclosed to the reader. */
  corrections: string[];
  /** Problems the model was asked about and did not resolve. */
  issues: ValidationIssue[];
  /** How many provider calls the correction loop used. */
  correctionPasses: number;
};

/**
 * Assessment with one bounded consistency loop.
 *
 * The model's output is validated deterministically. If it fails, the model gets
 * exactly one chance to fix the specific problems, and its second answer is
 * checked by the same validator — a second AI call never approves a first one.
 * Anything still unresolved is returned so the report builder can qualify or
 * downgrade the verdict instead of hiding it.
 */
export async function assessEvidence(options: {
  claim: string;
  sources: RetrievedSource[];
  briefing: string | null;
  apiKey: string;
  model: string;
  signal?: AbortSignal;
}): Promise<AssessmentResult> {
  const prompt = buildAssessmentPrompt(
    options.claim,
    toAssessmentSources(options.sources),
    options.briefing,
  );

  const callAssessment = async (text: string): Promise<string> => {
    try {
      const result = await generateGemma({
        apiKey: options.apiKey,
        model: options.model,
        capability: "assessment",
        systemInstruction: ASSESSMENT_SYSTEM_PROMPT,
        parts: [{ text }],
        jsonMode: true,
        signal: options.signal,
        timeoutMs: ASSESSMENT_TIMEOUT_MS,
      });
      return result.text;
    } catch (error) {
      // A model can reject the JSON response mode while still being able to
      // follow an explicit JSON instruction. Retry once without that config.
      if (error instanceof AnalyzeError && error.code === "provider_error") {
        const fallback = await generateGemma({
          apiKey: options.apiKey,
          model: options.model,
          capability: "assessment",
          systemInstruction: ASSESSMENT_SYSTEM_PROMPT,
          parts: [{ text }],
          signal: options.signal,
          timeoutMs: ASSESSMENT_TIMEOUT_MS,
        });
        return fallback.text;
      }
      throw error;
    }
  };

  const firstRaw = await callAssessment(prompt);
  const firstParsed = parseAnalysis(firstRaw);

  let analysis: ModelAnalysis;
  if ("error" in firstParsed) {
    // One format repair. It is about JSON shape only, never about the verdict.
    const repair = await generateGemma({
      apiKey: options.apiKey,
      model: options.model,
      capability: "assessment",
      systemInstruction: ASSESSMENT_SYSTEM_PROMPT,
      parts: [{ text: buildRepairPrompt(firstRaw, firstParsed.error) }],
      signal: options.signal,
      timeoutMs: ASSESSMENT_TIMEOUT_MS,
    });

    const repaired = parseAnalysis(repair.text);
    if ("error" in repaired) throw new AnalyzeError("invalid_model_output");
    analysis = repaired;
  } else {
    analysis = firstParsed;
  }

  let validated = validateAnalysis(analysis, options.sources, options.claim);
  let correctionPasses = 0;

  if (validated.issues.length > 0 && correctionPasses < MAX_CORRECTION_PASSES) {
    if (options.signal?.aborted) {
      return toResult(validated, correctionPasses);
    }

    correctionPasses += 1;
    const correctedRaw = await callAssessment(
      `${prompt}\n\n${buildCorrectionPrompt(
        options.claim,
        JSON.stringify(analysis),
        validated.issues.map((issue) => issue.message),
      )}`,
    );

    const correctedParsed = parseAnalysis(correctedRaw);
    if (!("error" in correctedParsed)) {
      const second = validateAnalysis(correctedParsed, options.sources, options.claim);
      // Keep whichever answer the deterministic checks found fewer problems with.
      if (second.issues.length < validated.issues.length) {
        validated = second;
      }
    }
    // A correction call that could not be parsed is discarded, not trusted.
  }

  return toResult(validated, correctionPasses);
}

function toResult(
  validated: ReturnType<typeof validateAnalysis>,
  correctionPasses: number,
): AssessmentResult {
  return {
    analysis: validated.analysis,
    corrections: validated.corrections,
    issues: validated.issues,
    correctionPasses,
  };
}
