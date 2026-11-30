import type { EvidenceItem, SourceVerificationStatus } from "@/lib/types";
import {
  SOURCE_TYPE_DISPLAY,
  citationHeading,
  formatDate,
  formatTimestamp,
  publisherLabel,
} from "@/lib/format";
import { hostnameOf } from "@/lib/validation";
import {
  IconArrowRight,
  IconCheck,
  IconDocument,
  IconExternal,
  IconInfo,
  IconQuestion,
  IconX,
} from "@/components/icons";

const RELATIONSHIP_META = {
  supports: {
    label: "Supports claim",
    Icon: IconCheck,
    tone: "border-emerald-300 bg-emerald-50 text-emerald-950",
  },
  contradicts: {
    label: "Challenges claim",
    Icon: IconX,
    tone: "border-rose-300 bg-rose-50 text-rose-950",
  },
  context: {
    label: "Adds context",
    Icon: IconQuestion,
    tone: "border-slate-300 bg-slate-100 text-slate-900",
  },
} as const;

/**
 * Verification is shown as words plus an icon, never as colour alone, and every
 * label states what ProofPulse actually did rather than implying a judgement.
 */
const VERIFICATION_META: Record<
  SourceVerificationStatus,
  { label: string; Icon: typeof IconCheck; tone: string }
> = {
  content_verified: {
    label: "Page opened and read",
    Icon: IconCheck,
    tone: "text-emerald-800",
  },
  link_checked: {
    label: "Link opens, page text not read",
    Icon: IconInfo,
    tone: "text-sky-800",
  },
  inaccessible: {
    label: "Could not be opened",
    Icon: IconX,
    tone: "text-rose-800",
  },
  unverified: {
    label: "Search result only",
    Icon: IconInfo,
    tone: "text-slate-600",
  },
  not_checked: {
    label: "Sample data, no real source",
    Icon: IconDocument,
    tone: "text-slate-600",
  },
};

const QUOTE_CAPTION: Record<NonNullable<EvidenceItem["quoteKind"]>, string> = {
  page: "Quoted from the source page",
  search_snippet: "Search result text, not verified against the page",
  unverified: "Text supplied with the search result",
};

export function EvidenceCard({ item }: { item: EvidenceItem }) {
  const meta = RELATIONSHIP_META[item.relationship];
  const date = formatDate(item.date);
  const publisher = publisherLabel(item);
  const heading = citationHeading(item);
  const verification = item.verificationStatus
    ? VERIFICATION_META[item.verificationStatus]
    : null;
  const linkUrl = item.resolvedUrl ?? item.url;
  const linkHost = hostnameOf(linkUrl);
  const redirectHost = item.resolvedUrl ? hostnameOf(item.url) : null;
  const accessed = item.checkedAt ? formatTimestamp(item.checkedAt) : null;

  return (
    <article className="flex h-full flex-col rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] ${meta.tone}`}
        >
          <meta.Icon className="h-3 w-3" />
          {meta.label}
        </span>
        {date ? (
          <time dateTime={item.date ?? undefined} className="text-xs text-muted">
            {date}
          </time>
        ) : null}
      </div>

      <h4 className="mt-3 text-[15px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
        {heading}
      </h4>

      {publisher && publisher !== heading ? (
        <p className="mt-1 text-xs text-muted [overflow-wrap:anywhere]">{publisher}</p>
      ) : null}

      {verification ? (
        <p
          className={`mt-2 flex items-center gap-1.5 text-[11px] font-medium ${verification.tone}`}
        >
          <verification.Icon className="h-3.5 w-3.5 shrink-0" />
          <span>{verification.label}</span>
          {accessed ? <span className="text-muted">· accessed {accessed}</span> : null}
        </p>
      ) : null}

      {item.subclaim ? (
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          <span className="font-semibold uppercase tracking-[0.08em]">About</span>{" "}
          {item.subclaim}
        </p>
      ) : null}

      <p className="mt-3 text-sm leading-relaxed text-ink-soft">{item.relevance}</p>

      {item.sourceExcerpt ? (
        <figure className="mt-3 rounded-lg border border-border bg-surface-muted px-3 py-2.5">
          <figcaption className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            {QUOTE_CAPTION[item.quoteKind ?? "unverified"]}
          </figcaption>
          <blockquote className="mt-1 text-[13px] leading-relaxed text-ink-soft [overflow-wrap:anywhere]">
            {item.sourceExcerpt}
          </blockquote>
        </figure>
      ) : null}

      <a
        href={linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open source: ${heading} (opens in a new tab)`}
        className="mt-4 inline-flex items-center gap-1.5 self-start rounded-md text-sm font-semibold text-accent-strong underline-offset-4 hover:underline"
      >
        Open source
        <IconExternal className="h-4 w-4" />
      </a>

      <p className="mt-1.5 text-[11px] text-muted [overflow-wrap:anywhere]">
        {linkHost}
        {redirectHost && redirectHost !== linkHost
          ? ` · the search result linked through ${redirectHost}`
          : ""}
        {item.sourceType && item.sourceType !== "unclassified"
          ? ` · ${SOURCE_TYPE_DISPLAY[item.sourceType].toLowerCase()}`
          : ""}
      </p>
    </article>
  );
}

export function EvidenceGroup({
  title,
  description,
  items,
  emptyMessage,
}: {
  title: string;
  description: string;
  items: EvidenceItem[];
  emptyMessage: string;
}) {
  return (
    <section aria-labelledby={`group-${title.replace(/\s+/g, "-").toLowerCase()}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h3
          id={`group-${title.replace(/\s+/g, "-").toLowerCase()}`}
          className="text-sm font-semibold text-ink"
        >
          {title}
        </h3>
        <span className="shrink-0 text-xs font-medium text-muted">
          {items.length} {items.length === 1 ? "source" : "sources"}
        </span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted">{description}</p>

      {items.length > 0 ? (
        <div className="mt-3 space-y-3">
          {items.map((item) => (
            <EvidenceCard key={item.id} item={item} />
          ))}
        </div>
      ) : (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-dashed border-border bg-surface-muted/60 px-3.5 py-3 text-[13px] leading-relaxed text-muted">
          <IconArrowRight className="mt-0.5 h-4 w-4 shrink-0" />
          {emptyMessage}
        </p>
      )}
    </section>
  );
}
