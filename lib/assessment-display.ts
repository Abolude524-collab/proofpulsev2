import type { Assessment } from "@/lib/types";

/**
 * User-facing wording for each verdict.
 *
 * The technical labels (Supported, Contradicted, Mixed evidence, Insufficient
 * evidence) remain the contract with the model, the Zod schema, the
 * reconciliation rules, and stored fixtures. This map is the only place they
 * are translated into plain English for the interface and the copied report.
 */
export const ASSESSMENT_DISPLAY: Record<
  Assessment,
  { label: string; description: string }
> = {
  Supported: {
    label: "Likely True",
    description: "The available evidence supports the claim.",
  },
  Contradicted: {
    label: "Likely False",
    description: "Reliable evidence contradicts the claim.",
  },
  "Mixed evidence": {
    label: "Partly True / Conflicting Evidence",
    description:
      "Some evidence supports the claim, but other evidence challenges it, or only part of it is accurate.",
  },
  "Insufficient evidence": {
    label: "Not Enough Evidence",
    description:
      "ProofPulse couldn't find enough reliable information to decide.",
  },
};

export function assessmentLabel(assessment: Assessment): string {
  return ASSESSMENT_DISPLAY[assessment].label;
}

export function assessmentDescription(assessment: Assessment): string {
  return ASSESSMENT_DISPLAY[assessment].description;
}
