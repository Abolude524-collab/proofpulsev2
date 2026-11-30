import { useEffect } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import type { AnalyzeStage } from "../shared/types";
import { colors } from "../theme/colors";
import { spacing } from "../theme/spacing";
import { typography } from "../theme/typography";

interface AnalysisProgressProps {
  stage: AnalyzeStage;
  onCancel: () => void;
}

type StepState = "done" | "active" | "pending";

const STEPS: readonly { id: AnalyzeStage; label: string }[] = [
  { id: "extracting", label: "Extracting claim" },
  { id: "retrieving", label: "Retrieving evidence" },
  { id: "assessing", label: "Assessing evidence" },
];

const STATUS_WORD: Record<StepState, string> = {
  done: "Done",
  active: "In progress",
  pending: "Waiting",
};

/**
 * Emerald-600 fills the completed marker; emerald-700 labels it so the text
 * keeps AA contrast against the white card.
 */
const DONE_MARK = "#059669";
const DONE_TEXT = "#047857";

function CheckMark() {
  return (
    <Svg width={14} height={14} viewBox="0 0 14 14" fill="none">
      <Path
        d="M2.7 7.4 5.6 10.2 11.3 4"
        stroke={colors.surface}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function AnalysisProgress({ stage, onCancel }: AnalysisProgressProps) {
  const currentIndex = Math.max(
    0,
    STEPS.findIndex((step) => step.id === stage),
  );
  const currentStep = STEPS[currentIndex];

  // Each step row carries its own accessible label, but a label only speaks
  // when it is focused. The announcement is what tells a screen-reader user
  // that the pipeline moved on while they were waiting.
  useEffect(() => {
    if (!currentStep) return;
    AccessibilityInfo.announceForAccessibility(
      `Step ${currentIndex + 1} of ${STEPS.length}: ${currentStep.label}`,
    );
  }, [currentIndex, currentStep]);

  return (
    <Animated.View
      entering={FadeIn.duration(260).reduceMotion(ReduceMotion.System)}
      style={styles.card}
    >
      <View style={styles.header}>
        <View style={styles.dotRing}>
          <View style={styles.dot} />
        </View>
        <Text style={styles.headerText} accessibilityLiveRegion="polite">
          Analysis in progress
        </Text>
      </View>

      {STEPS.map((step, index) => {
        const status: StepState =
          index < currentIndex ? "done" : index === currentIndex ? "active" : "pending";
        const isLast = index === STEPS.length - 1;

        return (
          <View
            key={step.id}
            style={[styles.step, isLast && styles.stepLast]}
            accessible
            accessibilityRole="text"
            accessibilityLabel={`Step ${index + 1} of ${STEPS.length}: ${step.label}, ${STATUS_WORD[status]}`}
            accessibilityState={{ busy: status === "active" }}
          >
            <View style={styles.rail}>
              <View
                style={[
                  styles.circle,
                  status === "done" && styles.circleDone,
                  status === "active" && styles.circleActive,
                  status === "pending" && styles.circlePending,
                ]}
              >
                {status === "done" ? <CheckMark /> : null}
                {status === "active" ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : null}
              </View>

              {isLast ? null : (
                <View
                  style={[
                    styles.connector,
                    status === "done" ? styles.connectorDone : styles.connectorPending,
                  ]}
                />
              )}
            </View>

            <Text
              style={[
                styles.label,
                status === "done" && styles.labelDone,
                status === "active" && styles.labelActive,
                status === "pending" && styles.labelPending,
              ]}
            >
              {step.label}
            </Text>
          </View>
        );
      })}

      <View style={styles.footer}>
        <Pressable
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel="Stop waiting"
          accessibilityHint="Ends this analysis and returns to your input"
          hitSlop={8}
          style={({ pressed }) => [styles.cancel, pressed && styles.cancelPressed]}
        >
          <Text style={styles.cancelText}>Stop waiting</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

export default AnalysisProgress;

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: spacing.cardRadius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.cardPadding,
    ...spacing.shadow,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  dotRing: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.sm,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  headerText: {
    ...typography.uppercase,
    color: colors.muted,
  },
  step: {
    flexDirection: "row",
    alignItems: "stretch",
    minHeight: 52,
    columnGap: spacing.md,
  },
  stepLast: {
    minHeight: 30,
  },
  rail: {
    width: 30,
    alignItems: "center",
  },
  circle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  circleDone: {
    backgroundColor: DONE_MARK,
    borderColor: DONE_MARK,
  },
  circleActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  circlePending: {
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
  },
  connector: {
    width: 2,
    flex: 1,
    minHeight: 10,
    borderRadius: 1,
    marginVertical: 3,
  },
  connectorDone: {
    backgroundColor: DONE_MARK,
  },
  connectorPending: {
    backgroundColor: colors.border,
  },
  label: {
    ...typography.body,
    flex: 1,
    paddingTop: 4,
  },
  labelDone: {
    color: DONE_TEXT,
    fontWeight: "500",
  },
  labelActive: {
    color: colors.accent,
    fontWeight: "600",
  },
  labelPending: {
    color: colors.muted,
  },
  footer: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cancel: {
    alignSelf: "flex-start",
    minHeight: 44,
    justifyContent: "center",
    paddingRight: spacing.md,
  },
  cancelPressed: {
    opacity: 0.55,
  },
  cancelText: {
    ...typography.smallMedium,
    color: colors.inkSoft,
  },
});
