import { z } from "zod";

import { MAX_SOURCES, STEP_TIMEOUT_MS } from "@/lib/constants";
import { AnalyzeError } from "@/lib/errors";
import {
  buildRetrievedSources,
  type RetrievalOutcome,
} from "@/lib/retrieval/types";
import { normalizeSourceDate, truncate } from "@/lib/validation";

const tavilyResultSchema = z.object({
  title: z.string().nullish(),
  url: z.string(),
  content: z.string().nullish(),
  published_date: z.string().nullish(),
});

const tavilyResponseSchema = z.object({
  results: z.array(tavilyResultSchema).default([]),
});

function mapStatus(status: number): AnalyzeError {
  if (status === 401 || status === 403) {
    return new AnalyzeError("provider_unauthorized");
  }
  if (status === 429 || status === 432) {
    return new AnalyzeError("provider_rate_limited");
  }
  return new AnalyzeError("provider_error");
}

async function requestTavily(
  apiKey: string,
  query: string,
  signal: AbortSignal,
): Promise<z.infer<typeof tavilyResponseSchema>> {
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      query,
      search_depth: "basic",
      topic: "general",
      max_results: MAX_SOURCES,
      include_published_date: true,
    }),
    signal,
    cache: "no-store",
  });

  if (!response.ok) {
    throw mapStatus(response.status);
  }

  const json: unknown = await response.json();
  const parsed = tavilyResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new AnalyzeError(
      "provider_error",
      "The search provider returned an unexpected response. Try again.",
    );
  }

  return parsed.data;
}

/**
 * Optional second retrieval adapter. Enabled with SEARCH_PROVIDER=tavily and a
 * SEARCH_API_KEY. Tavily returns a short provider-written snippet per result,
 * which ProofPulse shows as a source excerpt (never as a quotation).
 */
export async function retrieveWithTavily(options: {
  claim: string;
  apiKey: string;
  signal?: AbortSignal;
}): Promise<RetrievalOutcome> {
  const timeout = AbortSignal.timeout(STEP_TIMEOUT_MS);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;

  let data: z.infer<typeof tavilyResponseSchema> | null = null;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      data = await requestTavily(options.apiKey, options.claim, signal);
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      const isRetryable =
        error instanceof AnalyzeError &&
        (error.code === "provider_rate_limited" || error.code === "provider_error");
      if (attempt === 0 && isRetryable && !signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, 900));
        continue;
      }
      break;
    }
  }

  if (!data) {
    if (
      lastError instanceof Error &&
      (lastError.name === "AbortError" || lastError.name === "TimeoutError")
    ) {
      throw new AnalyzeError("provider_timeout");
    }
    if (lastError instanceof AnalyzeError) throw lastError;
    throw new AnalyzeError("provider_error");
  }

  const sources = buildRetrievedSources(
    data.results.map((result) => ({
      url: result.url,
      title: result.title ?? null,
      date: normalizeSourceDate(result.published_date),
      excerpt: result.content ? truncate(result.content, 700) : undefined,
    })),
  );

  return {
    provider: "tavily",
    sources,
    briefing: null,
    searchQueries: [options.claim],
  };
}
