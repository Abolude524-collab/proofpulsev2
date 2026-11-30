import type { AnalyzeErrorCode, AnalyzeErrorPayload } from "@/lib/types";

const MESSAGES: Record<AnalyzeErrorCode, string> = {
  invalid_input: "Enter a claim or choose a screenshot before starting.",
  text_too_long: "That text is longer than the 2,000 character limit. Shorten it and try again.",
  unsupported_image_type:
    "This file type is not supported. Choose a JPEG, PNG, or WebP image.",
  image_too_large: "This image is too large. Choose an image under 8 MB.",
  unreadable_image:
    "We couldn't read that image. Try a different file, or paste the claim as text.",
  image_unsupported:
    "Screenshot reading isn't available for the configured model. Paste the claim as text instead.",
  no_checkable_claim:
    "We couldn't find a checkable factual claim in that input. Try the exact wording of the claim.",
  search_not_configured:
    "Live search isn't configured on this server. Add SEARCH_API_KEY for the selected provider.",
  provider_unauthorized:
    "The AI provider rejected the configured API key. Check the server environment.",
  provider_rate_limited:
    "The AI provider is rate-limiting requests right now. Try again in a moment.",
  provider_timeout: "The request took too long. Try again with a shorter claim.",
  provider_error:
    "We couldn't complete this analysis. Try again, or use text input instead.",
  invalid_model_output:
    "The analysis came back in a format we couldn't use. Try again.",
  rate_limited:
    "Too many requests from this browser. Wait a few minutes and try again.",
  internal_error: "Something went wrong on our side. Try again.",
};

const RETRYABLE: AnalyzeErrorCode[] = [
  "provider_rate_limited",
  "provider_timeout",
  "provider_error",
  "invalid_model_output",
  "rate_limited",
  "internal_error",
];

export class AnalyzeError extends Error {
  readonly code: AnalyzeErrorCode;
  readonly retryable: boolean;

  constructor(code: AnalyzeErrorCode, message?: string) {
    super(message ?? MESSAGES[code]);
    this.name = "AnalyzeError";
    this.code = code;
    this.retryable = RETRYABLE.includes(code);
  }

  toPayload(): AnalyzeErrorPayload {
    return { code: this.code, message: this.message, retryable: this.retryable };
  }
}

export function toSafePayload(error: unknown): AnalyzeErrorPayload {
  if (error instanceof AnalyzeError) return error.toPayload();
  return new AnalyzeError("internal_error").toPayload();
}
