import type { Assessment } from "../shared/types";

/** Color tokens mirrored from the web design system (`app/globals.css`). */
export const colors = {
  canvas: "#f6f7f9",
  surface: "#ffffff",
  surfaceMuted: "#f1f3f7",
  ink: "#172033",
  inkSoft: "#344056",
  muted: "#596579",
  border: "#dce2ea",
  borderStrong: "#c3ccd9",
  accent: "#465fea",
  accentStrong: "#3448c9",
  accentSoft: "#eef1ff",
  focus: "#2449d8",
  // Assessment colors
  supported: { border: "#6ee7b7", bg: "#ecfdf5", text: "#022c22" },
  contradicted: { border: "#fda4af", bg: "#fff1f2", text: "#4c0519" },
  mixed: { border: "#fcd34d", bg: "#fffbeb", text: "#451a03" },
  insufficient: { border: "#cbd5e1", bg: "#f1f5f9", text: "#0f172a" },
  // Error
  error: { border: "#fda4af", bg: "#fff1f2", text: "#9f1239" },
  // Demo
  demo: { border: "#fcd34d", bg: "#fffbeb", text: "#92400e" },
};

export type ColorToken = typeof colors;

export type AssessmentPalette = { border: string; bg: string; text: string };

/** Verdict to palette, so cards never guess at a color name. */
export const assessmentPalette: Record<Assessment, AssessmentPalette> = {
  Supported: colors.supported,
  Contradicted: colors.contradicted,
  "Mixed evidence": colors.mixed,
  "Insufficient evidence": colors.insufficient,
};
