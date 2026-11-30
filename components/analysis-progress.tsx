"use client";

import type { AnalyzeStage } from "@/lib/types";
import { IconCheck } from "@/components/icons";

const STEPS: { id: AnalyzeStage; label: string }[] = [
  { id: "extracting", label: "Extracting the claim" },
  { id: "retrieving", label: "Finding relevant sources" },
  { id: "assessing", label: "Preparing the evidence brief" },
];

export default function AnalysisProgress({ stage }: { stage: AnalyzeStage }) {
  const currentIndex = Math.max(
    0,
    STEPS.findIndex((step) => step.id === stage),
  );

  return (
    <section
      aria-labelledby="progress-heading"
      className="rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      <div role="status" aria-live="polite" className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-0.5 h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-accent/25 border-t-accent"
        />
        <div>
          <h2 id="progress-heading" className="text-[15px] font-semibold text-ink">
            Analyzing your input…
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            Steps below update only when the analysis actually reaches them.
          </p>
        </div>
      </div>

      <ol className="mt-4 grid gap-2 sm:grid-cols-3">
        {STEPS.map((step, index) => {
          const status =
            index < currentIndex ? "done" : index === currentIndex ? "active" : "pending";
          return (
            <li
              key={step.id}
              aria-current={status === "active" ? "step" : undefined}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 ${
                status === "active"
                  ? "border-accent/40 bg-accent-soft"
                  : "border-border bg-surface-muted/40"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${
                  status === "done"
                    ? "border-emerald-700 bg-emerald-700 text-white"
                    : status === "active"
                      ? "border-accent bg-surface text-accent"
                      : "border-border-strong bg-surface text-muted"
                }`}
              >
                {status === "done" ? (
                  <IconCheck className="h-3 w-3" />
                ) : (
                  index + 1
                )}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-medium leading-snug text-ink">
                  {step.label}
                </span>
                <span className="block text-[10px] uppercase tracking-[0.08em] text-muted">
                  {status === "done" ? "Done" : status === "active" ? "In progress" : "Waiting"}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
