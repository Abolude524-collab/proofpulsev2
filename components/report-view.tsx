"use client";

import { useEffect, useRef, useState } from "react";

import { AssessmentBadge, AssessmentDefinition, assessmentPanelClass } from "@/components/assessment";
import { EvidenceGroup } from "@/components/evidence-card";
import { IconCheck, IconCopy, IconInfo, IconQuestion } from "@/components/icons";
import { SAMPLE_LABEL } from "@/lib/demo";
import { formatTimestamp } from "@/lib/format";
import { buildReportText } from "@/lib/report-text";
import type { EvidenceItem, EvidenceReport } from "@/lib/types";

function retrievalLabel(report: EvidenceReport): string {
  if (report.retrieval === "gemini-grounding") return "Google Search grounding";
  if (report.retrieval === "tavily") return "Tavily search";
  return "Sample fixture";
}

function allItems(report: EvidenceReport): EvidenceItem[] {
  return [
    ...report.supportingEvidence,
    ...report.contradictingOrContextEvidence,
  ];
}

/**
 * Methodology in one place, stated as what the tool did. Counts come from the
 * server-owned verification record on each citation, never from the model.
 */
function methodologyLines(report: EvidenceReport): string[] {
  const items = allItems(report);
  const read = items.filter((item) => item.verificationStatus === "content_verified").length;
  const blocked = items.filter((item) => item.verificationStatus === "inaccessible").length;
  const snippetOnly = items.filter(
    (item) => item.verificationStatus === "unverified" || item.verificationStatus === "link_checked",
  ).length;
  const lines: string[] = [];

  lines.push(
    `Sources located with ${retrievalLabel(report)}, then assessed by ${report.model ?? "the configured model"}.`,
  );

  if (report.mode === "sample") {
    lines.push("Sample data. No search was performed and no source page exists behind these links.");
    return lines;
  }

  if (items.length > 0) {
    lines.push(
      `Of ${items.length} cited ${items.length === 1 ? "source" : "sources"}: ${read} page${read === 1 ? "" : "s"} read in full, ${snippetOnly} known only from the search result, ${blocked} that could not be opened.`,
    );
  }

  if (typeof report.independentPublishers === "number" && report.independentPublishers > 0) {
    lines.push(
      report.independentPublishers === 1
        ? "Direct evidence comes from one publisher only, so it is a single account rather than corroboration."
        : `Direct evidence comes from ${report.independentPublishers} different publishers.`,
    );
  }

  lines.push(
    "Quotations are shown with their origin: text copied from a source page, or text the search provider supplied. ProofPulse never presents a snippet as if it had read the article.",
  );

  return lines;
}

export default function ReportView({
  report,
  onReset,
}: {
  report: EvidenceReport;
  onReset: () => void;
}) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(buildReportText(report));
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopyState("idle"), 4000);
  }

  const totalSources =
    report.supportingEvidence.length + report.contradictingOrContextEvidence.length;
  const timestamp = formatTimestamp(report.analyzedAt);

  return (
    <section id="report" aria-labelledby="report-heading" className="report-enter space-y-5">
      {report.mode === "sample" ? (
        <div
          role="note"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3.5"
        >
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-950">
            <IconInfo className="h-4 w-4 shrink-0" />
            {SAMPLE_LABEL}
          </p>
          <p className="mt-1 pl-6 text-[13px] leading-relaxed text-amber-950/80">
            This is a fixed example that demonstrates the report format. It does not
            reflect your input, and no search was performed.
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent-strong">
            Evidence brief
          </p>
          <h2
            id="report-heading"
            tabIndex={-1}
            className="mt-1 text-2xl font-semibold tracking-tight text-ink outline-none sm:text-[28px]"
          >
            {report.mode === "live"
              ? "What the retrieved sources show"
              : "Sample evidence brief"}
          </h2>
        </div>
        <p className="text-xs text-muted">
          {report.mode === "live" && timestamp ? `Analyzed ${timestamp}` : "Static fixture"}
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          Claim under review
        </h3>
        <p className="mt-2 text-[17px] font-medium leading-relaxed text-ink [overflow-wrap:anywhere]">
          “{report.claim}”
        </p>
        <p className="mt-3 text-xs text-muted">
          {report.mode === "live"
            ? `This brief cites ${totalSources} assessed ${totalSources === 1 ? "source" : "sources"}.`
            : "Taken from the fixed sample fixture, not from your input."}
        </p>
      </div>

      {report.subclaims && report.subclaims.length > 0 ? (
        <div className="rounded-2xl border border-border bg-surface-muted/50 p-4 sm:p-5">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            What the claim asserts
          </h3>
          <ol className="mt-2.5 space-y-1.5 text-[13px] leading-relaxed text-ink-soft">
            {report.subclaims.map((subclaim, index) => (
              <li key={subclaim} className="flex gap-2">
                <span aria-hidden="true" className="font-semibold text-muted">
                  {index + 1}.
                </span>
                <span>{subclaim}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Each source card below says which of these it addresses. A claim can be
            right about one part and wrong about another.
          </p>
        </div>
      ) : null}

      <div
        className={`rounded-2xl border p-5 sm:p-6 ${assessmentPanelClass(report.assessment)}`}
      >
        <h3 className="sr-only">Assessment</h3>
        <AssessmentBadge assessment={report.assessment} />
        <AssessmentDefinition assessment={report.assessment} />

        <div className="mt-5 border-t border-black/10 pt-4">
          <h4 className="text-sm font-semibold text-ink">What we found</h4>
          <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">
            {report.summary}
          </p>
          <p className="mt-2.5 text-[11px] leading-relaxed text-ink-soft/70">
            This is ProofPulse&apos;s interpretation of the retrieved sources, not a
            quotation from them.
          </p>
        </div>
      </div>

      <div className="space-y-4" aria-labelledby="evidence-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="evidence-heading" className="text-lg font-semibold text-ink">
            Evidence
          </h3>
          <p className="text-xs text-muted">
            {totalSources} {totalSources === 1 ? "source" : "sources"} cited in this
            brief
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <EvidenceGroup
            title="Evidence supporting the claim"
            description="Sources whose content directly supports the claim as phrased."
            items={report.supportingEvidence}
            emptyMessage="No retrieved source directly supported this claim."
          />
          <EvidenceGroup
            title="Evidence challenging it or adding context"
            description="Sources that conflict with the claim or add material context."
            items={report.contradictingOrContextEvidence}
            emptyMessage="No retrieved source challenged the claim or added context."
          />
        </div>

        {report.retrieval === "gemini-grounding" && report.searchQueries.length > 0 ? (
          <details className="rounded-xl border border-border bg-surface px-4 py-3">
            <summary className="cursor-pointer text-xs font-semibold text-ink-soft">
              Search queries used for this run
            </summary>
            <ul className="mt-2 space-y-1 text-xs text-muted">
              {report.searchQueries.map((query) => (
                <li key={query} className="[overflow-wrap:anywhere]">
                  <span aria-hidden="true">· </span>
                  {query}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-border bg-surface p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <IconQuestion className="h-4 w-4 text-muted" />
            What remains unknown
          </h3>
          <ul className="mt-3 space-y-2.5">
            {report.unknowns.map((unknown) => (
              <li
                key={unknown}
                className="flex gap-2 text-[13px] leading-relaxed text-ink-soft"
              >
                <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-border-strong" />
                <span>{unknown}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <IconInfo className="h-4 w-4 text-muted" />
            Limitations
          </h3>
          <ul className="mt-3 space-y-2.5">
            {report.limitations.map((limitation) => (
              <li
                key={limitation}
                className="flex gap-2 text-[13px] leading-relaxed text-ink-soft"
              >
                <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-border-strong" />
                <span>{limitation}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-border bg-surface p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <IconInfo className="h-4 w-4 text-muted" />
            How this was checked
          </h3>
          <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-ink-soft">
            {methodologyLines(report).map((line) => (
              <li key={line} className="flex gap-2">
                <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-border-strong" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-muted">
            {report.mode === "live"
              ? `Run ${timestamp ?? "without a timestamp"}. ${report.searchQueries.length > 0 ? `${report.searchQueries.length} search ${report.searchQueries.length === 1 ? "query" : "queries"} used.` : ""}`
              : "Static fixture, produced without a search provider."}
          </p>
        </section>

        {report.consistencyNotes && report.consistencyNotes.length > 0 ? (
          <section className="rounded-2xl border border-border bg-surface p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <IconCheck className="h-4 w-4 text-muted" />
              Trust checks applied
            </h3>
            <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-ink-soft">
              {report.consistencyNotes.map((note) => (
                <li key={note} className="flex gap-2">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-border-strong" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              ProofPulse checks the model&apos;s own output against the sources it was
              given before showing you a brief. These are the cases where that check
              changed something.
            </p>
          </section>
        ) : (
          <section className="rounded-2xl border border-border bg-surface p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <IconQuestion className="h-4 w-4 text-muted" />
              What the checks found
            </h3>
            <p className="mt-3 text-[13px] leading-relaxed text-ink-soft">
              Every citation matched a retrieved source, and the verdict matches the
              evidence mapped to it. No quotation or figure had to be removed.
            </p>
          </section>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs leading-relaxed text-muted">
            {report.mode === "live" ? (
              <>
                <p className="flex flex-wrap items-center gap-1.5">
                  <IconCheck className="h-3.5 w-3.5 text-emerald-700" />
                  Live analysis
                  {report.model ? <span className="font-mono text-[11px]">· {report.model}</span> : null}
                </p>
                <p className="mt-1">
                  Retrieval: {retrievalLabel(report)}
                  {timestamp ? ` · ${timestamp}` : ""}
                </p>
              </>
            ) : (
              <p>{SAMPLE_LABEL} · no live search was performed</p>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-border-strong hover:bg-surface-muted"
            >
              <IconCopy className="h-4 w-4" />
              Copy report
            </button>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-strong"
            >
              Check another claim
            </button>
          </div>
        </div>

        <p
          aria-live="polite"
          className={`mt-2 min-h-4 text-xs ${
            copyState === "error" ? "text-rose-800" : "text-emerald-800"
          }`}
        >
          {copyState === "copied"
            ? "Report copied to clipboard."
            : copyState === "error"
              ? "Copy failed. Select the report text and copy it manually."
              : ""}
        </p>
      </div>
    </section>
  );
}
