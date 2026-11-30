"use client";

import {
  assessmentDescription,
  assessmentLabel,
} from "@/lib/assessment-display";
import { ASSESSMENTS } from "@/lib/types";

export default function HowItWorks({ onClose }: { onClose: () => void }) {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-heading"
      className="border-b border-border bg-surface"
    >
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="how-heading" className="text-base font-semibold tracking-tight text-ink">
              How ProofPulse works
            </h2>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-soft">
              ProofPulse turns your input into one checkable claim, retrieves public
              sources through a search provider, and asks a Gemma model to explain how
              each source relates to that claim. It does not use the model&apos;s memory
              as evidence.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-ink-soft transition-colors hover:border-border-strong hover:bg-surface-muted"
          >
            Close
          </button>
        </div>

        <ol className="mt-5 grid gap-4 sm:grid-cols-3">
          <li className="rounded-xl border border-border bg-surface-muted/40 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-strong">
              Step 1
            </p>
            <h3 className="mt-1 text-sm font-semibold text-ink">Extract the claim</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              For text or a screenshot, the configured Gemma model isolates the main
              factual assertion and keeps its qualifiers.
            </p>
          </li>
          <li className="rounded-xl border border-border bg-surface-muted/40 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-strong">
              Step 2
            </p>
            <h3 className="mt-1 text-sm font-semibold text-ink">Retrieve sources</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              A live search returns source URLs and metadata. Every link in the report
              comes from that retrieval record, not from the model.
            </p>
          </li>
          <li className="rounded-xl border border-border bg-surface-muted/40 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-strong">
              Step 3
            </p>
            <h3 className="mt-1 text-sm font-semibold text-ink">Assess the evidence</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Gemma distinguishes support, contradiction, and context, then lists what
              remains unknown. No confidence score is produced.
            </p>
          </li>
        </ol>

        <div className="mt-5 rounded-xl border border-border bg-surface-muted/60 px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
            The four verdicts
          </p>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-ink-soft">
            {ASSESSMENTS.map((assessment) => (
              <li key={assessment}>
                <strong className="font-semibold text-ink">
                  {assessmentLabel(assessment)}
                </strong>{" "}
                — {assessmentDescription(assessment)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
