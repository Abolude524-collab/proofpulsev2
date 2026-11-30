import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors } from "../theme/colors";
import { spacing } from "../theme/spacing";
import { typography } from "../theme/typography";

/**
 * Minimal error shape the alert can render. `AnalyzeErrorPayload` from
 * `shared/types` already fits, so the analysis hook needs no adapter.
 */
export type AnalysisError = {
  code: string;
  message: string;
  retryable: boolean;
};

interface ErrorAlertProps {
  error: AnalysisError;
  onRetry: () => void;
  onDismiss: () => void;
}

export default function ErrorAlert({ error, onRetry, onDismiss }: ErrorAlertProps) {
  return (
    <View
      style={styles.card}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
    >
      <View style={styles.row}>
        <View style={styles.badge} accessibilityElementsHidden importantForAccessibility="no">
          <Text style={styles.badgeGlyph}>!</Text>
        </View>

        <View style={styles.body}>
          <Text style={styles.title}>{"We couldn’t finish that analysis"}</Text>
          <Text style={styles.message}>{error.message}</Text>

          <View style={styles.actions}>
            {error.retryable ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Try the analysis again"
                onPress={onRetry}
                style={({ pressed }) => [
                  styles.retryButton,
                  pressed && styles.retryButtonPressed,
                ]}
              >
                <Text style={styles.retryLabel}>Try again</Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss this error"
              onPress={onDismiss}
              style={({ pressed }) => [
                styles.dismissButton,
                pressed && styles.dismissButtonPressed,
              ]}
            >
              <Text style={styles.dismissLabel}>Dismiss</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.error.bg,
    borderColor: colors.error.border,
    borderRadius: spacing.cardRadius,
    borderWidth: 1,
    padding: spacing.cardPadding,
    ...spacing.shadow,
  },
  row: {
    flexDirection: "row",
    gap: spacing.md,
  },
  badge: {
    alignItems: "center",
    borderColor: colors.error.border,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: colors.surface,
    height: 24,
    justifyContent: "center",
    width: 24,
  },
  badgeGlyph: {
    ...typography.smallMedium,
    color: colors.error.text,
    fontSize: 13,
    lineHeight: 16,
  },
  body: {
    flex: 1,
  },
  title: {
    ...typography.bodyMedium,
    color: colors.error.text,
    fontWeight: "600",
  },
  message: {
    ...typography.small,
    color: colors.error.text,
    marginTop: spacing.xs,
    opacity: 0.92,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  retryButton: {
    alignItems: "center",
    backgroundColor: colors.error.text,
    borderRadius: 10,
    justifyContent: "center",
    minHeight: 40,
    paddingHorizontal: spacing.lg,
  },
  retryButtonPressed: {
    opacity: 0.86,
  },
  retryLabel: {
    ...typography.smallMedium,
    color: colors.surface,
    fontWeight: "600",
  },
  dismissButton: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.error.border,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 40,
    paddingHorizontal: spacing.lg,
  },
  dismissButtonPressed: {
    backgroundColor: colors.error.bg,
  },
  dismissLabel: {
    ...typography.smallMedium,
    color: colors.error.text,
    fontWeight: "600",
  },
});
