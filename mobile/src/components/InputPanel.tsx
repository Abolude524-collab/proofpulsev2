import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import ImagePicker from "./ImagePicker";
import { DocumentIcon, ImageIcon } from "./Icons";
import { MAX_TEXT_LENGTH } from "../shared/constants";
import { colors } from "../theme/colors";
import { spacing } from "../theme/spacing";
import { typography } from "../theme/typography";

export type InputMode = "text" | "image";

interface InputPanelProps {
  onSubmitText: (text: string) => void;
  onSubmitImage: (imageUri: string) => void;
  isLoading: boolean;
  disabled: boolean;
}

const TABS: { id: InputMode; label: string }[] = [
  { id: "text", label: "Text" },
  { id: "image", label: "Image" },
];

const TRACK_INSET = 4;

const MONO_FONT = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

/** "2000" -> "2,000" without depending on Intl on device. */
function formatCount(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export default function InputPanel({
  onSubmitText,
  onSubmitImage,
  isLoading,
  disabled,
}: InputPanelProps) {
  const [mode, setMode] = useState<InputMode>("text");
  const [text, setText] = useState("");
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [trackWidth, setTrackWidth] = useState(0);
  const [focused, setFocused] = useState(false);

  const shift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setFocused(false);
    Animated.timing(shift, {
      toValue: mode === "text" ? 0 : 1,
      duration: 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [mode, shift]);

  const tabWidth = trackWidth > 0 ? trackWidth / 2 : 0;
  const pillShift = shift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, tabWidth],
  });

  const trimmed = text.trim();
  const hasInput = mode === "text" ? trimmed.length > 0 : imageUri !== null;
  const locked = isLoading || disabled;
  const canSubmit = hasInput && !locked;
  /** Keep the primary colour on the button while the spinner is showing. */
  const primaryLook = canSubmit || isLoading;
  const nearLimit = text.length >= MAX_TEXT_LENGTH * 0.9;

  function handleSubmit() {
    if (!canSubmit) return;
    Keyboard.dismiss();
    if (mode === "text") {
      onSubmitText(trimmed);
      return;
    }
    if (imageUri) onSubmitImage(imageUri);
  }

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.heading} accessibilityRole="header">
          Check a claim
        </Text>
        <Text style={styles.headerMeta}>Text or one screenshot</Text>
      </View>

      <View style={styles.track} accessibilityRole="tablist">
        <View
          style={styles.trackInner}
          onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
        >
          {tabWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pill,
                { width: tabWidth, transform: [{ translateX: pillShift }] },
              ]}
            />
          ) : null}

          {TABS.map((tab) => {
            const active = mode === tab.id;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: active, disabled: locked }}
                accessibilityLabel={
                  tab.id === "text" ? "Check a typed claim" : "Check a screenshot"
                }
                disabled={locked}
                onPress={() => setMode(tab.id)}
                style={styles.tab}
              >
                {tab.id === "text" ? (
                  <DocumentIcon
                    size={14}
                    color={active ? colors.surface : colors.muted}
                  />
                ) : (
                  <ImageIcon
                    size={14}
                    color={active ? colors.surface : colors.muted}
                  />
                )}
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {mode === "text" ? (
        <View style={styles.panel}>
          <Text style={styles.fieldLabel}>The claim</Text>
          <Text style={styles.fieldHint}>
            Paste the exact wording. Dates, numbers, and names help the search.
          </Text>

          <TextInput
            value={text}
            onChangeText={setText}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            editable={!disabled}
            multiline
            maxLength={MAX_TEXT_LENGTH}
            textAlignVertical="top"
            placeholder="Enter a claim to fact-check..."
            placeholderTextColor={colors.muted}
            accessibilityLabel="Claim to fact-check"
            style={[styles.input, focused && styles.inputFocused]}
          />

          <View style={styles.counterRow}>
            <Text style={[styles.counterHint, nearLimit && styles.counterHintWarning]}>
              {nearLimit
                ? "Near the character limit"
                : `Up to ${formatCount(MAX_TEXT_LENGTH)} characters`}
            </Text>
            <Text
              style={[styles.counter, nearLimit && styles.counterWarning]}
              accessibilityLabel={`${text.length} of ${MAX_TEXT_LENGTH} characters used`}
            >
              {formatCount(text.length)} / {formatCount(MAX_TEXT_LENGTH)}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.panel}>
          <Text style={styles.fieldLabel}>Screenshot</Text>
          <Text style={styles.fieldHint}>
            Share an image that contains the claim. Avoid private conversations or
            personal information.
          </Text>

          <View
            style={[styles.imageSlot, disabled && styles.imageSlotLocked]}
            pointerEvents={disabled ? "none" : "auto"}
          >
            <ImagePicker
              imageUri={imageUri}
              onImageSelected={setImageUri}
              onImageRemoved={() => setImageUri(null)}
            />
          </View>
        </View>
      )}

      <View style={styles.submitArea}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isLoading ? "Analyzing the claim" : "Analyze the claim"}
          accessibilityState={{ disabled: !canSubmit, busy: isLoading }}
          disabled={!canSubmit}
          onPress={handleSubmit}
          style={({ pressed }) => [
            styles.submit,
            !primaryLook && styles.submitIdle,
            pressed && canSubmit && styles.submitPressed,
          ]}
        >
          {isLoading ? (
            <>
              <ActivityIndicator size="small" color={colors.surface} />
              <Text style={styles.submitLabel}>Analyzing…</Text>
            </>
          ) : (
            <Text style={[styles.submitLabel, !canSubmit && styles.submitLabelIdle]}>
              Analyze
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: spacing.cardRadius,
    borderWidth: 1,
    padding: spacing.cardPadding,
    ...spacing.shadow,
  },
  headerRow: {
    alignItems: "baseline",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  heading: {
    ...typography.sectionHeading,
    color: colors.ink,
    letterSpacing: -0.2,
  },
  headerMeta: {
    ...typography.small,
    color: colors.muted,
  },
  track: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: spacing.lg,
    padding: TRACK_INSET,
  },
  trackInner: {
    borderRadius: 10,
    flexDirection: "row",
  },
  pill: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    bottom: 0,
    left: 0,
    position: "absolute",
    top: 0,
  },
  tab: {
    alignItems: "center",
    borderRadius: 10,
    flex: 1,
    flexDirection: "row",
    gap: 6,
    height: 38,
    justifyContent: "center",
    zIndex: 1,
  },
  tabLabel: {
    ...typography.smallMedium,
    color: colors.muted,
  },
  tabLabelActive: {
    color: colors.surface,
    fontWeight: "600",
  },
  panel: {
    marginTop: spacing.lg,
  },
  fieldLabel: {
    ...typography.bodyMedium,
    color: colors.ink,
    fontWeight: "600",
  },
  fieldHint: {
    ...typography.small,
    color: colors.muted,
    marginTop: 2,
  },
  input: {
    ...typography.body,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: spacing.innerRadius,
    borderWidth: 1,
    color: colors.ink,
    marginTop: spacing.sm,
    minHeight: 144,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    textAlignVertical: "top",
  },
  inputFocused: {
    borderColor: colors.accent,
  },
  counterRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
    marginTop: spacing.sm,
  },
  counterHint: {
    ...typography.small,
    color: colors.muted,
    flexShrink: 1,
  },
  counterHintWarning: {
    color: colors.demo.text,
    fontWeight: "500",
  },
  counter: {
    color: colors.muted,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontVariant: ["tabular-nums"],
    letterSpacing: 0.2,
    lineHeight: 16,
  },
  counterWarning: {
    color: colors.demo.text,
  },
  imageSlot: {
    marginTop: spacing.md,
  },
  imageSlotLocked: {
    opacity: 0.6,
  },
  submitArea: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    marginTop: spacing.xl,
    paddingTop: spacing.lg,
  },
  submit: {
    alignItems: "center",
    backgroundColor: colors.accent,
    borderRadius: 14,
    flexDirection: "row",
    gap: spacing.sm,
    height: 52,
    justifyContent: "center",
  },
  submitIdle: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderWidth: 1,
  },
  submitPressed: {
    backgroundColor: colors.accentStrong,
  },
  submitLabel: {
    color: colors.surface,
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: 0.2,
    lineHeight: 20,
  },
  submitLabelIdle: {
    color: colors.muted,
  },
});
