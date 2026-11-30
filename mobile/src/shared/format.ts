import { hostnameOf, isOpaqueSourceHost } from "./validation";
import type {
  EvidenceItem,
  SourceType,
  SourceVerification,
  SourceVerificationStatus,
} from "./types";

export function formatDate(value: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

export function formatTimestamp(value: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);
}

/**
 * Publisher to show for a source. Provider redirect hosts are never used as a
 * label, because they do not name the site the reader will land on.
 */
export function publisherLabel(item: {
  publisher: string | null;
  url: string;
}): string | null {
  const declared = item.publisher?.trim();
  if (declared && !isOpaqueSourceHost(declared)) return declared;

  const host = hostnameOf(item.url);
  return host && !isOpaqueSourceHost(host) ? host : null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Heading for a citation. Mirrors the server/web display: title, then publisher,
 * then the address itself. A blank "Title unavailable" label is never used.
 */
export function citationHeading(item: EvidenceItem): string {
  const title = item.title?.trim();
  if (title) return title;
  const publisher = publisherLabel(item);
  if (publisher) return publisher;
  const host = hostnameOf(item.resolvedUrl ?? item.url);
  return host ?? "Source page";
}

/**
 * Plain-language state of the page check, matching the web labels so both
 * clients tell the reader the same thing about the same source.
 */
export const VERIFICATION_DISPLAY: Record<SourceVerificationStatus, string> = {
  unverified: "Not opened - search result only",
  not_checked: "Sample data - no real source",
  link_checked: "Link opens - page text not read",
  content_verified: "Page opened and read",
  inaccessible: "Could not be opened",
};

export function verificationDisplay(verification: SourceVerification): string {
  const base = VERIFICATION_DISPLAY[verification.status];
  if (verification.status !== "inaccessible") return base;
  if (verification.reason === "robots_disallowed") {
    return "Publisher blocks automated reading (robots rules)";
  }
  if (verification.reason === "timeout") return "Page did not respond in time";
  if (verification.reason === "response_status") return "Page returned an error";
  if (verification.reason === "host_not_allowed") return "Address not allowed for checking";
  return base;
}

export const SOURCE_TYPE_DISPLAY: Record<SourceType, string> = {
  official: "Official or institutional site",
  primary_research: "Research or preprint",
  news: "News outlet",
  social_or_opinion: "Social or opinion post",
  unclassified: "Site type not identified",
};
