import { SEARCH_SYSTEM_PROMPT, buildSearchPrompt } from "@/lib/ai/prompts";
import { generateGemma } from "@/lib/ai/gemma";
import { AnalyzeError } from "@/lib/errors";
import type { GroundingChunkWeb, GroundingMetadata } from "@google/genai";
import {
  buildRetrievedSources,
  normalizeQueries,
  type RetrievalOutcome,
} from "@/lib/retrieval/types";
import { looksLikeHostname, truncate } from "@/lib/validation";
import { SEARCH_TIMEOUT_MS } from "@/lib/constants";

/**
 * Builds short, source-attributed notes from grounding supports. These are
 * sentences from the retrieval briefing that the API attributed to a chunk —
 * useful for assessment, but never displayed as source quotations.
 */
function notesByChunk(grounding: GroundingMetadata | null): Map<number, string[]> {
  const notes = new Map<number, string[]>();

  for (const support of grounding?.groundingSupports ?? []) {
    const text = support.segment?.text?.trim();
    if (!text) continue;

    for (const index of support.groundingChunkIndices ?? []) {
      const existing = notes.get(index) ?? [];
      if (!existing.includes(text)) existing.push(text);
      notes.set(index, existing);
    }
  }

  return notes;
}

/**
 * Grounding often reports only the site domain in `title`, and the `uri` is a
 * provider redirect. The publisher is therefore the reported domain, or a
 * title that is itself a hostname — never the redirect host.
 */
function describeChunk(web: GroundingChunkWeb): {
  title: string | null;
  publisher: string | null;
} {
  const reportedTitle = web.title?.trim() || null;
  const reportedDomain = web.domain?.trim() || null;
  const publisher =
    reportedDomain ??
    (reportedTitle && looksLikeHostname(reportedTitle) ? reportedTitle : null);

  const title =
    publisher && reportedTitle?.toLowerCase() === publisher.toLowerCase()
      ? null
      : reportedTitle;

  return { title, publisher };
}

export async function retrieveWithGeminiGrounding(options: {
  claim: string;
  apiKey: string;
  model: string;
  signal?: AbortSignal;
}): Promise<RetrievalOutcome> {
  const result = await generateGemma({
    apiKey: options.apiKey,
    model: options.model,
    capability: "search",
    systemInstruction: SEARCH_SYSTEM_PROMPT,
    parts: [{ text: buildSearchPrompt(options.claim) }],
    useSearch: true,
    signal: options.signal,
    timeoutMs: SEARCH_TIMEOUT_MS,
  });

  const chunks = result.grounding?.groundingChunks ?? [];
  const notes = notesByChunk(result.grounding);

  const sources = buildRetrievedSources(
    chunks.flatMap((chunk, index) => {
      const web = chunk.web;
      if (!web?.uri) return [];
      const attributed = notes.get(index) ?? [];
      const described = describeChunk(web);
      return [
        {
          url: web.uri,
          title: described.title,
          publisher: described.publisher,
          date: null,
          notes:
            attributed.length > 0
              ? truncate(attributed.join(" "), 700)
              : undefined,
        },
      ];
    }),
  );

  if (sources.length === 0 && !result.text.trim()) {
    throw new AnalyzeError(
      "provider_error",
      "The search step returned neither sources nor a summary. Try again, or use a more specific claim.",
    );
  }

  return {
    provider: "gemini-grounding",
    sources,
    briefing: result.text.trim() || null,
    searchQueries: normalizeQueries(result.grounding?.webSearchQueries),
  };
}
