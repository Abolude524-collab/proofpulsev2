import { describe, expect, it } from "vitest";

import {
  buildLiveReport,
  buildNoSourcesReport,
  reconcileAssessment,
} from "@/lib/analysis/build-report";
import type { ModelAnalysis } from "@/lib/analysis/report-schema";
import type { EvidenceItem, RetrievedSource } from "@/lib/types";
import { source, assessmentResult } from "./factories";

function item(relationship: EvidenceItem["relationship"]): EvidenceItem {
  return {
    id: `s-${relationship}`,
    title: "Title",
    publisher: "Publisher",
    url: "https://example.org/item",
    date: null,
    relevance: "Relevance",
    relationship,
  };
}

describe("reconcileAssessment", () => {
  it("returns Insufficient evidence when nothing was mapped", () => {
    expect(reconcileAssessment("Supported", [])).toBe("Insufficient evidence");
    expect(reconcileAssessment("Contradicted", [])).toBe("Insufficient evidence");
  });

  it("keeps Supported only with support and no contradiction", () => {
    expect(reconcileAssessment("Supported", [item("supports")])).toBe("Supported");
  });

  it("downgrades Supported without a supporting source", () => {
    expect(reconcileAssessment("Supported", [item("context")])).toBe(
      "Insufficient evidence",
    );
  });

  it("turns conflicting verdicts into Mixed evidence", () => {
    expect(
      reconcileAssessment("Supported", [item("supports"), item("contradicts")]),
    ).toBe("Mixed evidence");
    expect(
      reconcileAssessment("Contradicted", [item("contradicts"), item("supports")]),
    ).toBe("Mixed evidence");
  });

  it("keeps Contradicted only with contradiction and no support", () => {
    expect(reconcileAssessment("Contradicted", [item("contradicts")])).toBe(
      "Contradicted",
    );
  });

  it("leaves Mixed and Insufficient proposals untouched", () => {
    expect(reconcileAssessment("Mixed evidence", [item("context")])).toBe(
      "Mixed evidence",
    );
    expect(reconcileAssessment("Insufficient evidence", [item("supports")])).toBe(
      "Insufficient evidence",
    );
  });
});

const sources: RetrievedSource[] = [
  source({
    id: "s1",
    url: "https://agency.example/draft-rule",
    title: "Agency draft rule",
    publisher: "Agency",
    date: "2026-08-14",
    excerpt: "The agency published a draft rule.",
  }),
  source({ id: "s2", url: "https://ministry.example/review" }),
];

const analysis: ModelAnalysis = {
  assessment: "Supported",
  summary:
    "The mapped sources disagree about the timeline, so the claim is only partly accurate.",
  subclaims: ["A rule starts in January."],
  evidence: [
    {
      sourceId: "s1",
      relationship: "supports",
      relevance: "The draft rule supports the direction of the claim.",
    },
    {
      sourceId: "s9",
      relationship: "supports",
      relevance: "This identifier does not exist in the retrieval record.",
    },
    {
      sourceId: "s2",
      relationship: "contradicts",
      relevance: "The notice says no start date has been agreed.",
    },
    {
      sourceId: "s2",
      relationship: "context",
      relevance: "Duplicate identifiers must not appear twice.",
    },
  ],
  unknowns: [
    "Whether the rule is final.",
    "whether the RULE is final.",
  ],
  limitations: ["Only one search run was reviewed."],
};

const meta = {
  model: "gemma-4-26b-a4b-it",
  retrieval: "gemini-grounding" as const,
  analyzedAt: "2026-10-23T10:00:00.000Z",
  searchQueries: ["draft rule timeline"],
};

describe("buildLiveReport", () => {
  const report = buildLiveReport(
    "A rule starts in January.",
    assessmentResult(analysis),
    sources,
    meta,
  );

  it("only keeps server-owned sources and records citations it could not match", () => {
    const ids = [
      ...report.supportingEvidence.map((entry) => entry.id),
      ...report.contradictingOrContextEvidence.map((entry) => entry.id),
    ];
    expect(ids.sort()).toEqual(["s1", "s2"]);
    expect(
      report.consistencyNotes?.some((note) => note.includes("s9")),
    ).toBe(true);
  });

  it("uses the retrieval URL and metadata, not model text", () => {
    const support = report.supportingEvidence[0];
    expect(support.url).toBe("https://agency.example/draft-rule");
    expect(support.publisher).toBe("Agency");
    expect(support.date).toBe("2026-08-14");
    expect(support.sourceExcerpt).toBe("The agency published a draft rule.");
    // Provider text, so it may not be presented as a quotation from the page.
    expect(support.quoteKind).toBe("search_snippet");
    expect(support.verificationStatus).toBe("unverified");
  });

  it("reconciles a conflicting verdict to Mixed evidence", () => {
    expect(report.assessment).toBe("Mixed evidence");
  });

  it("dedupes unknowns and discloses what was and was not read", () => {
    expect(report.unknowns).toHaveLength(1);
    expect(report.limitations).toContain(
      "Only one search run was reviewed.",
    );
    expect(
      report.limitations.some((limitation) =>
        limitation.includes("No source page was opened"),
      ),
    ).toBe(true);
    expect(report.limitations.at(-1)).toContain("not a systematic review");
  });

  it("falls back to Insufficient evidence when no source matches", () => {
    const orphan = buildLiveReport(
      "Claim.",
      assessmentResult({ ...analysis, evidence: [] }),
      sources,
      meta,
    );
    expect(orphan.assessment).toBe("Insufficient evidence");
    expect(orphan.supportingEvidence).toHaveLength(0);
    expect(orphan.contradictingOrContextEvidence).toHaveLength(0);
    expect(orphan.mode).toBe("live");
  });
});

describe("buildNoSourcesReport", () => {
  it("returns a deterministic Insufficient evidence report", () => {
    const report = buildNoSourcesReport("A claim.", meta);
    expect(report.assessment).toBe("Insufficient evidence");
    expect(report.summary).toContain("No relevant sources were retrieved");
    expect(report.supportingEvidence).toEqual([]);
    expect(report.contradictingOrContextEvidence).toEqual([]);
    expect(report.retrieval).toBe("gemini-grounding");
  });
});
