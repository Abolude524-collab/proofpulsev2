import { describe, expect, it } from "vitest";

import {
  dedupeStrings,
  hostnameOf,
  isOpaqueSourceHost,
  isValidHttpUrl,
  looksLikeHostname,
  normalizeExtractedClaim,
  normalizeSourceDate,
  sniffImageMime,
  truncate,
} from "@/lib/validation";

describe("isValidHttpUrl", () => {
  it("accepts absolute http and https URLs", () => {
    expect(isValidHttpUrl("https://example.org/report")).toBe(true);
    expect(isValidHttpUrl("http://example.org")).toBe(true);
  });

  it("rejects non-http protocols and relative paths", () => {
    expect(isValidHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isValidHttpUrl("ftp://example.org/file")).toBe(false);
    expect(isValidHttpUrl("/relative/path")).toBe(false);
    expect(isValidHttpUrl("")).toBe(false);
  });

  it("rejects URLs with embedded credentials", () => {
    expect(isValidHttpUrl("https://user:secret@example.org")).toBe(false);
  });
});

describe("hostnameOf", () => {
  it("returns the hostname without a www prefix", () => {
    expect(hostnameOf("https://www.example.org/a")).toBe("example.org");
  });

  it("returns null for unparseable values", () => {
    expect(hostnameOf("not a url")).toBeNull();
  });
});

describe("source host checks", () => {
  it("flags provider redirect hosts", () => {
    expect(isOpaqueSourceHost("vertexaisearch.cloud.google.com")).toBe(true);
    expect(isOpaqueSourceHost("WWW.VertexAISearch.Cloud.Google.com")).toBe(true);
    expect(isOpaqueSourceHost("example.org")).toBe(false);
    expect(isOpaqueSourceHost(null)).toBe(false);
  });

  it("recognizes bare hostnames but not page titles", () => {
    expect(looksLikeHostname("lesinvalides.com")).toBe(true);
    expect(looksLikeHostname("sub.example.co.uk")).toBe(true);
    expect(looksLikeHostname("Eiffel Tower facts")).toBe(false);
    expect(looksLikeHostname("example")).toBe(false);
    expect(looksLikeHostname("")).toBe(false);
  });
});

describe("normalizeExtractedClaim", () => {
  it("removes labels, quotes, and fences", () => {
    expect(normalizeExtractedClaim('Claim: "The bridge closed in 2024."')).toBe(
      "The bridge closed in 2024.",
    );
    expect(normalizeExtractedClaim("```text\nRates rose 2%.\n```")).toBe(
      "Rates rose 2%.",
    );
  });

  it("collapses whitespace", () => {
    expect(normalizeExtractedClaim("A   claim\nwith\tbreaks")).toBe(
      "A claim with breaks",
    );
  });

  it("caps the claim length", () => {
    expect(normalizeExtractedClaim("a".repeat(700))).toHaveLength(600);
  });
});

describe("truncate", () => {
  it("leaves short values untouched", () => {
    expect(truncate("short", 20)).toBe("short");
  });

  it("adds an ellipsis when cutting", () => {
    const result = truncate("one two three four five", 12);
    expect(result.endsWith("…")).toBe(true);
    expect(result.length).toBeLessThanOrEqual(13);
  });
});

describe("sniffImageMime", () => {
  it("detects JPEG magic bytes", () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(sniffImageMime(bytes)).toBe("image/jpeg");
  });

  it("detects PNG magic bytes", () => {
    const bytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
    ]);
    expect(sniffImageMime(bytes)).toBe("image/png");
  });

  it("detects WebP magic bytes", () => {
    const bytes = new Uint8Array(12);
    bytes.set([0x52, 0x49, 0x46, 0x46], 0);
    bytes.set([0x57, 0x45, 0x42, 0x50], 8);
    expect(sniffImageMime(bytes)).toBe("image/webp");
  });

  it("rejects unknown and truncated content", () => {
    expect(sniffImageMime(new Uint8Array(12))).toBeNull();
    expect(sniffImageMime(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
});

describe("normalizeSourceDate", () => {
  it("keeps clean ISO dates", () => {
    expect(normalizeSourceDate("2026-09-30")).toBe("2026-09-30");
  });

  it("drops unusable values", () => {
    expect(normalizeSourceDate("sometime last year")).toBeNull();
    expect(normalizeSourceDate("")).toBeNull();
    expect(normalizeSourceDate(null)).toBeNull();
    expect(normalizeSourceDate("1200-01-01")).toBeNull();
  });
});

describe("dedupeStrings", () => {
  it("trims, dedupes case-insensitively, and caps", () => {
    expect(dedupeStrings([" a ", "A", "b", "", "c"], 2)).toEqual(["a", "b"]);
  });
});
