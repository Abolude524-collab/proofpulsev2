import { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import type { RouteProp } from "@react-navigation/native";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import Animated, { FadeInUp } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { AssessmentBadge } from "../components/AssessmentBadge";
import { EvidenceGroup } from "../components/EvidenceGroup";
import { CopyIcon } from "../components/Icons";
import { formatTimestamp } from "../shared/format";
import { buildReportText } from "../shared/report-text";
import type { EvidenceReport, RetrievalProvider } from "../shared/types";
import { colors } from "../theme/colors";
import { spacing } from "../theme/spacing";
import { typography } from "../theme/typography";

export type ReportScreenParams = { report: EvidenceReport };

export type ReportStackParamList = {
  Home: undefined;
  Report: ReportScreenParams;
};

const RETRIEVAL_LABELS: Record<RetrievalProvider, string> = {
  "gemini-grounding": "Google Search grounding",
  tavily: "Tavily",
  sample: "Sample data",
};

const COPY_FEEDBACK_MS = 2400;

export default function ReportScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<ReportStackParamList, "Report">>();
  const route = useRoute<RouteProp<ReportStackParamList, "Report">>();
  const report = route.params.report;

  const [queriesOpen, setQueriesOpen] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, []);

  const handleCopy = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(buildReportText(report));
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }

    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopyState("idle"), COPY_FEEDBACK_MS);
  }, [report]);

  const handleCheckAnother = useCallback(() => {
    navigation.reset({ index: 0, routes: [{ name: "Home" }] });
  }, [navigation]);

  const analyzedAt = formatTimestamp(report.analyzedAt);
  const queriesCount = report.searchQueries.length;

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInUp.duration(340)} style={styles.content}>
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={12}
              onPress={() => navigation.goBack()}
              style={({ pressed }) => [
                styles.backButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.backGlyph}>{"\u2190"}</Text>
            </Pressable>

            <View style={styles.headerTitles}>
              <Text style={styles.eyebrow}>ProofPulse</Text>
              <Text accessibilityRole="header" style={styles.screenTitle}>
                Evidence Brief
              </Text>
            </View>
          </View>

          {report.mode === "sample" ? (
            <View style={styles.sampleBanner}>
              <View style={styles.sampleMarker} />
              <Text style={styles.sampleText}>
                This is a sample report using pre-loaded data.
              </Text>
            </View>
          ) : null}

          <View style={styles.claimCard}>
            <Text style={styles.claimLabel}>Claim under review</Text>
            <Text style={styles.claimText}>{report.claim}</Text>
          </View>

          <AssessmentBadge assessment={report.assessment} />

          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              What we found
            </Text>
            <Text style={styles.summaryText}>{report.summary}</Text>
          </View>

          {report.subclaims && report.subclaims.length > 0 ? (
            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                What the claim asserts
              </Text>
              <BulletList items={report.subclaims} />
            </View>
          ) : null}

          <View style={styles.rule} />

          <EvidenceGroup
            title="Supporting Evidence"
            items={report.supportingEvidence}
            emptyMessage="No supporting evidence found"
          />

          <EvidenceGroup
            title="Contradicting & Contextual Evidence"
            items={report.contradictingOrContextEvidence}
            emptyMessage="No contradicting evidence found"
          />

          {queriesCount > 0 ? (
            <View style={styles.section}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Search queries, ${queriesCount}`}
                accessibilityState={{ expanded: queriesOpen }}
                onPress={() => setQueriesOpen((open) => !open)}
                style={({ pressed }) => [
                  styles.toggleHeader,
                  pressed && styles.pressed,
                ]}
              >
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  Search Queries
                </Text>
                <View style={styles.toggleMeta}>
                  <Text style={styles.toggleCount}>{queriesCount}</Text>
                  <Text style={styles.chevron}>
                    {queriesOpen ? "\u25be" : "\u25b8"}
                  </Text>
                </View>
              </Pressable>

              {queriesOpen ? (
                <View style={styles.queryList}>
                  {report.searchQueries.map((query, index) => (
                    <View key={`${index}-${query}`} style={styles.queryRow}>
                      <Text style={styles.queryIndex}>
                        {String(index + 1).padStart(2, "0")}
                      </Text>
                      <Text style={styles.queryText}>{query}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          {report.unknowns.length > 0 ? (
            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                What remains unknown
              </Text>
              <BulletList items={report.unknowns} />
            </View>
          ) : null}

          {report.limitations.length > 0 ? (
            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                Limitations
              </Text>
              <BulletList items={report.limitations} />
            </View>
          ) : null}

          {report.consistencyNotes && report.consistencyNotes.length > 0 ? (
            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                Trust checks applied
              </Text>
              <BulletList items={report.consistencyNotes} />
            </View>
          ) : null}

          <View style={styles.rule} />

          <View style={styles.metaCard}>
            <Text style={styles.metaEyebrow}>Report details</Text>
            <MetaRow
              label="Model"
              value={report.model?.trim() || "Not recorded"}
            />
            <MetaRow label="Retrieval" value={RETRIEVAL_LABELS[report.retrieval]} />
            <MetaRow label="Analyzed" value={analyzedAt ?? "Not recorded"} />
            <Text style={styles.disclaimer}>
              AI-generated analysis can be wrong. Check the linked sources
              before making or sharing important decisions.
            </Text>
          </View>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                copyState === "copied" ? "Report copied" : "Copy report"
              }
              accessibilityHint="Copies the whole brief, with its sources, to the clipboard"
              onPress={handleCopy}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.primaryButtonPressed,
              ]}
            >
              <CopyIcon size={16} color={colors.surface} />
              <Text style={styles.primaryLabel}>
                {copyState === "copied" ? "Copied to clipboard" : "Copy Report"}
              </Text>
            </Pressable>

            {copyState !== "idle" ? (
              <Text
                accessibilityLiveRegion="polite"
                style={[
                  styles.copyStatus,
                  copyState === "failed" && styles.copyStatusError,
                ]}
              >
                {copyState === "copied"
                  ? "Report copied to clipboard."
                  : "Could not copy the report. Please try again."}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Check another claim"
              onPress={handleCheckAnother}
              style={({ pressed }) => [
                styles.secondaryButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.secondaryLabel}>Check Another Claim</Text>
            </Pressable>
          </View>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

function BulletList({ items }: { items: string[] }) {
  return (
    <View style={styles.bulletList}>
      {items.map((item, index) => (
        <View key={`${index}-${item}`} style={styles.bulletRow}>
          <Text style={styles.bulletGlyph}>{"\u2022"}</Text>
          <Text style={styles.bulletText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaRow}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl + spacing.xxl,
  },
  content: {
    gap: spacing.xxl,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...spacing.shadow,
  },
  backGlyph: {
    fontSize: 18,
    lineHeight: 22,
    color: colors.ink,
  },
  pressed: {
    opacity: 0.6,
  },
  headerTitles: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    ...typography.uppercase,
    color: colors.muted,
  },
  screenTitle: {
    ...typography.heroHeading,
    fontSize: 26,
    lineHeight: 32,
    color: colors.ink,
  },
  sampleBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.demo.bg,
    borderWidth: 1,
    borderColor: colors.demo.border,
    borderRadius: spacing.innerRadius,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  sampleMarker: {
    width: 6,
    height: 28,
    borderRadius: 3,
    backgroundColor: colors.demo.text,
  },
  sampleText: {
    ...typography.smallMedium,
    color: colors.demo.text,
    flex: 1,
  },
  claimCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.accent,
    borderRadius: spacing.innerRadius,
    padding: spacing.cardPadding,
    gap: spacing.sm,
    ...spacing.shadow,
  },
  claimLabel: {
    ...typography.uppercase,
    color: colors.muted,
  },
  claimText: {
    ...typography.sectionHeading,
    fontSize: 20,
    lineHeight: 28,
    color: colors.ink,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.sectionHeading,
    color: colors.ink,
  },
  summaryText: {
    ...typography.body,
    color: colors.inkSoft,
  },
  rule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderStrong,
  },
  toggleHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  toggleMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  toggleCount: {
    ...typography.caption,
    color: colors.muted,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    overflow: "hidden",
  },
  chevron: {
    ...typography.bodyMedium,
    color: colors.muted,
  },
  queryList: {
    gap: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: spacing.innerRadius,
    padding: spacing.lg,
  },
  queryRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  queryIndex: {
    ...typography.caption,
    color: colors.muted,
    paddingTop: 3,
  },
  queryText: {
    ...typography.small,
    color: colors.inkSoft,
    flex: 1,
  },
  bulletList: {
    gap: spacing.sm,
  },
  bulletRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  bulletGlyph: {
    ...typography.body,
    color: colors.muted,
    lineHeight: 22,
  },
  bulletText: {
    ...typography.body,
    color: colors.inkSoft,
    flex: 1,
  },
  metaCard: {
    gap: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: spacing.innerRadius,
    padding: spacing.lg,
  },
  metaEyebrow: {
    ...typography.uppercase,
    color: colors.muted,
    marginBottom: spacing.xs,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.lg,
  },
  metaLabel: {
    ...typography.small,
    color: colors.muted,
  },
  metaValue: {
    ...typography.smallMedium,
    color: colors.inkSoft,
    flexShrink: 1,
    textAlign: "right",
  },
  disclaimer: {
    ...typography.small,
    color: colors.muted,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
  },
  actions: {
    gap: spacing.md,
  },
  primaryButton: {
    backgroundColor: colors.accent,
    borderRadius: spacing.innerRadius,
    paddingVertical: spacing.lg,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  primaryButtonPressed: {
    backgroundColor: colors.accentStrong,
  },
  primaryLabel: {
    ...typography.bodyMedium,
    fontWeight: "700",
    color: colors.surface,
  },
  copyStatus: {
    ...typography.small,
    color: colors.muted,
    textAlign: "center",
  },
  copyStatusError: {
    color: colors.error.text,
  },
  secondaryButton: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: spacing.innerRadius,
    paddingVertical: spacing.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryLabel: {
    ...typography.bodyMedium,
    fontWeight: "600",
    color: colors.ink,
  },
});
