import { MAX_CLAIM_LENGTH, MAX_URL_LENGTH, OPAQUE_SOURCE_HOSTS } from "@/lib/constants";
import type { AcceptedImageMime } from "@/lib/constants";
import type { SourceType } from "@/lib/types";

/** Only absolute http(s) URLs without embedded credentials are accepted. */
export function isValidHttpUrl(value: string): boolean {
  if (value.length === 0 || value.length > MAX_URL_LENGTH) return false;
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.username === "" &&
      url.password === ""
    );
  } catch {
    return false;
  }
}

export function hostnameOf(value: string): string | null {
  try {
    return new URL(value).hostname.replace(/^www\./i, "") || null;
  } catch {
    return null;
  }
}

/**
 * True for provider redirect hosts. These appear in source URLs but never name
 * the publisher of the page a reader will land on.
 */
export function isOpaqueSourceHost(value: string | null | undefined): boolean {
  if (!value) return false;
  const host = value.trim().toLowerCase().replace(/^www\./, "");
  if (!host) return false;
  return OPAQUE_SOURCE_HOSTS.some(
    (opaque) => host === opaque || host.endsWith(`.${opaque}`),
  );
}

/**
 * True when a provider string is a bare hostname rather than a page title.
 * Grounding chunks frequently return only the site domain in the title field.
 */
export function looksLikeHostname(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 253 || /\s/.test(trimmed)) return false;
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(trimmed);
}

/** Cleans model output into a single, plain-text claim. */
export function normalizeExtractedClaim(raw: string): string {
  let claim = raw.trim();

  claim = claim.replace(/^```[a-z]*\s*/i, "").replace(/```$/i, "").trim();
  claim = claim.replace(
    /^(claim under review|extracted claim|claim|statement)\s*[:\-]\s*/i,
    "",
  );
  claim = claim.replace(/^["'“”‘’]+/, "").replace(/["'“”‘’]+$/, "");
  claim = claim.replace(/\s+/g, " ").trim();

  return claim.slice(0, MAX_CLAIM_LENGTH);
}

export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  const slice = value.slice(0, max);
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? slice.slice(0, lastSpace) : slice).trimEnd()}…`;
}

/**
 * Detects the real image type from magic bytes. Browsers can report a MIME type
 * that disagrees with the file contents, so we never rely on the declared type
 * or the filename.
 */
export function sniffImageMime(bytes: Uint8Array): AcceptedImageMime | null {
  if (bytes.length < 12) return null;

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.every((byte, index) => bytes[index] === byte)) {
    return "image/png";
  }

  const riff = [0x52, 0x49, 0x46, 0x46];
  const webp = [0x57, 0x45, 0x42, 0x50];
  if (
    riff.every((byte, index) => bytes[index] === byte) &&
    webp.every((byte, index) => bytes[index + 8] === byte)
  ) {
    return "image/webp";
  }

  return null;
}

/**
 * Normalizes a provider date into YYYY-MM-DD when it parses cleanly.
 * Anything ambiguous is dropped rather than displayed incorrectly.
 */
export function normalizeSourceDate(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const year = parsed.getUTCFullYear();
  if (year < 1900 || year > 2100) return null;
  return parsed.toISOString().slice(0, 10);
}

export function dedupeStrings(values: string[], max: number): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= max) break;
  }
  return result;
}

/* --- Host safety for the optional page check ---------------------------- */

/** Second-level forms that keep three labels as the registrable part. */
const PUBLIC_SUFFIXES = new Set([
  "co.uk",
  "org.uk",
  "ac.uk",
  "gov.uk",
  "com.ng",
  "co.za",
  "com.au",
  "net.au",
  "org.au",
  "co.in",
  "com.br",
  "co.jp",
  "or.jp",
  "ne.jp",
  "ac.jp",
  "go.jp",
  "com.cn",
  "com.mx",
  "com.tr",
  "co.kr",
  "co.nz",
  "org.nz",
  "com.eg",
  "com.gh",
  "co.il",
  "com.sa",
]);

const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa", ".localdomain"];

function isPrivateIpv4(host: string): boolean {
  const parts = host.split(".");
  if (parts.length !== 4) return false;
  const octets = parts.map((part) => Number(part));
  if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;

  const [a, b] = octets;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  return false;
}

function isPrivateIpv6(host: string): boolean {
  const value = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (!value.includes(":")) return false;
  if (value === "::" || value === "::1") return true;
  if (value.startsWith("fe80") || value.startsWith("fc") || value.startsWith("fd")) return true;
  // IPv4-mapped forms (::ffff:127.0.0.1) must be judged by their IPv4 part.
  const mapped = value.match(/:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (mapped) return isPrivateIpv4(mapped[1]);
  return false;
}

/**
 * True when an address must never be opened from the server. This guards the
 * optional page check against requests into internal infrastructure. Note it
 * judges the address as written; DNS rebinding is out of scope and documented.
 */
export function isBlockedHostname(value: string): boolean {
  const host = value.trim().toLowerCase().replace(/\.$/, "");
  if (!host) return true;
  if (BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))) return true;
  if (host === "localhost" || host === "metadata" || host === "metadata.google.internal") {
    return true;
  }
  // Numeric or hex hosts are address shortcuts, not site names.
  if (/^\d+$/.test(host) || host.startsWith("0x")) return true;
  if (host.includes(":")) return isPrivateIpv6(host);
  if (/^[\d.]+$/.test(host)) return isPrivateIpv4(host);
  return false;
}

/**
 * Best-effort registrable domain, used only to judge whether two sources are
 * genuinely different publishers. Never used to decide a verdict.
 */
export function registrableDomain(value: string): string {
  const host = value.trim().toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  if (!host) return "";
  const labels = host.split(".").filter(Boolean);
  if (labels.length <= 2) return host;
  const tail = `${labels[labels.length - 2]}.${labels[labels.length - 1]}`;
  if (PUBLIC_SUFFIXES.has(tail) && labels.length >= 3) {
    return `${labels[labels.length - 3]}.${tail}`;
  }
  return tail;
}

const OFFICIAL_HINTS = [".gov", ".mil", ".edu", ".int", "gov.", "un.org", "europa.eu", "who.int", "worldbank.org", "imf.org", "oecd.org"];
const PRIMARY_HINTS = ["arxiv.org", "biorxiv.org", "medrxiv.org", "pubmed", "ncbi.nlm.nih.gov", "doi.org", "nasa.gov", "esrf.fr"];
const OPINION_HINTS = ["medium.com", "substack.com", "blogspot.com", "quora.com", "reddit.com", "facebook.com", "x.com", "twitter.com", "pinterest.com", "threads.net", "tiktok.com", "instagram.com", "youtube.com"];
const NEWS_HINTS = ["news", "times", "post", "herald", "tribune", "daily", "press", "journal", "gazette", "wire", "reuters", "apnews", "bbc", "cnn", "guardian", "telegram"];

/**
 * Coarse publisher kind from the web address and provider-reported publisher.
 * Deliberately conservative: an unfamiliar source is `unclassified`, never a
 * low-quality one.
 */
export function inferSourceType(host: string | null, publisher: string | null): SourceType {
  const haystack = `${host ?? ""} ${publisher ?? ""}`.toLowerCase().trim();
  const bareHost = (host ?? "").toLowerCase();

  if (PRIMARY_HINTS.some((hint) => haystack.includes(hint))) return "primary_research";
  if (OPINION_HINTS.some((hint) => bareHost.includes(hint))) return "social_or_opinion";
  if (OFFICIAL_HINTS.some((hint) => haystack.includes(hint))) return "official";
  if (NEWS_HINTS.some((hint) => haystack.includes(hint))) return "news";
  return "unclassified";
}

/** Removes the punctuation and spacing differences that break text matching. */
export function normalizeForMatch(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u2018\u2019\u201C\u201D\u2032\u00b4`]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/[^\x20-\x7E\u00A0-\u024F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * True when `needle` really appears in `haystack` after normalization. Used to
 * reject quotations that no retrieved text supports.
 */
export function textContainsQuote(haystack: string, needle: string): boolean {
  const target = normalizeForMatch(needle).replace(/\[.*?\]|\.{3}|\u2026/g, " ").replace(/\s+/g, " ").trim();
  if (target.length < 12) return false;
  const body = normalizeForMatch(haystack).replace(/\s+/g, " ");
  if (body.includes(target)) return true;

  // Word-of-mouth variation in a snippet: allow a match on the longest half.
  const words = target.split(" ");
  if (words.length < 6) return false;
  const head = words.slice(0, Math.ceil(words.length / 2)).join(" ");
  const tail = words.slice(Math.floor(words.length / 2)).join(" ");
  return body.includes(head) || body.includes(tail);
}
