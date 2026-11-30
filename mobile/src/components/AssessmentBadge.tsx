import { StyleSheet, Text, View } from "react-native";

import {
  assessmentDescription,
  assessmentLabel,
} from "../shared/assessment-display";
import type { Assessment } from "../shared/types";
import { assessmentPalette } from "../theme/colors";
import { spacing } from "../theme/spacing";
import { typography } from "../theme/typography";

interface AssessmentBadgeProps {
  assessment: Assessment;
}

/** Plain glyphs so the badge does not depend on the icon set. */
const ASSESSMENT_GLYPH: Record<Assessment, string> = {
  Supported: "\u2713",
  Contradicted: "\u2715",
  "Mixed evidence": "\u2696",
  "Insufficient evidence": "?",
};

export function AssessmentBadge({ assessment }: AssessmentBadgeProps) {
  const palette = assessmentPalette[assessment];
  const label = assessmentLabel(assessment);
  const description = assessmentDescription(assessment);

  return (
    <View
      accessible
      accessibilityLabel={`Assessment: ${label}. ${description}`}
      style={[
        styles.container,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <View style={styles.topRow}>
        <View style={[styles.glyphBadge, { backgroundColor: palette.border }]}>
          <Text style={[styles.glyph, { color: palette.text }]}>
            {ASSESSMENT_GLYPH[assessment]}
          </Text>
        </View>
        <Text style={[styles.eyebrow, { color: palette.text }]}>
          Assessment
        </Text>
      </View>

      <Text style={[styles.label, { color: palette.text }]}>{label}</Text>
      <Text style={[styles.description, { color: palette.text }]}>
        {description}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: spacing.cardRadius,
    padding: spacing.cardPadding,
    gap: spacing.md,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  glyphBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  glyph: {
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 18,
  },
  eyebrow: {
    ...typography.uppercase,
    opacity: 0.75,
  },
  label: {
    ...typography.heroHeading,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "700",
  },
  description: {
    ...typography.body,
    opacity: 0.82,
  },
});
