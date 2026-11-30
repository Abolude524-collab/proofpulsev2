"use client";

import { useEffect, useRef, useState } from "react";

import AnalysisProgress from "@/components/analysis-progress";
import HowItWorks from "@/components/how-it-works";
import InputPanel, {
  type FieldError,
  type InputMode,
} from "@/components/input-panel";
import ReportView from "@/components/report-view";
import { IconArrowRight, IconChevron, IconInfo, LogoMark } from "@/components/icons";
import { reportSchema } from "@/lib/analysis/report-schema";
import {
  ACCEPTED_IMAGE_TYPES,
  DEMO_PRIVACY_NOTICE,
  MAX_IMAGE_BYTES,
  MAX_TEXT_LENGTH,
  PRIVACY_NOTICE,
  type SearchProviderName,
} from "@/lib/constants";
import type { SampleKind } from "@/lib/demo";
import { SAMPLE_LABEL } from "@/lib/demo";
import type {
  AnalyzeErrorPayload,
  AnalyzeStage,
  AnalyzeStreamEvent,
  EvidenceReport,
} from "@/lib/types";

type Props = {
  demoMode: boolean;
  model: string;
  searchProvider: SearchProviderName;
};

const CLIENT_TIMEOUT_MS = 300_000;

const STAGE_LABELS: Record<AnalyzeStage, string> = {
  extracting: "Extracting the claim",
  retrieving: "Finding relevant sources",
  assessing: "Preparing the evidence brief",
};

const TIMEOUT_ERROR: AnalyzeErrorPayload = {
  code: "provider_timeout",
  message: "The request took too long. Try again with a shorter claim.",
  retryable: true,
};

const NETWORK_ERROR: AnalyzeErrorPayload = {
  code: "internal_error",
  message:
    "We couldn't reach the analysis service. Check your connection and try again.",
  retryable: true,
};

const MALFORMED_ERROR: AnalyzeErrorPayload = {
  code: "invalid_model_output",
  message:
    "The analysis came back in a format we couldn't use. Try again.",
  retryable: true,
};

class RequestFailure extends Error {
  readonly payload: AnalyzeErrorPayload;

  constructor(payload: AnalyzeErrorPayload) {
    super(payload.message);
    this.name = "RequestFailure";
    this.payload = payload;
  }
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

function isStage(value: unknown): value is AnalyzeStage {
  return (
    value === "extracting" || value === "retrieving" || value === "assessing"
  );
}

async function readErrorResponse(response: Response): Promise<AnalyzeErrorPayload> {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (isErrorPayload(body.error)) return body.error;
  } catch {
    // Fall through to the generic message.
  }
  return {
    code: "internal_error",
    message: "We couldn't complete this analysis. Try again, or use text input instead.",
    retryable: true,
  };
}

type StreamOutcome = {
  report: EvidenceReport | null;
  error: AnalyzeErrorPayload | null;
};

async function readEventStream(
  response: Response,
  onStage: (stage: AnalyzeStage) => void,
): Promise<StreamOutcome> {
  if (!response.body) {
    return { report: null, error: MALFORMED_ERROR };
  }

  const outcome: StreamOutcome = { report: null, error: null };
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const handleLine = (raw: string) => {
    const line = raw.trim();
    if (!line) return;

    let event: AnalyzeStreamEvent;
    try {
      event = JSON.parse(line) as AnalyzeStreamEvent;
    } catch {
      return;
    }
    if (!event || typeof event !== "object") return;

    if (event.type === "stage" && isStage(event.stage)) {
      onStage(event.stage);
      return;
    }

    if (event.type === "error" && isErrorPayload(event.error)) {
      outcome.error = event.error;
      return;
    }

    if (event.type === "result") {
      const parsed = reportSchema.safeParse(event.report);
      if (parsed.success) {
        outcome.report = parsed.data;
      } else {
        outcome.error = MALFORMED_ERROR;
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let newline = buffer.indexOf("\n");
    while (newline !== -1) {
      handleLine(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf("\n");
    }
  }

  buffer += decoder.decode();
  handleLine(buffer);

  return outcome;
}

function providerLabel(provider: SearchProviderName): string {
  return provider === "tavily" ? "Tavily search" : "Google Search grounding";
}

export default function ProofPulseApp({ demoMode, model, searchProvider }: Props) {
  const [mode, setMode] = useState<InputMode>("text");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [stage, setStage] = useState<AnalyzeStage>("extracting");
  const [report, setReport] = useState<EvidenceReport | null>(null);
  const [error, setError] = useState<AnalyzeErrorPayload | null>(null);
  const [notice, setNotice] = useState("");
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const lastRequestRef = useRef<FormData | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const reportRegionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!report) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    reportRegionRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
    document.getElementById("report-heading")?.focus({ preventScroll: true });
  }, [report]);

  useEffect(() => {
    if (resetToken === 0) return;
    document.getElementById("claim-text")?.focus();
  }, [resetToken]);

  function updateFile(next: File | null) {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setFile(next);
    if (next) {
      const url = URL.createObjectURL(next);
      previewUrlRef.current = url;
      setPreviewUrl(url);
    } else {
      setPreviewUrl(null);
    }
  }

  function handleFileSelected(next: File | null) {
    setError(null);
    if (!next) {
      updateFile(null);
      setFieldError(null);
      return;
    }

    const declaredType = (next.type || "").toLowerCase();
    if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(declaredType)) {
      updateFile(null);
      setFieldError({
        fieldId: "screenshot-input",
        message:
          "This file type is not supported. Choose a JPEG, PNG, or WebP image.",
      });
      return;
    }

    if (next.size > MAX_IMAGE_BYTES) {
      updateFile(null);
      setFieldError({
        fieldId: "screenshot-input",
        message: "This image is too large. Choose an image under 8 MB.",
      });
      return;
    }

    setFieldError(null);
    updateFile(next);
  }

  function validate(): FieldError | null {
    if (mode === "text") {
      if (!text.trim()) {
        return {
          fieldId: "claim-text",
          message: "Enter a claim before analyzing.",
        };
      }
      if (text.trim().length > MAX_TEXT_LENGTH) {
        return {
          fieldId: "claim-text",
          message: `That text is longer than the ${MAX_TEXT_LENGTH} character limit. Shorten it and try again.`,
        };
      }
      return null;
    }

    if (!file) {
      return {
        fieldId: "screenshot-input",
        message: "Choose a screenshot before analyzing.",
      };
    }
    return null;
  }

  async function runRequest(form: FormData) {
    if (abortRef.current) return;

    lastRequestRef.current = form;
    setError(null);
    setFieldError(null);
    setReport(null);
    setNotice("");
    setStage("extracting");
    setSubmitting(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const timeout = window.setTimeout(
      () => controller.abort("timeout"),
      CLIENT_TIMEOUT_MS,
    );

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        body: form,
        signal: controller.signal,
        headers: { Accept: "application/json, application/x-ndjson" },
      });

      if (!response.ok) {
        const payload = await readErrorResponse(response);
        const retryAfter = response.headers.get("retry-after");
        throw new RequestFailure(
          payload.code === "rate_limited" && retryAfter
            ? {
                ...payload,
                message: `${payload.message} (about ${Math.max(1, Math.ceil(Number(retryAfter) / 60))} min)`,
              }
            : payload,
        );
      }

      const contentType = response.headers.get("content-type") ?? "";

      if (contentType.includes("application/x-ndjson")) {
        const outcome = await readEventStream(response, (nextStage) => {
          setStage(nextStage);
        });
        if (outcome.report) {
          setReport(outcome.report);
          setNotice(
            outcome.report.mode === "sample"
              ? `${SAMPLE_LABEL}. No live analysis was performed.`
              : "Evidence brief ready.",
          );
          return;
        }
        throw new RequestFailure(outcome.error ?? MALFORMED_ERROR);
      }

      const body = (await response.json()) as { report?: unknown };
      const parsed = reportSchema.safeParse(body.report);
      if (!parsed.success) throw new RequestFailure(MALFORMED_ERROR);

      setReport(parsed.data);
      setNotice(
        parsed.data.mode === "sample"
          ? `${SAMPLE_LABEL}. No live analysis was performed.`
          : "Evidence brief ready.",
      );
    } catch (cause) {
      if (cause instanceof RequestFailure) {
        setError(cause.payload);
        setNotice(`Analysis failed. ${cause.payload.message}`);
      } else if (controller.signal.aborted) {
        if (controller.signal.reason === "timeout") {
          setError(TIMEOUT_ERROR);
          setNotice(`Analysis failed. ${TIMEOUT_ERROR.message}`);
        } else {
          setNotice("Analysis cancelled.");
        }
      } else {
        setError(NETWORK_ERROR);
        setNotice(`Analysis failed. ${NETWORK_ERROR.message}`);
      }
    } finally {
      window.clearTimeout(timeout);
      abortRef.current = null;
      setSubmitting(false);
    }
  }

  function handleSubmit() {
    const problem = validate();
    if (problem) {
      setFieldError(problem);
      document.getElementById(problem.fieldId)?.focus();
      return;
    }

    const form = new FormData();
    if (mode === "text") {
      form.set("text", text.trim());
    } else if (file) {
      form.set("image", file, file.name);
    }
    void runRequest(form);
  }

  function handleSample(kind: SampleKind) {
    if (!demoMode) return;
    const form = new FormData();
    form.set("sample", kind);
    void runRequest(form);
  }

  function handleCancel() {
    abortRef.current?.abort("user");
  }

  function handleDismissError() {
    setError(null);
  }

  function handleRetry() {
    if (lastRequestRef.current) void runRequest(lastRequestRef.current);
  }

  function handleReset() {
    abortRef.current?.abort("user");
    setReport(null);
    setError(null);
    setFieldError(null);
    setMode("text");
    setText("");
    updateFile(null);
    setNotice("");
    setResetToken((token) => token + 1);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-border bg-canvas/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <LogoMark className="h-8 w-8 text-accent" />
            <div className="leading-tight">
              <p className="text-[15px] font-semibold tracking-tight text-ink">
                ProofPulse
              </p>
              <p className="text-[11px] text-muted">Evidence, not guesswork.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowHowItWorks((open) => !open)}
            aria-expanded={showHowItWorks}
            aria-controls={showHowItWorks ? "how-it-works" : undefined}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-ink-soft transition-colors hover:border-border-strong hover:bg-surface-muted"
          >
            How it works
            <IconChevron
              className={`h-3.5 w-3.5 transition-transform ${showHowItWorks ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      </header>

      {showHowItWorks ? (
        <HowItWorks onClose={() => setShowHowItWorks(false)} />
      ) : null}

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-14 sm:px-6">
        <section aria-labelledby="hero-heading" className="pt-9 sm:pt-12">
          <h1
            id="hero-heading"
            className="max-w-2xl text-[30px] font-semibold leading-[1.12] tracking-tight text-ink sm:text-[42px]"
          >
            Before you share it, inspect the evidence.
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-soft">
            Paste a claim or upload a screenshot. ProofPulse builds a source-linked
            evidence brief.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px] text-muted">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-semibold ${
                demoMode
                  ? "border-amber-300 bg-amber-50 text-amber-950"
                  : "border-emerald-300 bg-emerald-50 text-emerald-900"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${demoMode ? "bg-amber-600" : "bg-emerald-600"}`}
              />
              {demoMode ? "Demo mode" : "Live analysis"}
            </span>
            <span>
              Configured model <span className="font-mono text-[11px]">{model}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>{providerLabel(searchProvider)}</span>
          </div>
        </section>

        {demoMode ? (
          <section
            aria-labelledby="demo-heading"
            className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5"
          >
            <h2
              id="demo-heading"
              className="flex items-center gap-2 text-sm font-semibold text-amber-950"
            >
              <IconInfo className="h-4 w-4 shrink-0" />
              Demo mode — no AI provider key is configured
            </h2>
            <p className="mt-1.5 pl-6 text-[13px] leading-relaxed text-amber-950/85">
              Any submission returns a fixed sample report instead of a live analysis,
              and the report keeps the label “{SAMPLE_LABEL}.” No search is performed
              and no model is called. Add a server-side <code>GEMINI_API_KEY</code> to
              enable live runs.
            </p>
            <div className="mt-3 flex flex-wrap gap-2 pl-6">
              <button
                type="button"
                onClick={() => handleSample("mixed")}
                disabled={submitting}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-surface px-3 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Sample: conflicting evidence
                <IconArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleSample("insufficient")}
                disabled={submitting}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-surface px-3 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Sample: not enough evidence
                <IconArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>
        ) : null}

        <div id="analysis-area" className="mt-6 space-y-5">
          <p aria-live="polite" className="sr-only">
            {notice}
          </p>

          {error ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:p-5"
            >
              <div className="flex items-start gap-3">
                <IconInfo className="mt-0.5 h-4 w-4 shrink-0 text-rose-800" />
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-rose-950">
                    We couldn&apos;t finish that analysis
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-rose-900">
                    {error.message}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {error.retryable ? (
                      <button
                        type="button"
                        onClick={handleRetry}
                        disabled={submitting}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-rose-950 disabled:opacity-60"
                      >
                        Try again
                        <IconArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={handleDismissError}
                      className="inline-flex h-9 items-center rounded-lg border border-rose-300 bg-surface px-3 text-xs font-semibold text-rose-950 transition-colors hover:bg-rose-100"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {report ? (
            <div ref={reportRegionRef} className="scroll-mt-24">
              <ReportView report={report} onReset={handleReset} />
            </div>
          ) : (
            <div className="scroll-mt-24 space-y-5">
              <InputPanel
                mode={mode}
                onModeChange={(nextMode) => {
                  setMode(nextMode);
                  setFieldError(null);
                  setError(null);
                }}
                text={text}
                onTextChange={(value) => {
                  setText(value);
                  if (fieldError?.fieldId === "claim-text") setFieldError(null);
                }}
                file={file}
                previewUrl={previewUrl}
                onFileSelected={handleFileSelected}
                fieldError={fieldError}
                privacyNotice={demoMode ? DEMO_PRIVACY_NOTICE : PRIVACY_NOTICE}
                submitting={submitting}
                onSubmit={handleSubmit}
                onCancel={handleCancel}
              />

              {submitting ? <AnalysisProgress stage={stage} /> : null}

              {submitting ? (
                <p className="text-center text-[11px] leading-relaxed text-muted">
                  {STAGE_LABELS[stage]}. Live runs can take a few minutes; you can
                  stop waiting at any time.
                </p>
              ) : null}
            </div>
          )}
        </div>

        <footer className="mt-12 border-t border-border pt-6">
          <p className="text-xs leading-relaxed text-muted">
            AI-generated analysis can be wrong. Check the linked sources before making
            or sharing important decisions.
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            ProofPulse is an evidence-assistance prototype, not an authority on truth.
          </p>
          <p className="mt-3 text-[11px] text-muted/80">
            {demoMode
              ? "Demo mode returns fixed sample reports. No submission is analyzed."
              : `Live mode uses ${providerLabel(searchProvider)} for retrieval and the configured Gemma model for extraction and assessment.`}
          </p>
        </footer>
      </main>
    </div>
  );
}
