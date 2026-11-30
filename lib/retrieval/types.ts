import { MAX_SOURCES } from "@/lib/constants";
import type { RetrievedSource, SourceVerification } from "@/lib/types";
import {
  dedupeStrings,
  hostnameOf,
  inferSourceType,
  isOpaqueSourceHost,
  isValidHttpUrl,
} from "@/lib/validation";

export type RetrievalOutcome = {
  provider: "gemini-grounding" | "tavily";
  sources: RetrievedSource[];
  /** Model-written synthesis produced during grounding. Never shown as a quotation. */
  briefing: string | null;
  searchQueries: string[];
};

/**
 * Publisher fallback for records whose provider metadata is missing. Redirect
 * hosts are rejected so a provider URL is never shown as the publisher.
 */
function publisherFallback(url: string): string | null {
  const host = hostnameOf(url);
  return host && !isOpaqueSourceHost(host) ? host : null;
}

/** The honest starting point: provider metadata only, page never opened. */
export function unverifiedRecord(): SourceVerification {
  return {
    status: "unverified",
    reason: "provider_metadata_only",
    checkedAt: null,
  };
}

export function buildRetrievedSources(
  candidates: {
    url: string | null | undefined;
    title?: string | null;
    publisher?: string | null;
    date?: string | null;
    excerpt?: string;
    notes?: string;
  }[],
  retrievedAt: string = new Date().toISOString(),
): RetrievedSource[] {
  const seen = new Set<string>();
  const sources: RetrievedSource[] = [];

  for (const candidate of candidates) {
    const url = candidate.url?.trim() ?? "";
    if (!isValidHttpUrl(url)) continue;
    if (seen.has(url)) continue;
    seen.add(url);

    const declaredPublisher = candidate.publisher?.trim() || null;
    const publisher =
      declaredPublisher && !isOpaqueSourceHost(declaredPublisher)
        ? declaredPublisher
        : publisherFallback(url);

    const host = hostnameOf(url);

    const source: RetrievedSource = {
      id: `s${sources.length + 1}`,
      url,
      title: candidate.title?.trim() || null,
      publisher,
      date: candidate.date ?? null,
      retrievedAt,
      sourceType: inferSourceType(host, publisher),
      verification: unverifiedRecord(),
    };

    if (candidate.excerpt?.trim()) {
      source.excerpt = candidate.excerpt.trim();
    }
    if (candidate.notes?.trim()) {
      source.notes = candidate.notes.trim();
    }

    sources.push(source);
    if (sources.length >= MAX_SOURCES) break;
  }

  return sources;
}

export function normalizeQueries(values: string[] | undefined): string[] {
  if (!values) return [];
  return dedupeStrings(
    values.map((value) => value.trim()).filter(Boolean),
    5,
  );
}
