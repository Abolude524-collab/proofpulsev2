import { useCallback } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";

import {
  SOURCE_TYPE_DISPLAY,
  citationHeading,
  formatDate,
  formatTimestamp,
  publisherLabel,
  verificationDisplay,
} from "../shared/format";
import type {
  EvidenceItem,
  EvidenceRelationship,
  SourceVerification,
  SourceVerificationStatus,
} from "../shared/types";
import { isValidHttpUrl } from "../shared/validation";
import { colors } from "../theme/colors";
import { spacing } from "../theme/spacing";
import { typography } from "../theme/typography";
import { ExternalIcon } from "./Icons";

interface EvidenceCardProps {
  item: EvidenceItem;
}

type RelationshipStyle = { label: string; bg: string; border: string; text: string };

const RELATIONSHIP_STYLES: Record<EvidenceRelationship, RelationshipStyle> = {
  supports: {
    label: "Supports",
    bg: colors.supported.bg,
    border: colors.supported.border,
    text: colors.supported.text,
  },
  contradicts: {
    label: "Contradicts",
    bg: colors.contradicted.bg,
    border: colors.contradicted.border,
    text: colors.contradicted.text,
  },
  context: {
    label: "Context",
    bg: colors.surfaceMuted,
    border: colors.borderStrong,
    text: colors.inkSoft,
  },
};

const VERIFICATION_TONE: Record<SourceVerificationStatus, string> = {
  content_verified: colors.supported.text,
  link_checked: colors.focus,
  inaccessible: colors.contradicted.text,
  unverified: colors.muted,
  not_checked: colors.muted,
};

const QUOTE_CAPTION: Record<NonNullable<EvidenceItem["quoteKind"]>, string> = {
  page: "Quoted from the source page",
  search_snippet: "Search result text, not verified against the page",
  unverified: "Text supplied with the search result",
};

export function EvidenceCard({ item }: EvidenceCardProps) {
  const relationship = RELATIONSHIP_STYLES[item.relationship];
  const publisher = publisherLabel(item);
  const publishedOn = formatDate(item.date);
  // Mirrors the web card: title, then publisher, then the address itself. A blank
  // "Untitled source" label is never used because it tells the reader nothing.
  const heading = citationHeading(item);
  const meta = [publisher !== heading ? publisher : null, publishedOn]
    .filter(Boolean)
    .join(" \u00b7 ");
  const linkUrl = item.resolvedUrl ?? item.url;
  const linkIsUsable = isValidHttpUrl(linkUrl);
  const accessed = item.checkedAt ? formatTimestamp(item.checkedAt) : null;
  const verification: SourceVerification | null = item.verificationStatus
    ? {
        status: item.verificationStatus,
        reason: item.verificationReason ?? "provider_metadata_only",
        checkedAt: item.checkedAt ?? null,
      }
    : null;

  const openSource = useCallback(async () => {
    if (!linkIsUsable) return;
    try {
      await WebBrowser.openBrowserAsync(linkUrl);
    } catch {
      // No in-app or system browser available. The URL still appears in the
      // copied report, so failing quietly avoids a dead-end error dialog.
    }
  }, [linkUrl, linkIsUsable]);

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View
          style={[
            styles.pill,
            { backgroundColor: relationship.bg, borderColor: relationship.border },
          ]}
        >
          <Text style={[styles.pillLabel, { color: relationship.text }]}>
            {relationship.label}
          </Text>
        </View>
        {item.id ? (
          <Text numberOfLines={1} style={styles.sourceId}>
            {item.id.toUpperCase()}
          </Text>
        ) : null}
      </View>

      <Text style={styles.title}>{heading}</Text>

      {meta ? <Text style={styles.meta}>{meta}</Text> : null}

      {verification ? (
        <Text
          style={[
            styles.verification,
            { color: VERIFICATION_TONE[verification.status] },
          ]}
        >
          {verificationDisplay(verification)}
          {accessed ? ` \u00b7 accessed ${accessed}` : ""}
        </Text>
      ) : null}

      {item.subclaim ? (
        <Text style={styles.subclaim}>
          <Text style={styles.subclaimLabel}>ABOUT </Text>
          {item.subclaim}
        </Text>
      ) : null}

      <Text style={styles.relevance}>{item.relevance}</Text>

      {item.sourceExcerpt ? (
        <View style={styles.excerpt}>
          <Text style={styles.excerptLabel}>{QUOTE_CAPTION[item.quoteKind ?? "unverified"]}</Text>
          <Text style={styles.excerptText}>{item.sourceExcerpt}</Text>
        </View>
      ) : null}

      {linkIsUsable ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Open source: ${heading}`}
          accessibilityHint="Opens the source page in a browser"
          hitSlop={8}
          onPress={openSource}
          style={({ pressed }) => [styles.link, pressed && styles.linkPressed]}
        >
          <Text style={styles.linkText}>Open source</Text>
          <ExternalIcon size={13} color={colors.focus} />
        </Pressable>
      ) : (
        <Text style={styles.linkUnavailable}>Source link unavailable</Text>
      )}

      {item.sourceType && item.sourceType !== "unclassified" ? (
        <Text style={styles.footer}>
          {SOURCE_TYPE_DISPLAY[item.sourceType].toLowerCase()}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: spacing.innerRadius,
    padding: spacing.lg,
    gap: spacing.sm,
    ...spacing.shadow,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  pillLabel: {
    ...typography.uppercase,
    letterSpacing: 0.8,
  },
  sourceId: {
    ...typography.caption,
    color: colors.muted,
    letterSpacing: 0.6,
  },
  title: {
    ...typography.bodyMedium,
    fontWeight: "700",
    color: colors.ink,
  },
  meta: {
    ...typography.small,
    color: colors.muted,
  },
  verification: {
    ...typography.small,
    fontWeight: "600",
  },
  subclaim: {
    ...typography.small,
    color: colors.muted,
    lineHeight: 18,
  },
  subclaimLabel: {
    ...typography.uppercase,
    color: colors.muted,
  },
  footer: {
    ...typography.caption,
    color: colors.muted,
    marginTop: spacing.xs,
  },
  relevance: {
    ...typography.body,
    color: colors.inkSoft,
  },
  excerpt: {
    borderLeftWidth: 3,
    borderLeftColor: colors.borderStrong,
    paddingLeft: spacing.md,
    paddingVertical: spacing.xs,
    marginTop: spacing.xs,
    gap: spacing.xs,
  },
  excerptLabel: {
    ...typography.uppercase,
    color: colors.muted,
  },
  excerptText: {
    ...typography.small,
    fontStyle: "italic",
    color: colors.inkSoft,
  },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    alignSelf: "flex-start",
    marginTop: spacing.xs,
    paddingVertical: spacing.xs,
  },
  linkPressed: {
    opacity: 0.6,
  },
  linkText: {
    ...typography.smallMedium,
    fontWeight: "600",
    color: colors.focus,
  },
  linkUnavailable: {
    ...typography.small,
    color: colors.muted,
    marginTop: spacing.xs,
  },
});
