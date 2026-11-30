import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AnalysisProgress } from "../components/AnalysisProgress";
import ErrorAlert from "../components/ErrorAlert";
import HowItWorks from "../components/HowItWorks";
import { ChevronIcon, LogoMark } from "../components/Icons";
import InputPanel from "../components/InputPanel";
import { useAnalysis, type AnalyzeParams } from "../hooks/useAnalysis";
import type { RootScreenProps } from "../navigation/RootNavigator";
import {
  APP_NAME,
  APP_TAGLINE,
  DEMO_PRIVACY_NOTICE,
  PRIVACY_NOTICE,
} from "../shared/constants";
import { colors } from "../theme/colors";
import { spacing } from "../theme/spacing";
import { typography } from "../theme/typography";

/**
 * The API answers with a fixed sample report when it has no provider key. That
 * is a server-side decision, so this only switches the footer copy: set
 * `EXPO_PUBLIC_DEMO_MODE=1` to say so in the app.
 */
const DEMO_MODE_ENABLED = (process.env.EXPO_PUBLIC_DEMO_MODE ?? "").trim() === "1";

const REVEAL_BLOCKS = 4;

/** Staggered fade-up on mount, skipped when the OS asks for reduced motion. */
function useReveal(count: number) {
  const values = useRef(
    Array.from({ length: count }, () => new Animated.Value(0)),
  ).current;

  useEffect(() => {
    let cancelled = false;

    const showAll = () => {
      for (const value of values) value.setValue(1);
    };

    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (cancelled) return;
        if (reduced) {
          showAll();
          return;
        }
        Animated.stagger(
          90,
          values.map((value) =>
            Animated.timing(value, {
              toValue: 1,
              duration: 420,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ),
        ).start();
      })
      .catch(showAll);

    return () => {
      cancelled = true;
    };
  }, [values]);

  return values;
}

function revealStyle(value: Animated.Value) {
  return {
    opacity: value,
    transform: [
      {
        translateY: value.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }),
      },
    ],
  };
}

export default function HomeScreen({ navigation }: RootScreenProps<"Home">) {
  const insets = useSafeAreaInsets();
  const { submit, cancel, reset, state, stage, report, error } = useAnalysis();
  const reveal = useReveal(REVEAL_BLOCKS);

  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  /** Kept so the error card can replay exactly what the user submitted. */
  const lastSubmission = useRef<AnalyzeParams | null>(null);

  const isBusy = state === "submitting" || state === "streaming";
  const privacyNotice = DEMO_MODE_ENABLED ? DEMO_PRIVACY_NOTICE : PRIVACY_NOTICE;

  const startAnalysis = useCallback(
    (params: AnalyzeParams) => {
      lastSubmission.current = params;
      submit(params);
    },
    [submit],
  );

  const submitText = useCallback(
    (text: string) => startAnalysis({ text }),
    [startAnalysis],
  );

  const submitImage = useCallback(
    (imageUri: string) => startAnalysis({ imageUri }),
    [startAnalysis],
  );

  const retry = useCallback(() => {
    const params = lastSubmission.current;
    if (params) submit(params);
  }, [submit]);

  useEffect(() => {
    if (state !== "done" || !report) return;
    navigation.navigate("Report", { report });
    // Hand the screen back in a clean state so returning here does not replay
    // the report and the next submission starts from idle.
    reset();
  }, [state, report, navigation, reset]);

  const openHowItWorks = useCallback(() => setHowItWorksOpen(true), []);
  const closeHowItWorks = useCallback(() => setHowItWorksOpen(false), []);

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.brand}>
          <View
            style={styles.mark}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <LogoMark size={34} color={colors.accent} />
          </View>
          <View>
            <Text style={styles.wordmark}>{APP_NAME}</Text>
            <Text style={styles.tagline}>{APP_TAGLINE}</Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="How it works"
          accessibilityHint="Opens a short explanation of the analysis steps and verdicts"
          accessibilityState={{ expanded: howItWorksOpen }}
          onPress={openHowItWorks}
          hitSlop={8}
          style={({ pressed }) => [styles.howButton, pressed && styles.howButtonPressed]}
        >
          <Text style={styles.howLabel}>How it works</Text>
          <ChevronIcon size={11} color={colors.muted} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.body}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + spacing.xxxl },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentInsetAdjustmentBehavior="never"
        >
          <Animated.View style={[styles.hero, revealStyle(reveal[0])]}>
            <View pointerEvents="none" style={styles.heroWash} />

            <View style={styles.eyebrow}>
              <View style={styles.eyebrowRule} />
              <Text style={styles.eyebrowLabel}>Evidence brief</Text>
            </View>

            <Text style={styles.heroTitle} accessibilityRole="header">
              Check any claim against real sources
            </Text>
            <Text style={styles.heroBody}>
              Paste a claim or share a screenshot. You get a source-linked brief that
              shows what supports it, what does not, and what is still unknown.
            </Text>
          </Animated.View>

          {DEMO_MODE_ENABLED ? (
            <Animated.View style={[styles.demoCard, revealStyle(reveal[1])]}>
              <View style={styles.demoDot} />
              <View style={styles.demoCopy}>
                <Text style={styles.demoTitle}>Demo mode — using sample data</Text>
                <Text style={styles.demoBody}>
                  Submissions return a fixed sample report. No search provider or model
                  is called.
                </Text>
              </View>
            </Animated.View>
          ) : null}

          <Animated.View style={[styles.panelSlot, revealStyle(reveal[2])]}>
            <InputPanel
              onSubmitText={submitText}
              onSubmitImage={submitImage}
              isLoading={isBusy}
              disabled={isBusy}
            />
          </Animated.View>

          {state === "streaming" && stage !== null ? (
            <View style={styles.progressSlot}>
              <AnalysisProgress stage={stage} onCancel={cancel} />
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorSlot}>
              <ErrorAlert error={error} onRetry={retry} onDismiss={reset} />
            </View>
          ) : null}

          <Animated.View style={[styles.footer, revealStyle(reveal[3])]}>
            <Text style={styles.footerNotice}>{privacyNotice}</Text>
            <Text style={styles.footerNotice}>
              AI-generated analysis can be wrong. Check the linked sources before making
              or sharing important decisions.
            </Text>
            <Text style={styles.footerMeta}>
              {APP_NAME} is an evidence-assistance prototype, not an authority on truth.
            </Text>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      <HowItWorks visible={howItWorksOpen} onClose={closeHowItWorks} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.canvas,
    flex: 1,
  },
  header: {
    alignItems: "center",
    backgroundColor: colors.canvas,
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: spacing.md,
    justifyContent: "space-between",
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  brand: {
    alignItems: "center",
    flexDirection: "row",
    flexShrink: 1,
    gap: spacing.sm + 2,
  },
  mark: {
    height: 34,
    width: 34,
  },
  wordmark: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: -0.2,
    lineHeight: 18,
  },
  tagline: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 14,
  },
  howButton: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    height: 36,
    paddingHorizontal: spacing.md,
  },
  howButtonPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  howLabel: {
    color: colors.inkSoft,
    fontSize: 12,
    fontWeight: "600",
  },
  body: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
  },
  hero: {
    position: "relative",
  },
  heroWash: {
    backgroundColor: colors.accentSoft,
    borderRadius: 160,
    height: 300,
    opacity: 0.85,
    position: "absolute",
    right: -110,
    top: -70,
    width: 300,
  },
  eyebrow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  eyebrowRule: {
    backgroundColor: colors.accent,
    borderRadius: 1,
    height: 2,
    width: 22,
  },
  eyebrowLabel: {
    ...typography.uppercase,
    color: colors.muted,
  },
  heroTitle: {
    ...typography.heroHeading,
    color: colors.ink,
    fontSize: 32,
    letterSpacing: -0.8,
    lineHeight: 37,
  },
  heroBody: {
    ...typography.body,
    color: colors.inkSoft,
    marginTop: spacing.md,
  },
  demoCard: {
    backgroundColor: colors.demo.bg,
    borderColor: colors.demo.border,
    borderRadius: spacing.cardRadius,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.xl,
    padding: spacing.lg,
  },
  demoDot: {
    backgroundColor: colors.demo.text,
    borderRadius: 4,
    height: 8,
    marginTop: 6,
    width: 8,
  },
  demoCopy: {
    flex: 1,
  },
  demoTitle: {
    ...typography.smallMedium,
    color: colors.demo.text,
    fontWeight: "600",
  },
  demoBody: {
    ...typography.small,
    color: colors.demo.text,
    marginTop: 2,
    opacity: 0.9,
  },
  panelSlot: {
    marginTop: spacing.xl,
  },
  progressSlot: {
    marginTop: spacing.lg,
  },
  errorSlot: {
    marginTop: spacing.lg,
  },
  footer: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    marginTop: spacing.xxxl,
    paddingTop: spacing.xl,
  },
  footerNotice: {
    ...typography.small,
    color: colors.muted,
  },
  footerMeta: {
    ...typography.caption,
    color: colors.muted,
    letterSpacing: 0,
    marginTop: spacing.xs,
    textTransform: "none",
  },
});
