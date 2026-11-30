import { MAX_CLAIM_LENGTH, MAX_URL_LENGTH, OPAQUE_SOURCE_HOSTS } from "./constants";
import type { AcceptedImageMime } from "./constants";

type ParsedHttpUrl = {
  protocol: string;
  hostname: string;
  username: string;
  password: string;
};

const URL_PATTERN = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/i;

/**
 * React Native's global `URL` is a partial polyfill, so `new URL(value)` can
 * throw or return empty host/userinfo fields on device. This keeps URL parsing
 * identical on web and native without pulling in a polyfill dependency.
 */
function parseHttpUrl(value: string): ParsedHttpUrl | null {
  const match = URL_PATTERN.exec(value.trim());
  if (!match) return null;

  const protocol = `${match[1].toLowerCase()}:`;
  const authority = match[2] ?? "";
  if (!authority) return null;

  const atIndex = authority.lastIndexOf("@");
  const userinfo = atIndex === -1 ? "" : authority.slice(0, atIndex);
  const host = atIndex === -1 ? authority : authority.slice(atIndex + 1);

  const separator = userinfo.indexOf(":");
  const username = separator === -1 ? userinfo : userinfo.slice(0, separator);
  const password = separator === -1 ? "" : userinfo.slice(separator + 1);

  const hostname = host.replace(/:\d*$/, "").toLowerCase();
  if (!hostname) return null;

  return { protocol, hostname, username, password };
}

/** Only absolute http(s) URLs without embedded credentials are accepted. */
export function isValidHttpUrl(value: string): boolean {
  if (value.length === 0 || value.length > MAX_URL_LENGTH) return false;
  const parsed = parseHttpUrl(value);
  if (!parsed) return false;
  return (
    (parsed.protocol === "http:" || parsed.protocol === "https:") &&
    parsed.username === "" &&
    parsed.password === ""
  );
}

export function hostnameOf(value: string): string | null {
  const parsed = parseHttpUrl(value);
  return parsed?.hostname.replace(/^www\./i, "") || null;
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
 * Detects the real image type from magic bytes. Image pickers can report a MIME
 * type that disagrees with the file contents, so we never rely on the declared
 * type or the filename.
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
