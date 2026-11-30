import { describe, expect, it } from "vitest";

import {
  ASSESSMENT_DISPLAY,
  assessmentDescription,
  assessmentLabel,
} from "@/lib/assessment-display";
import { getSampleReport } from "@/lib/demo";
import { buildReportText } from "@/lib/report-text";
import { ASSESSMENTS } from "@/lib/types";

describe("assessment display labels", () => {
  it("maps each technical verdict to the approved plain-language label", () => {
    expect(assessmentLabel("Supported")).toBe("Likely True");
    expect(assessmentLabel("Contradicted")).toBe("Likely False");
    expect(assessmentLabel("Mixed evidence")).toBe(
      "Partly True / Conflicting Evidence",
    );
    expect(assessmentLabel("Insufficient evidence")).toBe("Not Enough Evidence");
  });

  it("keeps a description for every internal verdict", () => {
    for (const assessment of ASSESSMENTS) {
      const entry = ASSESSMENT_DISPLAY[assessment];
      expect(entry.label.length).toBeGreaterThan(0);
      expect(entry.description.length).toBeGreaterThan(0);
      expect(assessmentDescription(assessment)).toBe(entry.description);
    }
  });

  it("does not expose technical verdict names as user-facing labels", () => {
    for (const assessment of ASSESSMENTS) {
      expect(assessmentLabel(assessment)).not.toBe(assessment);
    }
  });
});

describe("copied report wording", () => {
  it("writes the plain-language verdict instead of the internal value", () => {
    const text = buildReportText(getSampleReport("mixed"));

    expect(text).toContain("Assessment: Partly True / Conflicting Evidence");
    expect(text).not.toContain("Assessment: Mixed evidence");
  });
});
