import { assessmentLabel } from "@/lib/assessment-display";
import { SAMPLE_LABEL } from "@/lib/demo";
import { citationHeading, verificationDisplay } from "@/lib/format";
import { hostnameOf } from "@/lib/validation";
import type { EvidenceReport, EvidenceItem, SourceVerification } from "@/lib/types";

const QUOTE_CAPTION_TEXT: Record<NonNullable<EvidenceItem["quoteKind"]>, string> = {
  page: "From the source page",
  search_snippet: "From the search result (page text not read)",
  unverified: "Supplied with the search result",
};

function itemLines(item: EvidenceItem): string[] {
  const meta = [item.publisher, item.date].filter(Boolean).join(", ");
  const lines = [`- ${citationHeading(item)}${meta ? ` (${meta})` : ""}`];

  if (item.verificationStatus) {
    const verification: SourceVerification = {
      status: item.verificationStatus,
      reason: item.verificationReason ?? "provider_metadata_only",
      checkedAt: item.checkedAt ?? null,
    };
    lines.push(`  Verification: ${verificationDisplay(verification)}`);
  }
  if (item.subclaim) {
    lines.push(`  About: ${item.subclaim}`);
  }

  lines.push(`  ${item.relevance}`);
  lines.push(`  ${item.resolvedUrl ?? item.url}`);

  if (item.resolvedUrl) {
    const through = hostnameOf(item.url);
    if (through) lines.push(`  (the search result linked through ${through})`);
  }

  if (item.sourceExcerpt) {
    lines.push(
      `  ${QUOTE_CAPTION_TEXT[item.quoteKind ?? "unverified"]}: "${item.sourceExcerpt}"`,
    );
  }

  return lines;
}

export function buildReportText(report: EvidenceReport): string {
  const lines: string[] = ["ProofPulse evidence brief", ""];

  if (report.mode === "sample") {
    lines.push(SAMPLE_LABEL, "");
  }

  lines.push("Claim under review:", report.claim, "");

  if (report.subclaims && report.subclaims.length > 0) {
    lines.push("The claim asserts:");
    lines.push(
      ...report.subclaims.map((subclaim, index) => `  ${index + 1}. ${subclaim}`),
      "",
    );
  }

  lines.push(`Assessment: ${assessmentLabel(report.assessment)}`, "");
  lines.push("What we found:", report.summary, "");

  lines.push("Evidence supporting the claim:");
  lines.push(
    ...(report.supportingEvidence.length > 0
      ? report.supportingEvidence.flatMap(itemLines)
      : ["- None of the retrieved sources directly supported this claim."]),
    "",
  );

  lines.push("Evidence challenging it or adding context:");
  lines.push(
    ...(report.contradictingOrContextEvidence.length > 0
      ? report.contradictingOrContextEvidence.flatMap(itemLines)
      : ["- None of the retrieved sources challenged the claim or added context."]),
    "",
  );

  lines.push("What remains unknown:");
  lines.push(...report.unknowns.map((unknown) => `- ${unknown}`), "");

  lines.push("Limitations:");
  lines.push(...report.limitations.map((limitation) => `- ${limitation}`), "");

  if (report.consistencyNotes && report.consistencyNotes.length > 0) {
    lines.push("Trust checks applied:");
    lines.push(...report.consistencyNotes.map((note) => `- ${note}`), "");
  }

  if (report.mode === "live") {
    const meta = [
      "Live analysis",
      report.model ? `Model: ${report.model}` : null,
      report.retrieval === "gemini-grounding"
        ? "Retrieval: Google Search grounding"
        : "Retrieval: Tavily",
      report.analyzedAt ? `Analyzed: ${report.analyzedAt}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    lines.push(meta, "");
  } else {
    lines.push("Static sample fixture. No live search was performed.", "");
  }

  lines.push(
    "AI-generated analysis can be wrong. Check the linked sources before making or sharing important decisions.",
    "ProofPulse is an evidence-assistance prototype, not an authority on truth.",
  );

  return lines.join("\n");
}
