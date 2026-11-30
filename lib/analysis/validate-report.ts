import type { ModelAnalysis } from "@/lib/analysis/report-schema";
import { MAX_SUBCLAIM_LENGTH } from "@/lib/constants";
import type { RetrievedSource } from "@/lib/types";
import { normalizeForMatch, textContainsQuote, truncate } from "@/lib/validation";

/**
 * Deterministic consistency layer between the model and the user-facing brief.
 *
 * Two kinds of outcome:
 * - `corrections`: something provably wrong that can be removed without
 *   judgement (an unverifiable quotation, a numeric confidence score). Applied
 *   immediately, and always disclosed.
 * - `issues`: something only the model can fix properly (a verdict that does not
 *   follow from its own mapping). Reported back for one bounded correction pass.
 *
 * A second model call is never a judge. Its output goes through this same file.
 */

export type ValidationCode =
  | "unknown_source"
  | "duplicate_source"
  | "invented_quote"
  | "unsupported_subclaim"
  | "verdict_conflict"
  | "unverified_basis"
  | "overclaim_language"
  | "numeric_untraceable"
  | "verdict_summary_conflict"
  | "conflict_not_acknowledged";

export type ValidationIssue = {
  code: ValidationCode;
  message: string;
  sourceId?: string;
};

export type ValidationOutcome = {
  analysis: ModelAnalysis;
  /** Disclosable sentences about what was removed or refused. */
  corrections: string[];
  /** Model-fixable problems, for the bounded correction pass. */
  issues: ValidationIssue[];
};

const CONFIDENCE_PATTERN =
  /\b\d{1,3}(?:\.\d+)?\s*%[^.!?]*?\b(?:confidence|confident|certainty|certain(?:ly)?|sure(?:ly)?|probability|likely|accuracy)\b[^.!?]*[.!?]?/i;

const VERIFICATION_LANGUAGE =
  /\b(confirmed|verif(?:ied|y)|proven|definit(?:e|ely)|guarantee[d]?|facts? check(?:ed)?|checked the (?:source|page|article))\b/i;

const CONFLICT_LANGUAGE =
  /\b(however|although|while|whereas|but|conflict|disagree|differ|contradict|partly|incomplete|unconfirmed|not settled|debate|dispute|complicat)/i;

const VERDICT_WORDS: { pattern: RegExp; verdict: "supported" | "contradicted" | "insufficient" | "mixed" }[] = [
  { pattern: /\b(?:likely true|is true|correct|accurate|holds up)\b/i, verdict: "supported" },
  { pattern: /\b(?:likely false|is false|incorrect|inaccurate|not true|myth|hoax)\b/i, verdict: "contradicted" },
  { pattern: /\b(?:partly true|partially true|mixed|both|open to (?:interpretation|reading))\b/i, verdict: "mixed" },
  { pattern: /\b(?:not enough evidence|insufficient evidence|cannot (?:be )?(?:confirmed|determined)|unverifiable|no conclusion)\b/i, verdict: "insufficient" },
];

function verdictWordIn(text: string): string | null {
  for (const entry of VERDICT_WORDS) {
    if (entry.pattern.test(text)) return entry.verdict;
  }
  return null;
}

/**
 * Figures a reader could mistake for findings. Small numbers are ordinary prose
 * ("both sources", "3 days"), so only larger values, years and unit-bearing
 * values are traced.
 */
export function materialNumbers(text: string): string[] {
  const found = new Set<string>();
  const pattern = /\d[\d,]*(?:\.\d+)?/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text))) {
    const raw = match[0];
    const digits = raw.replace(/[,.]/g, "");
    if (digits.length < 1) continue;
    const value = Number(raw.replace(/,/g, ""));
    if (!Number.isFinite(value)) continue;

    const after = text.slice(match.index + raw.length, match.index + raw.length + 14);
    const hasUnit = /^\s*(?:%|million|billion|trillion|kg|tonnes?|km|miles?|m\b|ft\b|years?|days?|goals?|points?|votes?|times|people)/i.test(after);
    const isYear = /^\d{4}$/.test(digits) && value >= 1900 && value <= 2100;
    if (digits.replace(/^0+/, "").length < 3 && !hasUnit && !isYear) continue;

    found.add(raw);
  }

  return [...found];
}

/**
 * Text a figure must come from: what the provider returned and what the page
 * check read. The search briefing is model-written, so it is not evidence.
 */
function numberCorpus(sources: RetrievedSource[]): string {
  return normalizeForMatch(
    sources
      .map((source) =>
        [source.title, source.excerpt, source.pageQuote, source.pageText]
          .filter(Boolean)
          .join(" "),
      )
      .join(" "),
  );
}

function traceable(token: string, corpus: string, claim: string): boolean {
  const plain = token.replace(/,/g, "");
  if (claim.replace(/,/g, "").includes(plain)) return true;
  if (corpus.includes(plain)) return true;
  // A comma-separated form may be stored without the separator.
  const withComma = Number(plain).toLocaleString("en-US");
  return corpus.includes(normalizeForMatch(withComma));
}

/** Text the model may legitimately copy for this source. */
function quotableText(source: RetrievedSource): string {
  return [source.excerpt ?? "", source.pageQuote ?? "", source.pageText ?? ""].join(" ");
}

function sameSubclaim(a: string, b: string): boolean {
  return normalizeForMatch(a) === normalizeForMatch(b);
}

/** Statuses that may decide a verdict. An unreadable page is a lead, not proof. */
export function isDecisive(analysisItem: { sourceId: string }, byId: Map<string, RetrievedSource>): boolean {
  const source = byId.get(analysisItem.sourceId.trim());
  if (!source) return false;
  return source.verification.status !== "inaccessible";
}

export function applyDeterministicCorrections(
  analysis: ModelAnalysis,
  sources: RetrievedSource[],
): { analysis: ModelAnalysis; corrections: string[] } {
  const byId = new Map(sources.map((source) => [source.id, source]));
  const corrections: string[] = [];
  let droppedQuotes = 0;
  let droppedSubclaims = 0;

  const evidence = analysis.evidence.map((entry) => {
    const next = { ...entry };
    const source = byId.get(entry.sourceId.trim());

    if (next.quote) {
      const supported =
        source !== undefined && textContainsQuote(quotableText(source), next.quote);
      if (!supported) {
        droppedQuotes += 1;
        delete next.quote;
      }
    }

    if (next.subclaim) {
      const matched = analysis.subclaims.some((value) => sameSubclaim(value, next.subclaim as string));
      if (!matched) {
        droppedSubclaims += 1;
        next.subclaim = undefined;
      }
    }

    return next;
  });

  let summary = analysis.summary;
  if (CONFIDENCE_PATTERN.test(summary)) {
    summary = summary.replace(CONFIDENCE_PATTERN, "").replace(/\s{2,}/g, " ").trim();
    corrections.push(
      "A numeric confidence figure was removed from the explanation. ProofPulse does not express confidence as a percentage.",
    );
  }

  if (droppedQuotes > 0) {
    corrections.push(
      `${droppedQuotes} ${droppedQuotes === 1 ? "quotation was" : "quotations were"} removed because the text does not appear in the material retrieved from the source.`,
    );
  }

  if (droppedSubclaims > 0) {
    corrections.push(
      `${droppedSubclaims} source ${droppedSubclaims === 1 ? "link was" : "links were"} dropped because they pointed at a part of the claim that was not listed.`,
    );
  }

  const subclaims = analysis.subclaims.map((value) => truncate(value.trim(), MAX_SUBCLAIM_LENGTH));

  return {
    analysis: { ...analysis, summary, evidence, subclaims },
    corrections,
  };
}

/**
 * The consistency checks themselves. Every rule compares model text with the
 * server's own retrieval record, never with another model's opinion.
 */
export function validateModelAnalysis(
  analysis: ModelAnalysis,
  sources: RetrievedSource[],
  claim: string,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const byId = new Map(sources.map((source) => [source.id, source]));
  const seen = new Set<string>();

  for (const entry of analysis.evidence) {
    const id = entry.sourceId.trim();
    if (!byId.has(id)) {
      issues.push({
        code: "unknown_source",
        sourceId: id,
        message: `"${id}" is not one of the retrieved sources. Use only the source identifiers given.`,
      });
      continue;
    }
    if (seen.has(id)) {
      issues.push({
        code: "duplicate_source",
        sourceId: id,
        message: `${id} is listed more than once. Each source may appear only once, with one relationship.`,
      });
    }
    seen.add(id);
  }

  const mapped = analysis.evidence.filter((entry) => byId.has(entry.sourceId.trim()));
  const decisive = mapped.filter((entry) => isDecisive(entry, byId));
  const supports = decisive.filter((entry) => entry.relationship === "supports").length;
  const contradicts = decisive.filter((entry) => entry.relationship === "contradicts").length;

  if (analysis.assessment === "Supported" && (supports === 0 || contradicts > 0)) {
    issues.push({
      code: "verdict_conflict",
      message:
        "The verdict says the claim is supported, but the evidence you mapped does not back that: " +
        `${supports} source(s) support it and ${contradicts} challenge it. Either correct the verdict or map the evidence you meant.`,
    });
  }

  if (analysis.assessment === "Contradicted" && (contradicts === 0 || supports > 0)) {
    issues.push({
      code: "verdict_conflict",
      message:
        "The verdict says the claim is contradicted, but the evidence you mapped does not back that: " +
        `${contradicts} source(s) contradict it and ${supports} support it. Either correct the verdict or map the evidence you meant.`,
    });
  }

  const mappedRecords = mapped
    .map((entry) => byId.get(entry.sourceId.trim()))
    .filter((source): source is RetrievedSource => source !== undefined);
  const noneRead =
    mappedRecords.length > 0 &&
    mappedRecords.every((source) => source.verification.status !== "content_verified");
  const anyKnownUnreadable = mappedRecords.some(
    (source) => source.verification.status === "inaccessible",
  );
  if (
    (analysis.assessment === "Supported" || analysis.assessment === "Contradicted") &&
    noneRead &&
    anyKnownUnreadable
  ) {
    issues.push({
      code: "unverified_basis",
      message:
        "At least one cited source could not be read from the page itself, only from the search result. " +
        "Do not present the claim as settled; say what could not be read.",
    });
  }

  const hasVerified = sources.some((source) => source.verification.status === "content_verified");
  if (!hasVerified && VERIFICATION_LANGUAGE.test(analysis.summary)) {
    issues.push({
      code: "overclaim_language",
      message:
        "The explanation uses confirmation language, but no source page was actually read. " +
        "Describe what the search results report instead of saying something is confirmed or verified.",
    });
  }

  const corpus = numberCorpus(sources);
  const untraceable = materialNumbers(analysis.summary).filter(
    (token) => !traceable(token, corpus, claim),
  );
  if (untraceable.length > 0) {
    issues.push({
      code: "numeric_untraceable",
      message:
        `These figures in the explanation do not appear in any retrieved source text: ${untraceable.join(", ")}. ` +
        "Remove them, or state which source reports them and what that source counts.",
    });
  }

  const stated = verdictWordIn(analysis.summary);
  if (stated) {
    const verdict = analysis.assessment;
    const expected =
      verdict === "Supported"
        ? "supported"
        : verdict === "Contradicted"
          ? "contradicted"
          : verdict === "Insufficient evidence"
            ? "insufficient"
            : "mixed";
    if (stated !== expected && !(stated === "mixed" && expected === "insufficient")) {
      issues.push({
        code: "verdict_summary_conflict",
        message:
          `The verdict is "${verdict}" but the explanation reads as "${stated}". Make them agree.`,
      });
    }
  }

  const hasConflict = supports > 0 && contradicts > 0;
  if (
    (hasConflict || analysis.assessment === "Mixed evidence") &&
    !CONFLICT_LANGUAGE.test(analysis.summary)
  ) {
    issues.push({
      code: "conflict_not_acknowledged",
      message:
        "The sources pull in different directions, but the explanation does not say which parts disagree or why. Name the disagreement.",
    });
  }

  for (const entry of analysis.evidence) {
    if (entry.quote && !byId.has(entry.sourceId.trim())) {
      issues.push({
        code: "invented_quote",
        sourceId: entry.sourceId.trim(),
        message: `The quotation for ${entry.sourceId} cannot be checked against any retrieved source.`,
      });
    }
  }

  for (const entry of analysis.evidence) {
    if (entry.subclaim && !analysis.subclaims.some((value) => sameSubclaim(value, entry.subclaim as string))) {
      issues.push({
        code: "unsupported_subclaim",
        sourceId: entry.sourceId.trim(),
        message: `"${truncate(entry.subclaim, 80)}" is not one of the listed parts of the claim.`,
      });
    }
  }

  return issues;
}

/** Runs both deterministic passes and reports what is left for the model. */
export function validateAnalysis(
  analysis: ModelAnalysis,
  sources: RetrievedSource[],
  claim: string,
): ValidationOutcome {
  const corrected = applyDeterministicCorrections(analysis, sources);
  const issues = validateModelAnalysis(corrected.analysis, sources, claim);
  return { analysis: corrected.analysis, corrections: corrected.corrections, issues };
}
