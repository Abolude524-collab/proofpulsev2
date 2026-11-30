"use client";

import { useId, useRef, useState } from "react";

import {
  ACCEPTED_IMAGE_TYPES,
  MAX_IMAGE_MB,
  MAX_TEXT_LENGTH,
} from "@/lib/constants";
import { formatFileSize } from "@/lib/format";
import {
  IconArrowRight,
  IconClose,
  IconDocument,
  IconImage,
  IconInfo,
  IconUpload,
} from "@/components/icons";

export type InputMode = "text" | "image";

export type FieldError = {
  message: string;
  fieldId: "claim-text" | "screenshot-input";
};

type Props = {
  mode: InputMode;
  onModeChange: (mode: InputMode) => void;
  text: string;
  onTextChange: (value: string) => void;
  file: File | null;
  previewUrl: string | null;
  onFileSelected: (file: File | null) => void;
  fieldError: FieldError | null;
  privacyNotice: string;
  submitting: boolean;
  onSubmit: () => void;
  onCancel: () => void;
};

const TABS: { id: InputMode; label: string }[] = [
  { id: "text", label: "Paste text" },
  { id: "image", label: "Upload screenshot" },
];

export default function InputPanel({
  mode,
  onModeChange,
  text,
  onTextChange,
  file,
  previewUrl,
  onFileSelected,
  fieldError,
  privacyNotice,
  submitting,
  onSubmit,
  onCancel,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const errorId = useId();

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    current: InputMode,
  ) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const index = TABS.findIndex((tab) => tab.id === current);
    const nextIndex =
      event.key === "ArrowRight"
        ? (index + 1) % TABS.length
        : (index - 1 + TABS.length) % TABS.length;
    const next = TABS[nextIndex].id;
    onModeChange(next);
    requestAnimationFrame(() => document.getElementById(`tab-${next}`)?.focus());
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) onFileSelected(dropped);
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const chosen = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = "";
    if (chosen) onFileSelected(chosen);
  }

  const textError = fieldError?.fieldId === "claim-text" ? fieldError.message : null;
  const imageError =
    fieldError?.fieldId === "screenshot-input" ? fieldError.message : null;

  return (
    <section
      id="input-panel"
      aria-labelledby="input-heading"
      className="rounded-2xl border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(23,32,51,0.04)] sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="input-heading" className="text-lg font-semibold tracking-tight text-ink">
          Check a claim
        </h2>
        <p className="text-xs text-muted">Text or one screenshot</p>
      </div>

      <form
        className="mt-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <div
          role="tablist"
          aria-label="Choose how to submit the claim"
          className="inline-flex rounded-xl border border-border bg-surface-muted p-1"
        >
          {TABS.map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`panel-${tab.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => onModeChange(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                  active
                    ? "bg-surface text-ink shadow-sm"
                    : "text-muted hover:text-ink"
                }`}
                disabled={submitting}
              >
                {tab.id === "text" ? (
                  <IconDocument className="h-4 w-4" />
                ) : (
                  <IconUpload className="h-4 w-4" />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>

        {mode === "text" ? (
          <div
            role="tabpanel"
            id="panel-text"
            aria-labelledby="tab-text"
            className="mt-4"
          >
            <label
              htmlFor="claim-text"
              className="text-sm font-medium text-ink"
            >
              The claim
            </label>
            <p id="claim-hint" className="mt-0.5 text-xs leading-relaxed text-muted">
              Paste the exact message or claim you want to check. Qualifiers, dates,
              and numbers help the search.
            </p>
            <textarea
              id="claim-text"
              value={text}
              onChange={(event) => onTextChange(event.target.value)}
              maxLength={MAX_TEXT_LENGTH}
              rows={5}
              placeholder="Paste the exact message or claim you want to check."
              aria-invalid={textError ? true : undefined}
              aria-describedby={
                textError ? `claim-hint claim-count ${errorId}` : "claim-hint claim-count"
              }
              className="mt-2 min-h-[136px] w-full resize-y rounded-xl border border-border bg-surface px-4 py-3 text-[15px] leading-relaxed text-ink outline-none transition-shadow placeholder:text-muted/70 focus:border-accent focus:ring-4 focus:ring-accent/15 aria-invalid:border-rose-400"
            />
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <p className="text-[11px] text-muted">Up to 2,000 characters.</p>
              <p
                id="claim-count"
                className={`font-mono text-[11px] ${
                  text.length > MAX_TEXT_LENGTH * 0.9 ? "text-amber-800" : "text-muted"
                }`}
              >
                {text.length} / {MAX_TEXT_LENGTH}
              </p>
            </div>
          </div>
        ) : (
          <div
            role="tabpanel"
            id="panel-image"
            aria-labelledby="tab-image"
            className="mt-4"
          >
            <p className="text-sm font-medium text-ink">Screenshot</p>
            <p id="upload-helper" className="mt-0.5 text-xs leading-relaxed text-muted">
              Upload a screenshot containing the claim. Avoid private conversations or
              personal information.
            </p>

            <input
              ref={fileInputRef}
              id="screenshot-input"
              type="file"
              accept={ACCEPTED_IMAGE_TYPES.join(",")}
              onChange={handleFileChange}
              className="sr-only"
              tabIndex={-1}
              aria-invalid={imageError ? true : undefined}
              aria-describedby={
                imageError
                  ? `upload-helper upload-limits ${errorId}`
                  : "upload-helper upload-limits"
              }
            />

            {file && previewUrl ? (
              <div className="mt-3 rounded-xl border border-border bg-surface-muted/50 p-3.5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt={`Preview of ${file.name}`}
                    className="max-h-48 w-auto max-w-full rounded-lg border border-border bg-surface object-contain"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-ink [overflow-wrap:anywhere]">
                      {file.name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {formatFileSize(file.size)} · {file.type || "image"}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={submitting}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-border-strong disabled:opacity-60"
                      >
                        <IconUpload className="h-3.5 w-3.5" />
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => onFileSelected(null)}
                        disabled={submitting}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-border-strong disabled:opacity-60"
                      >
                        <IconClose className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                className={`mt-3 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-8 text-center transition-colors ${
                  dragging
                    ? "border-accent bg-accent-soft"
                    : "border-border bg-surface-muted/40"
                }`}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-accent shadow-sm">
                  <IconUpload className="h-5 w-5" />
                </span>
                <p className="mt-3 text-[13px] font-medium text-ink">
                  Drop a screenshot here
                </p>
                <p className="mt-0.5 text-xs text-muted">or choose a file from your device</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={submitting}
                  className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 text-xs font-semibold text-ink shadow-sm transition-colors hover:border-border-strong disabled:opacity-60"
                >
                  <IconImage className="h-4 w-4" />
                  Choose screenshot
                </button>
              </div>
            )}

            <p id="upload-limits" className="mt-2 text-[11px] text-muted">
              JPEG, PNG, or WebP · up to {MAX_IMAGE_MB} MB. Image-manipulation detection is
              not included.
            </p>
          </div>
        )}

        {fieldError ? (
          <p
            id={errorId}
            role="alert"
            className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-900"
          >
            {fieldError.message}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col gap-4 border-t border-border pt-4 lg:flex-row lg:items-center lg:justify-between">
          <p className="flex max-w-xl items-start gap-2 text-[11px] leading-relaxed text-muted">
            <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{privacyNotice}</span>
          </p>

          <div className="flex flex-col gap-2 sm:flex-row">
            {submitting ? (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex h-11 items-center justify-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-border-strong"
              >
                Stop waiting
              </button>
            ) : null}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {submitting ? (
                <>
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                  />
                  Analyzing…
                </>
              ) : (
                <>
                  Analyze evidence
                  <IconArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
