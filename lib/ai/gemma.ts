import {
  ApiError,
  GoogleGenAI,
  type GenerateContentConfig,
  type GenerateContentResponse,
  type GroundingMetadata,
} from "@google/genai";

import { STEP_TIMEOUT_MS } from "@/lib/constants";
import { AnalyzeError } from "@/lib/errors";

export type GemmaCapability = "claim" | "image" | "search" | "assessment";

export type GemmaPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

export type GemmaCallOptions = {
  apiKey: string;
  model: string;
  capability: GemmaCapability;
  systemInstruction: string;
  parts: GemmaPart[];
  useSearch?: boolean;
  jsonMode?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
};

export type GemmaResult = {
  text: string;
  grounding: GroundingMetadata | null;
};

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | null = null;

function getClient(apiKey: string): GoogleGenAI {
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedKey = apiKey;
  }
  return cachedClient;
}

function capabilityMessage(capability: GemmaCapability): string {
  switch (capability) {
    case "search":
      return "Search grounding was rejected for the configured model. Check GEMMA_MODEL, or set SEARCH_PROVIDER=tavily with a SEARCH_API_KEY.";
    case "assessment":
      return "The configured Gemma model rejected the assessment request. Check GEMMA_MODEL and that the API key can use it.";
    case "image":
      return "Screenshot reading isn't available for the configured model. Paste the claim as text instead.";
    default:
      return "The configured Gemma model rejected the request. Check GEMMA_MODEL and that the API key can use it.";
  }
}

function isAbort(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === "AbortError") ||
    (error instanceof Error && error.name === "TimeoutError")
  );
}

export function mapProviderError(
  error: unknown,
  capability: GemmaCapability,
): AnalyzeError {
  if (error instanceof AnalyzeError) return error;

  if (isAbort(error)) {
    if (capability === "search") {
      return new AnalyzeError(
        "provider_timeout",
        "The search step took too long. Try again, or set SEARCH_PROVIDER=tavily with a SEARCH_API_KEY for faster retrieval.",
      );
    }
    return new AnalyzeError("provider_timeout");
  }

  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) {
      return new AnalyzeError("provider_unauthorized");
    }
    if (error.status === 429) {
      return new AnalyzeError("provider_rate_limited");
    }
    if (capability === "search") {
      return new AnalyzeError(
        "provider_error",
        `Search grounding failed${error.status ? ` (HTTP ${error.status})` : ""}. Try again, or set SEARCH_PROVIDER=tavily with a SEARCH_API_KEY for a faster, more reliable search.`,
      );
    }
    if (error.status === 400 || error.status === 404) {
      if (capability === "image") {
        return new AnalyzeError("image_unsupported");
      }
      return new AnalyzeError("provider_error", capabilityMessage(capability));
    }
    if (error.status >= 500) {
      if (capability === "assessment") {
        return new AnalyzeError(
          "provider_error",
          "The assessment step failed because the AI provider returned an internal error. Try again.",
        );
      }
      if (capability === "image") {
        return new AnalyzeError(
          "provider_error",
          "The AI provider returned an internal error. Try again, or paste the claim as text.",
        );
      }
      return new AnalyzeError(
        "provider_error",
        "The AI provider returned an internal error. Try again in a moment.",
      );
    }
    return new AnalyzeError("provider_error");
  }

  // Network failures from undici/fetch surface as TypeError.
  if (error instanceof TypeError) {
    if (capability === "search") {
      return new AnalyzeError(
        "provider_error",
        "The search provider could not be reached. Try again, or set SEARCH_PROVIDER=tavily with a SEARCH_API_KEY.",
      );
    }
    return new AnalyzeError("provider_error");
  }

  return new AnalyzeError("internal_error");
}

function shouldRetry(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 429 || error.status >= 500);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Two bounded retries for transient provider failures. Timeouts and validation
 * failures are not retried blindly.
 */
export async function generateGemma(
  options: GemmaCallOptions,
): Promise<GemmaResult> {
  const client = getClient(options.apiKey);
  const timeout = AbortSignal.timeout(options.timeoutMs ?? STEP_TIMEOUT_MS);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;

  const config: GenerateContentConfig = {
    systemInstruction: options.systemInstruction,
    temperature: 0.2,
    abortSignal: signal,
  };

  if (options.useSearch) {
    config.tools = [{ googleSearch: {} }];
  }
  if (options.jsonMode) {
    config.responseMimeType = "application/json";
  }

  let response: GenerateContentResponse | null = null;
  let lastError: unknown = null;

  const maxAttempts = 3;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      response = await client.models.generateContent({
        model: options.model,
        contents: [{ role: "user", parts: options.parts }],
        config,
      });
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      if (
        attempt < maxAttempts - 1 &&
        shouldRetry(error) &&
        !signal.aborted
      ) {
        await sleep(900 * (attempt + 1));
        continue;
      }
      break;
    }
  }

  if (!response) {
    throw mapProviderError(lastError, options.capability);
  }

  return {
    text: response.text ?? "",
    grounding: response.candidates?.[0]?.groundingMetadata ?? null,
  };
}
