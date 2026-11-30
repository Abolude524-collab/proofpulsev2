import { randomUUID } from "node:crypto";

import {
  ACCEPTED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_TEXT_LENGTH,
} from "@/lib/constants";
import { buildLiveReport, buildNoSourcesReport } from "@/lib/analysis/build-report";
import { assessEvidence } from "@/lib/analysis/assess-evidence";
import { extractClaim, type ClaimInput } from "@/lib/analysis/extract-claim";
import { reportSchema } from "@/lib/analysis/report-schema";
import { getServerConfig } from "@/lib/config";
import { getSampleReport, isSampleKind, type SampleKind } from "@/lib/demo";
import { AnalyzeError, toSafePayload } from "@/lib/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { retrieveEvidence } from "@/lib/retrieval";
import type {
  AnalyzeErrorPayload,
  AnalyzeStage,
  EvidenceReport,
} from "@/lib/types";
import { sniffImageMime } from "@/lib/validation";

export const runtime = "nodejs";
// Claim extraction + slow search grounding + the bounded page check + assessment
// can together run past five minutes, so the ceiling is set above that.
export const maxDuration = 400;

const NO_STORE = { "Cache-Control": "no-store" } as const;

type ParsedInput = {
  text: string | null;
  image: { data: string; mimeType: string } | null;
  sample: SampleKind | null;
};

function jsonError(error: AnalyzeError, status: number): Response {
  return Response.json(
    { error: error.toPayload() },
    { status, headers: NO_STORE },
  );
}

function isFileLike(value: unknown): value is File {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as File).arrayBuffer === "function" &&
    typeof (value as File).size === "number"
  );
}

function getClientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "anonymous";
}

async function parseRequest(request: Request): Promise<ParsedInput> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    throw new AnalyzeError(
      "invalid_input",
      "Submit the claim as a form request.",
    );
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_IMAGE_BYTES + 1_048_576
  ) {
    throw new AnalyzeError("image_too_large");
  }

  // With `lib: ["dom", ...]` the global `FormData` is the DOM one, but the
  // server `Request.formData()` resolves to a different (structurally partial)
  // `FormData`, so a direct assignment fails `next build`'s type check. Cast to
  // the DOM `FormData`, whose `get()` returns `File | string | null` — exactly
  // what the readers below already handle.
  let form: FormData;
  try {
    form = (await request.formData()) as unknown as FormData;
  } catch {
    throw new AnalyzeError(
      "invalid_input",
      "We couldn't read that submission. Try again.",
    );
  }

  const rawSample = form.get("sample");
  const sample = isSampleKind(rawSample) ? rawSample : null;

  const rawText = form.get("text");
  const text = typeof rawText === "string" ? rawText.trim() : null;

  const rawImage = form.get("image");
  const file = isFileLike(rawImage) && rawImage.size > 0 ? rawImage : null;

  if (text && file) {
    throw new AnalyzeError(
      "invalid_input",
      "Choose either text or a screenshot, not both.",
    );
  }

  if (!text && !file && !sample) {
    throw new AnalyzeError("invalid_input");
  }

  if (text && text.length > MAX_TEXT_LENGTH) {
    throw new AnalyzeError("text_too_long");
  }

  if (!file) {
    return { text: text || null, image: null, sample };
  }

  if (file.size > MAX_IMAGE_BYTES) {
    throw new AnalyzeError("image_too_large");
  }

  const declaredType = (file.type || "").toLowerCase();
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(declaredType)) {
    throw new AnalyzeError("unsupported_image_type");
  }

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new AnalyzeError("unreadable_image");
  }

  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new AnalyzeError("unreadable_image");
  }

  const sniffed = sniffImageMime(bytes);
  if (!sniffed) {
    throw new AnalyzeError(
      "unsupported_image_type",
      "The file contents do not match a supported image format. Choose a JPEG, PNG, or WebP image.",
    );
  }

  return {
    text: null,
    image: {
      mimeType: sniffed,
      data: Buffer.from(bytes).toString("base64"),
    },
    sample,
  };
}

function encodeEvent(event: unknown): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(event)}\n`);
}

export async function POST(request: Request): Promise<Response> {
  const requestId = randomUUID().slice(0, 8);
  const startedAt = Date.now();

  const limit = checkRateLimit(getClientKey(request));
  if (!limit.allowed) {
    const error = new AnalyzeError("rate_limited");
    return Response.json(
      { error: error.toPayload() },
      {
        status: 429,
        headers: {
          ...NO_STORE,
          "Retry-After": String(limit.retryAfterSeconds),
        },
      },
    );
  }

  let parsed: ParsedInput;
  try {
    parsed = await parseRequest(request);
  } catch (error) {
    const safe =
      error instanceof AnalyzeError ? error : new AnalyzeError("internal_error");
    console.warn(
      JSON.stringify({ event: "analyze.rejected", requestId, code: safe.code }),
    );
    return jsonError(safe, safe.code === "image_too_large" ? 413 : 400);
  }

  const config = getServerConfig();

  // Demo mode: no credentials. Static, clearly labelled fixtures only.
  if (!config.apiKey) {
    if (parsed.sample) {
      return Response.json(
        { report: getSampleReport(parsed.sample), demo: true },
        { headers: NO_STORE },
      );
    }
    if (!parsed.text && !parsed.image) {
      return jsonError(new AnalyzeError("invalid_input"), 400);
    }
    return Response.json(
      { report: getSampleReport("mixed"), demo: true },
      { headers: NO_STORE },
    );
  }

  if (parsed.sample) {
    return jsonError(
      new AnalyzeError(
        "invalid_input",
        "Sample reports are only available in demo mode.",
      ),
      400,
    );
  }

  const claimInput: ClaimInput =
    parsed.image !== null
      ? {
          kind: "image",
          data: parsed.image.data,
          mimeType: parsed.image.mimeType,
        }
      : { kind: "text", text: parsed.text ?? "" };

  const analyzedAt = new Date().toISOString();
  const apiKey = config.apiKey;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let currentStage: AnalyzeStage = "extracting";
      let closed = false;

      const send = (event: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encodeEvent(event));
        } catch {
          closed = true;
        }
      };

      const enterStage = (stage: AnalyzeStage) => {
        currentStage = stage;
        send({ type: "stage", stage });
      };

      try {
        enterStage("extracting");
        const claim = await extractClaim({
          input: claimInput,
          apiKey,
          model: config.model,
          signal: request.signal,
        });

        enterStage("retrieving");
        const retrieval = await retrieveEvidence(claim, config, request.signal);

        const meta = {
          model: config.model,
          retrieval: retrieval.provider,
          analyzedAt,
          searchQueries: retrieval.searchQueries,
        };

        let report: EvidenceReport;
        if (retrieval.sources.length === 0) {
          report = buildNoSourcesReport(claim, meta);
        } else {
          enterStage("assessing");
          const result = await assessEvidence({
            claim,
            sources: retrieval.sources,
            briefing: retrieval.briefing,
            apiKey,
            model: config.model,
            signal: request.signal,
          });
          report = buildLiveReport(claim, result, retrieval.sources, meta);
        }

        const validated = reportSchema.safeParse(report);
        if (!validated.success) {
          throw new AnalyzeError("internal_error");
        }

        send({ type: "result", report: validated.data });
        console.info(
          JSON.stringify({
            event: "analyze.completed",
            requestId,
            durationMs: Date.now() - startedAt,
            sourceCount: retrieval.sources.length,
            pagesRead: retrieval.verification.contentVerified,
            pagesBlocked: retrieval.verification.inaccessible,
            assessment: report.assessment,
          }),
        );
      } catch (error) {
        const payload: AnalyzeErrorPayload = toSafePayload(error);
        console.warn(
          JSON.stringify({
            event: "analyze.failed",
            requestId,
            stage: currentStage,
            code: payload.code,
            durationMs: Date.now() - startedAt,
          }),
        );
        send({ type: "error", error: payload });
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {
          // The client may have disconnected already.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      ...NO_STORE,
      "X-Request-Id": requestId,
    },
  });
}
