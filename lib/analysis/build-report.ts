import {
  MAX_EVIDENCE_ITEMS,
  MAX_LIMITATIONS,
  MAX_QUOTE_LENGTH,
  MAX_RELEVANCE_LENGTH,
  MAX_SUBCLAIMS,
  MAX_SUBCLAIM_LENGTH,
  MAX_SUMMARY_LENGTH,
  MAX_UNKNOWNS,
} from "@/lib/constants";
import type { AssessmentResult } from "@/lib/analysis/assess-evidence";
import type { ModelAnalysis } from "@/lib/analysis/report-schema";
import type {
  Assessment,
  EvidenceItem,
  EvidenceReport,
  QuoteKind,
  RetrievalProvider,
  RetrievedSource,
} from "@/lib/types";
import {
  dedupeStrings,
  hostnameOf,
  registrableDomain,
  textContainsQuote,
  truncate,
} from "@/lib/validation";

const SCOPE_LIMITATION =
  "This brief reflects only the sources returned by the configured search provider in a single run. It is not a systematic review.";

const EMPTY_UNKNOWNS = [
  "No specific open questions were identified, which does not mean the evidence is complete.",
];

type ReportMeta = {
  model: string | null;
  retrieval: RetrievalProvider;
  analyzedAt: string | null;
  searchQueries: string[];
};

/**
 * A source whose page could not be opened is kept in the brief but may not carry
 * a verdict on its own: an unreadable page is a lead, not proof.
 */
function isDecisive(item: EvidenceItem): boolean {
  return item.verificationStatus !== "inaccessible";
}

/**
 * The model may suggest a verdict, but the relationships it actually mapped to
 * server-owned, openable sources decide whether that verdict is defensible.
 */
export function reconcileAssessment(
  proposed: Assessment,
  items: EvidenceItem[],
): Assessment {
  const decisive = items.filter(isDecisive);
  if (decisive.length === 0) return "Insufficient evidence";

  const supports = decisive.filter((item) => item.relationship === "supports").length;
  const contradicts = decisive.filter(
    (item) => item.relationship === "contradicts",
  ).length;

  if (proposed === "Supported") {
    if (supports === 0) return "Insufficient evidence";
    if (contradicts > 0) return "Mixed evidence";
    return "Supported";
  }

  if (proposed === "Contradicted") {
    if (contradicts === 0) return "Insufficient evidence";
    if (supports > 0) return "Mixed evidence";
    return "Contradicted";
  }

  return proposed;
}

/** Chooses the most provable text to show, and labels where it came from. */
function quoteFor(
  source: RetrievedSource,
  modelQuote: string | undefined,
): { sourceExcerpt?: string; quoteKind?: QuoteKind } {
  const pageText = `${source.pageQuote ?? ""} ${source.pageText ?? ""}`.trim();

  if (modelQuote) {
    const fromPage = pageText.length > 0 && textContainsQuote(pageText, modelQuote);
    return {
      sourceExcerpt: truncate(modelQuote, MAX_QUOTE_LENGTH),
      quoteKind: fromPage ? "page" : "search_snippet",
    };
  }

  if (source.pageQuote) {
    return { sourceExcerpt: source.pageQuote, quoteKind: "page" };
  }

  if (source.excerpt) {
    return { sourceExcerpt: truncate(source.excerpt, 900), quoteKind: "search_snippet" };
  }

  return {};
}

type MappedEvidence = {
  items: EvidenceItem[];
  /** Citations the model made that the retrieval record cannot support. */
  unknownCitations: string[];
  duplicateCitations: number;
};

function mapEvidence(
  analysis: ModelAnalysis,
  sources: RetrievedSource[],
): MappedEvidence {
  const byId = new Map(sources.map((source) => [source.id, source]));
  const seen = new Set<string>();
  const unknownCitations: string[] = [];
  let duplicateCitations = 0;
  const items: EvidenceItem[] = [];

  for (const entry of analysis.evidence) {
    const id = entry.sourceId.trim();
    const source = byId.get(id);
    if (!source) {
      unknownCitations.push(id);
      continue;
    }
    if (seen.has(source.id)) {
      duplicateCitations += 1;
      continue;
    }
    seen.add(source.id);

    const quote = quoteFor(source, entry.quote);

    const item: EvidenceItem = {
      id: source.id,
      title: source.title,
      publisher: source.publisher,
      url: source.url,
      date: source.date,
      relevance: truncate(entry.relevance.trim(), MAX_RELEVANCE_LENGTH),
      relationship: entry.relationship,
      verificationStatus: source.verification.status,
      verificationReason: source.verification.reason,
      checkedAt: source.verification.checkedAt,
      sourceType: source.sourceType,
      subclaim: entry.subclaim ?? null,
    };

    if (source.verification.resolvedUrl) {
      item.resolvedUrl = source.verification.resolvedUrl;
    }
    if (quote.sourceExcerpt) {
      item.sourceExcerpt = quote.sourceExcerpt;
      item.quoteKind = quote.quoteKind;
    }

    items.push(item);
    if (items.length >= MAX_EVIDENCE_ITEMS) break;
  }

  return { items, unknownCitations, duplicateCitations };
}

/** How many distinct publishers supply direct evidence, for corroboration honesty. */
function independentPublisherCount(items: EvidenceItem[]): number {
  const domains = new Set<string>();
  for (const item of items) {
    if (!isDecisive(item)) continue;
    if (item.relationship === "context") continue;
    const host = hostnameOf(item.resolvedUrl ?? item.url);
    if (host) domains.add(registrableDomain(host));
  }
  return domains.size;
}

function verificationLimitation(sources: RetrievedSource[]): string | null {
  if (sources.length === 0) return null;
  const read = sources.filter(
    (source) => source.verification.status === "content_verified",
  ).length;
  const blocked = sources.filter(
    (source) => source.verification.status === "inaccessible",
  ).length;

  if (read === 0 && blocked === 0) {
    return "No source page was opened for this run, so every quotation is text the search provider returned, not a verified line from the article.";
  }

  const parts = [
    `The page itself was read for ${read} of ${sources.length} sources.`,
    blocked > 0 ? `${blocked} could not be opened and is not treated as proof.` : null,
    read < sources.length
      ? "Anything cited from an unread page comes from the search result only."
      : null,
  ].filter(Boolean);

  return parts.join(" ");
}

/**
 * Deterministic verdict qualification. Anything the model was asked to fix and
 * did not is resolved here, in the reader's favour, rather than passed through.
 */
function qualifyVerdict(
  base: Assessment,
  codes: Set<string>,
  notes: string[],
): Assessment {
  let assessment = base;

  if (codes.has("verdict_conflict")) {
    notes.push(
      "The verdict follows the evidence mapped to real sources, not the label the model first proposed.",
    );
  }

  if (
    codes.has("verdict_summary_conflict") &&
    (assessment === "Supported" || assessment === "Contradicted")
  ) {
    assessment = "Mixed evidence";
    notes.push(
      "The explanation and the verdict still disagreed after one correction attempt, so the verdict is presented as partly true rather than settled.",
    );
  }

  if (
    codes.has("numeric_untraceable") &&
    (assessment === "Supported" || assessment === "Contradicted")
  ) {
    assessment = "Mixed evidence";
    notes.push(
      "A figure in the explanation could not be found in any retrieved source text, so this brief does not present that figure as settled.",
    );
  }

  if (codes.has("unverified_basis")) {
    notes.push(
      "At least one cited source could not be read from the page itself, so it is kept as a lead rather than proof.",
    );
  }

  if (codes.has("conflict_not_acknowledged")) {
    notes.push(
      "The sources pull in different directions; read the linked sources to see which part of the claim each one addresses.",
    );
  }

  return assessment;
}

export function buildLiveReport(
  claim: string,
  result: AssessmentResult,
  sources: RetrievedSource[],
  meta: ReportMeta,
): EvidenceReport {
  const analysis = result.analysis;
  const mapped = mapEvidence(analysis, sources);
  const items = mapped.items;

  const supportingEvidence = items.filter((item) => item.relationship === "supports");
  const contradictingOrContextEvidence = items.filter(
    (item) => item.relationship !== "supports",
  );

  const reconciled = reconcileAssessment(analysis.assessment, items);
  const notes: string[] = [...result.corrections];

  const unresolvedCodes = new Set(result.issues.map((issue) => issue.code));
  const assessment = qualifyVerdict(reconciled, unresolvedCodes, notes);

  if (mapped.unknownCitations.length > 0) {
    notes.push(
      `${mapped.unknownCitations.length} citation ${mapped.unknownCitations.length === 1 ? "referenced" : "referenced"} a source that retrieval never returned (${[...new Set(mapped.unknownCitations)].join(", ")}), so it was excluded.`,
    );
  }
  if (mapped.duplicateCitations > 0) {
    notes.push(
      `${mapped.duplicateCitations} duplicate citation ${mapped.duplicateCitations === 1 ? "was" : "were"} removed; each source appears once.`,
    );
  }

  const independentPublishers = independentPublisherCount(items);
  const decisiveCount = items.filter(isDecisive).length;

  const limitations = dedupeStrings(
    [
      ...analysis.limitations.map((value) => truncate(value, 400)),
      verificationLimitation(sources),
      decisiveCount < items.length
        ? "Sources that could not be opened were left out of the verdict but are still listed."
        : null,
      assessment !== "Insufficient evidence" && independentPublishers <= 1
        ? "Only one publisher supplied direct evidence. That is a single account, not independent corroboration."
        : null,
      SCOPE_LIMITATION,
    ].filter((value): value is string => Boolean(value)),
    MAX_LIMITATIONS,
  );

  const unknowns = dedupeStrings(
    analysis.unknowns.map((value) => truncate(value, 400)),
    MAX_UNKNOWNS,
  );

  const subclaims = dedupeStrings(
    analysis.subclaims.map((value) => truncate(value.trim(), MAX_SUBCLAIM_LENGTH)),
    MAX_SUBCLAIMS,
  );

  return {
    claim: truncate(claim, 600),
    assessment,
    summary: truncate(analysis.summary.trim(), MAX_SUMMARY_LENGTH),
    supportingEvidence,
    contradictingOrContextEvidence,
    unknowns: unknowns.length > 0 ? unknowns : EMPTY_UNKNOWNS,
    limitations,
    mode: "live",
    analyzedAt: meta.analyzedAt,
    model: meta.model,
    retrieval: meta.retrieval,
    searchQueries: meta.searchQueries,
    ...(subclaims.length > 0 ? { subclaims } : {}),
    ...(notes.length > 0 ? { consistencyNotes: notes.slice(0, 6) } : {}),
    independentPublishers,
  };
}

/**
 * Used when retrieval legitimately returns nothing. No model assessment is
 * requested here: absence of results is not evidence for or against a claim.
 */
export function buildNoSourcesReport(
  claim: string,
  meta: ReportMeta,
): EvidenceReport {
  return {
    claim: truncate(claim, 600),
    assessment: "Insufficient evidence",
    summary:
      "No relevant sources were retrieved for this claim. That does not mean the claim is false; it means this run could not establish a defensible conclusion.",
    supportingEvidence: [],
    contradictingOrContextEvidence: [],
    unknowns: [
      "No sources were retrieved. Try a more specific wording, include names or dates, or check the claim with another source.",
    ],
    limitations: [
      "The search provider returned no usable results for this run.",
      "A missing result is not evidence that a claim is false.",
    ],
    mode: "live",
    analyzedAt: meta.analyzedAt,
    model: meta.model,
    retrieval: meta.retrieval,
    searchQueries: meta.searchQueries,
    independentPublishers: 0,
  };
}
