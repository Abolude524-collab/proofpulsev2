import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  assessmentDescription,
  assessmentLabel,
} from "../shared/assessment-display";
import { ASSESSMENTS, type Assessment } from "../shared/types";
import { assessmentPalette, colors } from "../theme/colors";
import { spacing } from "../theme/spacing";
import { typography } from "../theme/typography";
import {
  CheckIcon,
  CloseIcon,
  QuestionIcon,
  ScaleIcon,
  XIcon,
} from "./Icons";

interface HowItWorksProps {
  visible: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    title: "Extract the Claim",
    body: "AI identifies the core factual claim from your text or image.",
  },
  {
    title: "Search for Evidence",
    body: "Multiple sources are searched for relevant information.",
  },
  {
    title: "Assess the Evidence",
    body: "AI evaluates each source and delivers a verdict.",
  },
] as const;

const MONO_FONT = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

function VerdictIcon({
  assessment,
  color,
  size,
}: {
  assessment: Assessment;
  color: string;
  size: number;
}) {
  switch (assessment) {
    case "Supported":
      return <CheckIcon size={size} color={color} />;
    case "Contradicted":
      return <XIcon size={size} color={color} />;
    case "Mixed evidence":
      return <ScaleIcon size={size} color={color} />;
    case "Insufficient evidence":
    default:
      return <QuestionIcon size={size} color={color} />;
  }
}

/**
 * Explains the pipeline and the four verdicts. Presented as a bottom sheet so
 * the input stays visible behind it and the explanation never feels like a
 * dead end: the backdrop, the header button and the footer button all close it.
 */
export default function HowItWorks({ visible, onClose }: HowItWorksProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        {/* Tap-to-dismiss surface. It stays out of the accessibility tree on
            purpose: the header and footer buttons are the announced exits. */}
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={onClose}
          style={styles.backdropPress}
        />

        <View
          accessibilityViewIsModal
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
        >
          <View style={styles.grabber} />

          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>Method</Text>
              <Text accessibilityRole="header" style={styles.title}>
                How ProofPulse Works
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close how ProofPulse works"
              hitSlop={12}
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && styles.closeButtonPressed,
              ]}
            >
              <CloseIcon size={16} color={colors.inkSoft} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.intro}>
              ProofPulse turns your input into one checkable claim, retrieves public
              sources, and explains how each source relates to that claim. The
              model’s memory is never used as evidence.
            </Text>

            <View style={styles.steps}>
              {STEPS.map((step, index) => (
                <View key={step.title} style={styles.step}>
                  <View
                    style={styles.stepNumber}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    <Text style={styles.stepNumberText}>{index + 1}</Text>
                  </View>

                  <View style={styles.stepCopy}>
                    <Text style={styles.stepTitle}>{step.title}</Text>
                    <Text style={styles.stepBody}>{step.body}</Text>
                  </View>
                </View>
              ))}
            </View>

            <View style={styles.verdicts}>
              <Text style={styles.sectionLabel} accessibilityRole="header">
                Understanding Verdicts
              </Text>

              {ASSESSMENTS.map((assessment) => {
                const palette = assessmentPalette[assessment];
                const label = assessmentLabel(assessment);
                const description = assessmentDescription(assessment);

                return (
                  <View
                    key={assessment}
                    accessible
                    accessibilityLabel={`${label}. ${description}`}
                    style={[
                      styles.verdict,
                      { backgroundColor: palette.bg, borderColor: palette.border },
                    ]}
                  >
                    <View style={[styles.verdictIcon, { backgroundColor: palette.border }]}>
                      <VerdictIcon assessment={assessment} color={palette.text} size={16} />
                    </View>

                    <View style={styles.verdictCopy}>
                      <Text style={[styles.verdictLabel, { color: palette.text }]}>
                        {label}
                      </Text>
                      <Text style={[styles.verdictBody, { color: palette.text }]}>
                        {description}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            <Text style={styles.footnote}>
              Every link in a report comes from the retrieval record, so you can open
              the same sources yourself. AI-generated analysis can still be wrong.
            </Text>
          </ScrollView>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close the explanation"
            onPress={onClose}
            style={({ pressed }) => [styles.doneButton, pressed && styles.doneButtonPressed]}
          >
            <Text style={styles.doneLabel}>Got it</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    backgroundColor: "rgba(23, 32, 51, 0.44)",
    flex: 1,
    justifyContent: "flex-end",
  },
  backdropPress: {
    flex: 1,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    maxHeight: "90%",
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    ...spacing.shadow,
  },
  grabber: {
    alignSelf: "center",
    backgroundColor: colors.borderStrong,
    borderRadius: 2,
    height: 4,
    marginBottom: spacing.lg,
    width: 40,
  },
  header: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.md,
    justifyContent: "space-between",
  },
  headerCopy: {
    flexShrink: 1,
  },
  eyebrow: {
    ...typography.uppercase,
    color: colors.accent,
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.heroHeading,
    color: colors.ink,
    fontSize: 24,
    letterSpacing: -0.4,
    lineHeight: 30,
  },
  closeButton: {
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  closeButtonPressed: {
    backgroundColor: colors.border,
  },
  scroll: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: spacing.lg,
    paddingTop: spacing.lg,
  },
  intro: {
    ...typography.body,
    color: colors.inkSoft,
  },
  steps: {
    marginTop: spacing.xl,
  },
  step: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  stepNumber: {
    alignItems: "center",
    backgroundColor: colors.accentSoft,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  stepNumberText: {
    color: colors.accentStrong,
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 18,
  },
  stepCopy: {
    flex: 1,
    paddingTop: 3,
  },
  stepTitle: {
    ...typography.bodyMedium,
    color: colors.ink,
    fontWeight: "600",
  },
  stepBody: {
    ...typography.small,
    color: colors.muted,
    marginTop: 2,
  },
  verdicts: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderRadius: spacing.cardRadius,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  sectionLabel: {
    ...typography.uppercase,
    color: colors.muted,
    marginBottom: spacing.xs,
  },
  verdict: {
    alignItems: "flex-start",
    borderRadius: spacing.innerRadius,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  verdictIcon: {
    alignItems: "center",
    borderRadius: 999,
    height: 28,
    justifyContent: "center",
    width: 28,
  },
  verdictCopy: {
    flex: 1,
  },
  verdictLabel: {
    ...typography.smallMedium,
    fontWeight: "700",
  },
  verdictBody: {
    ...typography.small,
    marginTop: 2,
    opacity: 0.86,
  },
  footnote: {
    ...typography.small,
    color: colors.muted,
    marginTop: spacing.lg,
  },
  doneButton: {
    alignItems: "center",
    backgroundColor: colors.accent,
    borderRadius: 14,
    justifyContent: "center",
    marginTop: spacing.sm,
    minHeight: 50,
  },
  doneButtonPressed: {
    backgroundColor: colors.accentStrong,
  },
  doneLabel: {
    color: colors.surface,
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: 0.2,
    lineHeight: 20,
  },
});
