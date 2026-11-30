import type { Assessment } from "@/lib/types";
import {
  assessmentDescription,
  assessmentLabel,
} from "@/lib/assessment-display";
import { IconCheck, IconQuestion, IconScale, IconX } from "@/components/icons";

type Meta = {
  Icon: (props: { className?: string }) => React.JSX.Element;
  chip: string;
  iconWrap: string;
  panel: string;
};

const META: Record<Assessment, Meta> = {
  Supported: {
    Icon: IconCheck,
    chip: "border-emerald-300 bg-emerald-50 text-emerald-950",
    iconWrap: "bg-emerald-700 text-white",
    panel: "border-emerald-200 bg-emerald-50/60",
  },
  Contradicted: {
    Icon: IconX,
    chip: "border-rose-300 bg-rose-50 text-rose-950",
    iconWrap: "bg-rose-700 text-white",
    panel: "border-rose-200 bg-rose-50/60",
  },
  "Mixed evidence": {
    Icon: IconScale,
    chip: "border-amber-300 bg-amber-50 text-amber-950",
    iconWrap: "bg-amber-700 text-white",
    panel: "border-amber-200 bg-amber-50/60",
  },
  "Insufficient evidence": {
    Icon: IconQuestion,
    chip: "border-slate-300 bg-slate-100 text-slate-900",
    iconWrap: "bg-slate-700 text-white",
    panel: "border-slate-300 bg-slate-100/70",
  },
};

export function assessmentPanelClass(assessment: Assessment): string {
  return META[assessment].panel;
}

export function AssessmentBadge({ assessment }: { assessment: Assessment }) {
  const meta = META[assessment];
  const label = assessmentLabel(assessment);

  return (
    <span
      className={`inline-flex max-w-full items-center gap-2.5 rounded-2xl border px-3 py-1.5 text-left text-sm font-semibold leading-snug ${meta.chip}`}
    >
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${meta.iconWrap}`}
      >
        <meta.Icon className="h-3.5 w-3.5" />
      </span>
      {label}
    </span>
  );
}

export function AssessmentDefinition({ assessment }: { assessment: Assessment }) {
  return (
    <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft">
      {assessmentDescription(assessment)}
    </p>
  );
}
