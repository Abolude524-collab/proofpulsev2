import type { AnalyzeErrorCode, AnalyzeErrorPayload } from "./types";

/**
 * Client-safe copy for every failure the analysis API can report.
 *
 * Server-only wording from the web app is intentionally replaced here: a phone
 * user cannot inspect `SEARCH_API_KEY` or the hosting environment, so those two
 * codes describe what the person can actually do instead.
 */
export const ERROR_MESSAGES: Record<AnalyzeErrorCode, string> = {
  invalid_input: "Enter a claim or choose a screenshot before starting.",
  text_too_long: "That text is longer than the 2,000 character limit. Shorten it and try again.",
  unsupported_image_type:
    "This file type is not supported. Choose a JPEG, PNG, or WebP image.",
  image_too_large: "This image is too large. Choose an image under 8 MB.",
  unreadable_image:
    "We couldn't read that image. Try a different file, or paste the claim as text.",
  image_unsupported:
    "Screenshot reading isn't available right now. Paste the claim as text instead.",
  no_checkable_claim:
    "We couldn't find a checkable factual claim in that input. Try the exact wording of the claim.",
  search_not_configured:
    "Live search isn't available right now. Try a sample report or come back later.",
  provider_unauthorized:
    "The analysis service isn't available right now. Try again later.",
  provider_rate_limited:
    "The analysis service is rate-limiting requests right now. Try again in a moment.",
  provider_timeout: "The request took too long. Try again with a shorter claim.",
  provider_error:
    "We couldn't complete this analysis. Try again, or use text input instead.",
  invalid_model_output:
    "The analysis came back in a format we couldn't use. Try again.",
  rate_limited:
    "Too many requests from this device. Wait a few minutes and try again.",
  internal_error: "Something went wrong on our side. Try again.",
};

const RETRYABLE: readonly AnalyzeErrorCode[] = [
  "provider_rate_limited",
  "provider_timeout",
  "provider_error",
  "invalid_model_output",
  "rate_limited",
  "internal_error",
];

export function isRetryableCode(code: AnalyzeErrorCode): boolean {
  return RETRYABLE.includes(code);
}

export function errorMessage(code: AnalyzeErrorCode): string {
  return ERROR_MESSAGES[code] ?? ERROR_MESSAGES.internal_error;
}

/** Normalizes an unknown throwable into the payload shape the UI renders. */
export function toErrorPayload(
  error: unknown,
  fallback: AnalyzeErrorCode = "internal_error",
): AnalyzeErrorPayload {
  if (typeof error === "object" && error !== null) {
    const candidate = error as Partial<AnalyzeErrorPayload>;
    if (typeof candidate.code === "string" && candidate.code in ERROR_MESSAGES) {
      const code = candidate.code as AnalyzeErrorCode;
      return {
        code,
        message:
          typeof candidate.message === "string" && candidate.message.trim()
            ? candidate.message
            : errorMessage(code),
        retryable:
          typeof candidate.retryable === "boolean"
            ? candidate.retryable
            : isRetryableCode(code),
      };
    }
  }

  return {
    code: fallback,
    message: errorMessage(fallback),
    retryable: isRetryableCode(fallback),
  };
}
