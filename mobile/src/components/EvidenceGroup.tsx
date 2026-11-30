import { StyleSheet, Text, View } from "react-native";

import type { EvidenceItem } from "../shared/types";
import { colors } from "../theme/colors";
import { spacing } from "../theme/spacing";
import { typography } from "../theme/typography";
import { EvidenceCard } from "./EvidenceCard";

interface EvidenceGroupProps {
  title: string;
  items: EvidenceItem[];
  emptyMessage: string;
}

export function EvidenceGroup({ title, items, emptyMessage }: EvidenceGroupProps) {
  return (
    <View style={styles.group}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <View style={styles.countBadge}>
          <Text style={styles.count}>{items.length}</Text>
        </View>
      </View>

      {items.length > 0 ? (
        <View style={styles.list}>
          {items.map((item) => (
            <EvidenceCard key={item.id} item={item} />
          ))}
        </View>
      ) : (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>{emptyMessage}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: spacing.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  title: {
    ...typography.sectionHeading,
    color: colors.ink,
    flexShrink: 1,
  },
  countBadge: {
    minWidth: 24,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  count: {
    ...typography.caption,
    color: colors.muted,
  },
  list: {
    gap: spacing.md,
  },
  empty: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: spacing.innerRadius,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  emptyText: {
    ...typography.small,
    color: colors.muted,
    textAlign: "center",
  },
});
