import { useCallback } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useImagePicker } from "../hooks/useImagePicker";
import { MAX_IMAGE_MB } from "../shared/constants";
import { colors } from "../theme/colors";
import { spacing } from "../theme/spacing";
import { typography } from "../theme/typography";
import { UploadIcon } from "./Icons";

interface ImagePickerProps {
  imageUri: string | null;
  onImageSelected: (uri: string) => void;
  onImageRemoved: () => void;
}

const LIMITS = `JPEG, PNG, or WebP · up to ${MAX_IMAGE_MB} MB`;

export default function ImagePicker({
  imageUri,
  onImageSelected,
  onImageRemoved,
}: ImagePickerProps) {
  const { pickFromCamera, pickFromGallery, removeImage, error, isPicking } =
    useImagePicker();

  // The parent owns the selection (it is what gets submitted), so the preview is
  // rendered straight from the prop and every accepted pick is lifted upward.
  const uri = imageUri;

  const handleCamera = useCallback(async () => {
    const next = await pickFromCamera();
    if (next) onImageSelected(next);
  }, [onImageSelected, pickFromCamera]);

  const handleGallery = useCallback(async () => {
    const next = await pickFromGallery();
    if (next) onImageSelected(next);
  }, [onImageSelected, pickFromGallery]);

  const handleRemove = useCallback(() => {
    removeImage();
    onImageRemoved();
  }, [onImageRemoved, removeImage]);

  if (uri) {
    return (
      <View style={styles.previewCard}>
        <Image
          source={{ uri }}
          style={styles.preview}
          resizeMode="contain"
          accessibilityLabel="Preview of the screenshot you selected"
          accessibilityIgnoresInvertColors
        />

        <View style={styles.previewFooter}>
          <View style={styles.previewCopy}>
            <Text style={styles.previewTitle}>Screenshot attached</Text>
            <Text style={styles.previewHint}>The claim is read from this image.</Text>
          </View>

          <View style={styles.previewActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove the screenshot"
              accessibilityState={{ disabled: isPicking }}
              disabled={isPicking}
              onPress={handleRemove}
              style={({ pressed }) => [
                styles.smallButton,
                styles.removeButton,
                pressed && styles.buttonPressed,
              ]}
            >
              <Text style={styles.removeLabel}>Remove</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Replace the screenshot"
              accessibilityState={{ disabled: isPicking, busy: isPicking }}
              disabled={isPicking}
              onPress={handleGallery}
              style={({ pressed }) => [
                styles.smallButton,
                pressed && styles.buttonPressed,
              ]}
            >
              {isPicking ? (
                <ActivityIndicator size="small" color={colors.ink} />
              ) : (
                <Text style={styles.replaceLabel}>Replace</Text>
              )}
            </Pressable>
          </View>
        </View>

        {error ? (
          <View style={styles.errorRow} accessibilityRole="alert">
            <Text style={styles.errorText}>{error.message}</Text>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.emptyCard}>
      <View
        style={styles.glyph}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {isPicking ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <UploadIcon size={20} color={colors.accent} />
        )}
      </View>

      <Text style={styles.emptyTitle}>
        {isPicking ? "Opening picker…" : "Add a screenshot"}
      </Text>
      <Text style={styles.emptyHint}>
        Photograph the message or choose an image you already saved.
      </Text>

      <View style={styles.emptyActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Take a photo with the camera"
          accessibilityState={{ disabled: isPicking, busy: isPicking }}
          disabled={isPicking}
          onPress={handleCamera}
          style={({ pressed }) => [
            styles.actionButton,
            styles.secondaryButton,
            pressed && styles.buttonPressed,
          ]}
        >
          <Text style={styles.secondaryLabel}>Take Photo</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose a screenshot from the photo library"
          accessibilityState={{ disabled: isPicking, busy: isPicking }}
          disabled={isPicking}
          onPress={handleGallery}
          style={({ pressed }) => [
            styles.actionButton,
            styles.primaryButton,
            pressed && styles.primaryButtonPressed,
          ]}
        >
          <Text style={styles.primaryLabel}>Choose from Library</Text>
        </Pressable>
      </View>

      <Text style={styles.limits}>{LIMITS}</Text>

      {error ? (
        <View style={styles.errorRow} accessibilityRole="alert">
          <Text style={styles.errorText}>{error.message}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  emptyCard: {
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderRadius: spacing.innerRadius,
    borderStyle: "dashed",
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxl,
  },
  glyph: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
    ...spacing.shadow,
  },
  emptyTitle: {
    ...typography.bodyMedium,
    color: colors.ink,
    fontWeight: "600",
    marginTop: spacing.md,
  },
  emptyHint: {
    ...typography.small,
    color: colors.muted,
    marginTop: spacing.xs,
    maxWidth: 260,
    textAlign: "center",
  },
  emptyActions: {
    alignSelf: "stretch",
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  actionButton: {
    alignItems: "center",
    borderRadius: 12,
    justifyContent: "center",
    minHeight: 46,
    paddingHorizontal: spacing.lg,
  },
  primaryButton: {
    backgroundColor: colors.accent,
  },
  primaryButtonPressed: {
    backgroundColor: colors.accentStrong,
  },
  primaryLabel: {
    ...typography.bodyMedium,
    color: colors.surface,
    fontWeight: "600",
  },
  secondaryButton: {
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
  },
  secondaryLabel: {
    ...typography.bodyMedium,
    color: colors.ink,
    fontWeight: "500",
  },
  buttonPressed: {
    opacity: 0.82,
  },
  limits: {
    ...typography.caption,
    color: colors.muted,
    letterSpacing: 0,
    marginTop: spacing.md,
    textTransform: "none",
  },
  previewCard: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderRadius: spacing.innerRadius,
    borderWidth: 1,
    padding: spacing.md,
  },
  preview: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    height: 208,
    width: "100%",
  },
  previewFooter: {
    alignItems: "flex-start",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
    justifyContent: "space-between",
    marginTop: spacing.md,
  },
  previewCopy: {
    flexGrow: 1,
    flexShrink: 1,
  },
  previewTitle: {
    ...typography.smallMedium,
    color: colors.ink,
    fontWeight: "600",
  },
  previewHint: {
    ...typography.small,
    color: colors.muted,
    marginTop: 2,
  },
  previewActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  smallButton: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 38,
    minWidth: 78,
    paddingHorizontal: spacing.md,
  },
  removeButton: {
    borderColor: colors.borderStrong,
  },
  removeLabel: {
    ...typography.smallMedium,
    color: colors.error.text,
    fontWeight: "600",
  },
  replaceLabel: {
    ...typography.smallMedium,
    color: colors.ink,
    fontWeight: "600",
  },
  errorRow: {
    backgroundColor: colors.error.bg,
    borderColor: colors.error.border,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  errorText: {
    ...typography.small,
    color: colors.error.text,
  },
});
