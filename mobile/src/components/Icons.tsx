import Svg, { Circle, Path, Rect } from "react-native-svg";

import { colors } from "../theme/colors";

/**
 * Icons ported one-to-one from the web app (`components/icons.tsx`), redrawn as
 * react-native-svg primitives. Geometry, viewBox and stroke weights are kept so
 * the two platforms read the same.
 *
 * Every icon is decorative: the surrounding control owns the accessibility
 * label, so nothing here is announced on its own.
 */
export interface IconProps {
  size?: number;
  color?: string;
}

const DEFAULT_SIZE = 24;

export function LogoMark({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Rect width={32} height={32} rx={9} fill={color} />
      <Path
        d="M6 17.5h5.2l2.3-6.4 4.1 11.2 2.5-7.1 1.6 2.3H26"
        stroke={colors.surface}
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

export function CheckIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Path
        d="m4.5 10.5 3.4 3.4 7.6-8"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

export function XIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Path
        d="m5.5 5.5 9 9m0-9-9 9"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

export function ScaleIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Path
        d="M10 4v12M6 16h8M4 7h12M4 7l-1.7 4.2a3.1 3.1 0 0 0 5.4 0L6 7m8 0-1.7 4.2a3.1 3.1 0 0 0 5.4 0L16 7"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

export function QuestionIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Circle cx={10} cy={10} r={7.2} stroke={color} strokeWidth={1.5} fill="none" />
      <Path
        d="M7.9 7.6a2.2 2.2 0 1 1 3.2 2c-.7.4-1.1.8-1.1 1.7"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        fill="none"
      />
      <Circle cx={10} cy={14.2} r={0.9} fill={color} />
    </Svg>
  );
}

export function ExternalIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Path
        d="M8 4h8v8M16 4l-7 7M13 12v3.2a.8.8 0 0 1-.8.8H4.8a.8.8 0 0 1-.8-.8V7.8a.8.8 0 0 1 .8-.8H8"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

export function UploadIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M4 15.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2.5M8.5 8.5 12 5l3.5 3.5M12 5v10"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

export function CloseIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16">
      <Path
        d="m4 4 8 8m0-8-8 8"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

export function CopyIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Rect
        x={7}
        y={7}
        width={9}
        height={9}
        rx={1.6}
        stroke={color}
        strokeWidth={1.5}
        fill="none"
      />
      <Path
        d="M13 7V5.6A1.6 1.6 0 0 0 11.4 4H5.6A1.6 1.6 0 0 0 4 5.6v5.8A1.6 1.6 0 0 0 5.6 13H7"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

export function SearchIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Circle cx={9} cy={9} r={5.3} stroke={color} strokeWidth={1.6} fill="none" />
      <Path
        d="m13 13 3.5 3.5"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

/** Points down at rest; rotate it with a `transform` for an expanded state. */
export function ChevronIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16">
      <Path
        d="m4.5 6.5 3.5 3.5 3.5-3.5"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

export function ImageIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Rect
        x={3}
        y={4}
        width={14}
        height={12}
        rx={1.8}
        stroke={color}
        strokeWidth={1.5}
        fill="none"
      />
      <Circle cx={7.3} cy={8} r={1.2} fill={color} />
      <Path
        d="m4.4 14 3.6-3.4 2.6 2.3 2-2 3 3.1"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

export function DocumentIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Path
        d="M5.5 3.5h5.7L15 7.2v9.3H5.5V3.5Z"
        stroke={color}
        strokeWidth={1.5}
        strokeLinejoin="round"
        fill="none"
      />
      <Path
        d="M11 3.7V7.5h3.8M7.8 10.5h4.7M7.8 13.2h3.4"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

export function InfoIcon({ size = DEFAULT_SIZE, color = colors.ink }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Circle cx={10} cy={10} r={7.2} stroke={color} strokeWidth={1.5} fill="none" />
      <Path
        d="M10 9v4.2M10 6.6v.1"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}
