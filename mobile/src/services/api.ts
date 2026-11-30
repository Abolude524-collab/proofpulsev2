import { MAX_TEXT_LENGTH } from "../shared/constants";
import type { SampleKind } from "../shared/demo";
import { errorMessage, toErrorPayload } from "../shared/errors";
import {
  ASSESSMENTS,
  type AnalyzeErrorPayload,
  type AnalyzeStage,
  type AnalyzeStreamEvent,
  type Assessment,
  type EvidenceReport,
} from "../shared/types";

/**
 * API client for `POST /api/analyze`.
 *
 * The route answers in one of two ways:
 * - Live mode: `application/x-ndjson`, one JSON event per line, streamed while
 *   the pipeline runs (`stage` → `stage` → `stage` → `result` | `error`).
 * - Demo mode (no provider key): a single `application/json` body
 *   `{ report, demo: true }`.
 *
 * React Native's `fetch` has no `ReadableStream`, so the stream is read with
 * `XMLHttpRequest` and incremental `responseText` reads from `onprogress`.
 * Every complete newline-delimited chunk is parsed on arrival, which is what
 * lets the UI move through stages instead of waiting for the whole report.
 */

/**
 * Expo inlines environment variables at build time, and only the ones prefixed
 * with `EXPO_PUBLIC_`. The value must be read through a direct member
 * expression (`process.env.EXPO_PUBLIC_API_URL`); destructuring `process.env`
 * yields an empty object in a release bundle.
 *
 * Note that `localhost` points at the phone itself. Android emulators reach the
 * host through `http://10.0.2.2:3000`, and a physical device needs the LAN IP.
 */
const DEFAULT_API_BASE_URL = "http://localhost:3000";

function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  const trimmed = typeof configured === "string" ? configured.trim() : "";
  const base = trimmed.length > 0 ? trimmed : DEFAULT_API_BASE_URL;
  return base.replace(/\/+$/, "");
}

export const API_BASE_URL = resolveApiBaseUrl();
export const ANALYZE_ENDPOINT = `${API_BASE_URL}/api/analyze`;

/**
 * The route allows up to 400s of work, so the client must not give up before the
 * server does. A real server-side timeout arrives as an `error` event on the
 * stream; this budget only covers a transport that goes silent.
 */
export const REQUEST_TIMEOUT_MS = 420_000;

export type AnalyzeParams = {
  text?: string;
  imageUri?: string;
  sample?: SampleKind;
};

export type AnalyzeCallbacks = {
  onStage: (stage: AnalyzeStage) => void;
  onResult: (report: EvidenceReport) => void;
  onError: (error: AnalyzeErrorPayload) => void;
};

const NETWORK_ERROR: AnalyzeErrorPayload = {
  code: "internal_error",
  message:
    "We couldn't reach the analysis service. Check your connection and try again.",
  retryable: true,
};

const TIMEOUT_ERROR: AnalyzeErrorPayload = {
  code: "provider_timeout",
  message: errorMessage("provider_timeout"),
  retryable: true,
};

const MALFORMED_ERROR: AnalyzeErrorPayload = {
  code: "invalid_model_output",
  message: errorMessage("invalid_model_output"),
  retryable: true,
};

function isStage(value: unknown): value is AnalyzeStage {
  return (
    value === "extracting" || value === "retrieving" || value === "assessing"
  );
}

function isAssessment(value: unknown): value is Assessment {
  return (
    typeof value === "string" &&
    (ASSESSMENTS as readonly string[]).includes(value)
  );
}

function isErrorPayload(value: unknown): value is AnalyzeErrorPayload {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.code === "string" &&
    typeof candidate.message === "string" &&
    typeof candidate.retryable === "boolean"
  );
}

/**
 * Structural check on the parts of a report the UI reads immediately. The
 * server owns report shape; this only stops a truncated or foreign payload
 * from reaching the render tree.
 */
function isReport(value: unknown): value is EvidenceReport {
  if (!value || typeof value !== "object") return false;
  const report = value as Record<string, unknown>;
  return (
    typeof report.claim === "string" &&
    isAssessment(report.assessment) &&
    typeof report.summary === "string" &&
    Array.isArray(report.supportingEvidence) &&
    Array.isArray(report.contradictingOrContextEvidence) &&
    Array.isArray(report.unknowns) &&
    Array.isArray(report.limitations) &&
    (report.mode === "live" || report.mode === "sample") &&
    (report.analyzedAt === null || typeof report.analyzedAt === "string") &&
    (report.model === null || typeof report.model === "string") &&
    (report.retrieval === "gemini-grounding" ||
      report.retrieval === "tavily" ||
      report.retrieval === "sample") &&
    Array.isArray(report.searchQueries)
  );
}

function statusError(status: number): AnalyzeErrorPayload {
  if (status === 413) return toErrorPayload({ code: "image_too_large" });
  if (status === 429) return toErrorPayload({ code: "rate_limited" });
  if (status >= 400 && status < 500) {
    return toErrorPayload({ code: "invalid_input" });
  }
  return toErrorPayload({ code: "internal_error" });
}

/** Picker output can be a `file://` URI, so the type comes from the extension. */
function mimeTypeForUri(uri: string): string {
  const path = uri.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
  if (path.endsWith(".png")) return "image/png";
  if (path.endsWith(".webp")) return "image/webp";
  if (path.endsWith(".heic")) return "image/heic";
  if (path.endsWith(".heif")) return "image/heif";
  return "image/jpeg";
}

function fileNameForMime(mime: string): string {
  const extension = mime.split("/")[1] ?? "jpeg";
  return `photo.${extension === "jpeg" ? "jpg" : extension}`;
}

function validateParams(params: AnalyzeParams): AnalyzeErrorPayload | null {
  const text = params.text?.trim() ?? "";
  const hasImage = Boolean(params.imageUri);
  const hasSample = params.sample === "mixed" || params.sample === "insufficient";

  if (text.length > 0 && hasImage) {
    return {
      code: "invalid_input",
      message: "Choose either text or a screenshot, not both.",
      retryable: false,
    };
  }

  if (text.length === 0 && !hasImage && !hasSample) {
    return toErrorPayload({ code: "invalid_input" });
  }

  if (text.length > MAX_TEXT_LENGTH) {
    return toErrorPayload({ code: "text_too_long" });
  }

  return null;
}

function buildFormData(params: AnalyzeParams): FormData {
  const form = new FormData();
  const text = params.text?.trim() ?? "";

  if (text.length > 0) {
    form.append("text", text);
  }

  if (params.imageUri) {
    const mime = mimeTypeForUri(params.imageUri);
    // React Native's FormData accepts a file descriptor object for uploads.
    // The DOM `Blob` type is only the nearest TypeScript stand-in for it.
    const file = {
      uri: params.imageUri,
      type: mime,
      name: fileNameForMime(mime),
    };
    form.append("image", file as unknown as Blob);
  }

  if (params.sample) {
    form.append("sample", params.sample);
  }

  return form;
}

/**
 * Starts a request and reports progress through its callbacks.
 *
 * Exactly one of `onResult` / `onError` runs per call, and neither runs after
 * the caller aborts through `signal` — cancellation is owned by the caller's
 * state machine, so an abort is not surfaced as a failure.
 */
export function analyzeStream(
  params: AnalyzeParams,
  callbacks: AnalyzeCallbacks,
  signal?: AbortSignal,
): void {
  const invalid = validateParams(params);
  if (invalid) {
    callbacks.onError(invalid);
    return;
  }

  if (signal?.aborted) return;

  const xhr = new XMLHttpRequest();

  let settled = false;
  let canceled = false;
  /** Number of characters already copied out of `xhr.responseText`. */
  let consumed = 0;
  /** Trailing text that has not been terminated by a newline yet. */
  let buffer = "";
  let responseMode: "unknown" | "ndjson" | "json" = "unknown";

  const cleanup = () => {
    if (signal) signal.removeEventListener("abort", handleSignalAbort);
  };

  function handleSignalAbort(): void {
    canceled = true;
    try {
      xhr.abort();
    } catch {
      // The request had already finished.
    }
  }

  const fail = (payload: AnalyzeErrorPayload) => {
    if (settled) return;
    settled = true;
    cleanup();
    callbacks.onError(payload);
  };

  const succeed = (report: EvidenceReport) => {
    if (settled) return;
    settled = true;
    cleanup();
    callbacks.onResult(report);
  };

  const handleEvent = (line: string) => {
    let event: AnalyzeStreamEvent;
    try {
      event = JSON.parse(line) as AnalyzeStreamEvent;
    } catch {
      // A partial or unrelated line never invalidates the rest of the stream.
      return;
    }
    if (!event || typeof event !== "object") return;

    if (event.type === "stage") {
      if (isStage(event.stage)) callbacks.onStage(event.stage);
      return;
    }

    if (event.type === "error") {
      fail(isErrorPayload(event.error) ? event.error : MALFORMED_ERROR);
      return;
    }

    if (event.type === "result") {
      if (isReport(event.report)) {
        succeed(event.report);
      } else {
        fail(MALFORMED_ERROR);
      }
    }
  };

  /**
   * `responseText` is the whole body received so far, so only the newly arrived
   * slice is appended and complete lines are removed from the buffer.
   */
  const consumeResponseText = (final: boolean) => {
    const text = xhr.responseText ?? "";

    if (text.length > consumed) {
      buffer += text.slice(consumed);
      consumed = text.length;
    }

    let newline = buffer.indexOf("\n");
    while (newline !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) handleEvent(line);
      if (settled) return;
      newline = buffer.indexOf("\n");
    }

    if (final) {
      const rest = buffer.trim();
      buffer = "";
      if (rest) handleEvent(rest);
    }
  };

  /** Handles the demo body (`{ report, demo }`) and JSON error bodies. */
  const consumeJsonBody = (status: number) => {
    const text = xhr.responseText ?? "";

    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }

    if (body && typeof body === "object") {
      const record = body as Record<string, unknown>;
      if (isErrorPayload(record.error)) {
        fail(record.error);
        return;
      }
      if (isReport(record.report)) {
        succeed(record.report);
        return;
      }
    }

    fail(status >= 400 ? statusError(status) : MALFORMED_ERROR);
  };

  xhr.onreadystatechange = () => {
    if (settled || canceled) return;
    // HEADERS_RECEIVED: pick the parser before any chunk is processed.
    if (xhr.readyState !== 2) return;

    if (xhr.status >= 400) {
      responseMode = "json";
      return;
    }

    const contentType = (xhr.getResponseHeader("content-type") ?? "").toLowerCase();
    responseMode = contentType.includes("application/x-ndjson") ? "ndjson" : "json";
  };

  xhr.onprogress = () => {
    if (settled || canceled || responseMode === "json") return;
    consumeResponseText(false);
  };

  xhr.onload = () => {
    if (settled || canceled) return;
    // Flush whatever is left, then fall back to a whole-body JSON read. This
    // covers demo mode, error bodies and a stream that arrived in one chunk.
    consumeResponseText(true);
    if (settled) return;
    consumeJsonBody(xhr.status);
  };

  xhr.onerror = () => {
    if (canceled) return;
    fail(NETWORK_ERROR);
  };

  xhr.ontimeout = () => {
    if (canceled) return;
    fail(TIMEOUT_ERROR);
  };

  xhr.onabort = () => {
    if (settled) return;
    settled = true;
    cleanup();
  };

  if (signal) signal.addEventListener("abort", handleSignalAbort);

  xhr.open("POST", ANALYZE_ENDPOINT);
  xhr.timeout = REQUEST_TIMEOUT_MS;
  // The boundary type is set by the platform; only the accepted response
  // formats are declared here.
  xhr.setRequestHeader("Accept", "application/json, application/x-ndjson");
  xhr.responseType = "text";
  xhr.send(buildFormData(params));
}
