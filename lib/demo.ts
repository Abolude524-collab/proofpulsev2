import type { EvidenceReport } from "@/lib/types";

export const SAMPLE_LABEL = "Sample report — not a live analysis";

/**
 * Sample rows state honestly that nothing was checked: no request was made and
 * no real page exists behind the URL. `not_checked` is never upgraded.
 */
const SAMPLE_VERIFICATION = {
  verificationStatus: "not_checked",
  verificationReason: "sample_data",
  checkedAt: null,
  sourceType: "unclassified",
} as const;

/**
 * Static fixtures used only when no API key is configured. They are deliberately
 * built with example.org URLs and fictional publishers so nothing here can be
 * mistaken for a retrieved source or for a result about the user's input.
 */
const SAMPLE_REPORTS: Record<"mixed" | "insufficient", EvidenceReport> = {
  mixed: {
    claim:
      "Starting next January, all packaged bread sold in the country will have to carry a government “high salt” warning label.",
    assessment: "Mixed evidence",
    summary:
      "The retrieved sample sources describe a draft proposal, not a final rule. One official notice says the labelling requirement is still under review and that no start date has been set, while an earlier announcement describes a January target. The sources disagree about whether the policy is confirmed, so the claim is partly accurate but materially incomplete.",
    supportingEvidence: [
      {
        id: "s1",
        title: "Agency publishes draft proposal for salt warning labels",
        publisher: "National Food Standards Agency (sample)",
        url: "https://example.org/food-agency/draft-salt-labelling",
        date: "2026-08-14",
        relevance:
          "This sample notice describes a draft proposal that would require salt warning labels on packaged bread, which supports the direction of the claim.",
        relationship: "supports",
        subclaim: "Packaged bread will have to carry a high-salt warning label.",
        ...SAMPLE_VERIFICATION,
      },
    ],
    contradictingOrContextEvidence: [
      {
        id: "s2",
        title: "Ministry says labelling rule is still under review",
        publisher: "Ministry of Health (sample)",
        url: "https://example.org/ministry/labelling-review",
        date: "2026-09-30",
        relevance:
          "This sample notice says the rule has not been finalised and that no implementation date has been agreed, which conflicts with the claim's January start date.",
        relationship: "contradicts",
        subclaim: "The requirement starts next January.",
        ...SAMPLE_VERIFICATION,
      },
      {
        id: "s3",
        title: "Bakers' association questions labelling timeline",
        publisher: "National Bakers Association (sample)",
        url: "https://example.org/bakers-association/timeline",
        date: null,
        relevance:
          "This sample statement adds context about industry objections to the timeline; it does not establish whether the rule will take effect.",
        relationship: "context",
        subclaim: "The requirement starts next January.",
        ...SAMPLE_VERIFICATION,
      },
    ],
    subclaims: [
      "Packaged bread will have to carry a high-salt warning label.",
      "The requirement starts next January.",
    ],
    unknowns: [
      "Whether the draft proposal has been approved as a final rule.",
      "Whether the requirement would apply to all packaged bread or only some categories.",
      "What the actual implementation date will be.",
    ],
    limitations: [
      "Sample fixture only. It does not reflect your input and was not produced by a live search.",
      "The fixture contains three short source stand-ins and is not a complete review.",
    ],
    mode: "sample",
    analyzedAt: null,
    model: null,
    retrieval: "sample",
    searchQueries: [],
  },
  insufficient: {
    claim:
      "A new study found that drinking coffee before 8 a.m. doubles the risk of memory loss in adults over 50.",
    assessment: "Insufficient evidence",
    summary:
      "The retrieved sample sources repeat or discuss the claim, but none of them points to a primary study that measured the effect described. Without the original research, the size and direction of any association cannot be checked. This does not mean the claim is true or false.",
    supportingEvidence: [],
    contradictingOrContextEvidence: [
      {
        id: "s1",
        title: "Viral post repeats coffee and memory claim",
        publisher: "Community Health Digest (sample)",
        url: "https://example.org/digest/coffee-memory-claim",
        date: "2026-09-02",
        relevance:
          "This sample article repeats the claim but does not link to a study, a sample size, or a measurement method, so it is context rather than direct evidence.",
        relationship: "context",
        subclaim: "A study exists that measured the effect.",
        ...SAMPLE_VERIFICATION,
      },
      {
        id: "s2",
        title: "Registry search returns no matching trial",
        publisher: "Clinical Trials Registry (sample)",
        url: "https://example.org/registry/coffee-cognition",
        date: null,
        relevance:
          "This sample registry page shows no registered trial matching the described intervention and outcome, which leaves the claim unsupported rather than disproved.",
        relationship: "context",
        subclaim: "A study exists that measured the effect.",
        ...SAMPLE_VERIFICATION,
      },
    ],
    subclaims: [
      "A study exists that measured the effect.",
      "Drinking coffee before 8 a.m. doubles the risk of memory loss in adults over 50.",
    ],
    unknowns: [
      "Whether a primary study exists, and where it was published.",
      "How “memory loss” was defined and measured.",
      "Whether the finding was adjusted for sleep, age, or other differences.",
    ],
    limitations: [
      "Sample fixture only. It does not reflect your input and was not produced by a live search.",
      "Only two stand-in sources were reviewed, and neither is primary research.",
    ],
    mode: "sample",
    analyzedAt: null,
    model: null,
    retrieval: "sample",
    searchQueries: [],
  },
};

export type SampleKind = keyof typeof SAMPLE_REPORTS;

export function isSampleKind(value: unknown): value is SampleKind {
  return value === "mixed" || value === "insufficient";
}

export function getSampleReport(kind: SampleKind): EvidenceReport {
  return SAMPLE_REPORTS[kind];
}
