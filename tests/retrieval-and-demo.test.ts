import { describe, expect, it } from "vitest";

import { reportSchema } from "@/lib/analysis/report-schema";
import { SAMPLE_LABEL, getSampleReport, isSampleKind } from "@/lib/demo";
import { publisherLabel } from "@/lib/format";
import { buildReportText } from "@/lib/report-text";
import { buildRetrievedSources, normalizeQueries } from "@/lib/retrieval/types";
import { MAX_SOURCES } from "@/lib/constants";

describe("sample fixtures", () => {
  it("uses the exact required sample label", () => {
    expect(SAMPLE_LABEL).toBe("Sample report — not a live analysis");
  });

  it("recognizes only the two known sample kinds", () => {
    expect(isSampleKind("mixed")).toBe(true);
    expect(isSampleKind("insufficient")).toBe(true);
    expect(isSampleKind("live")).toBe(false);
    expect(isSampleKind(undefined)).toBe(false);
  });

  it("validates against the report schema", () => {
    for (const kind of ["mixed", "insufficient"] as const) {
      const parsed = reportSchema.safeParse(getSampleReport(kind));
      expect(parsed.success).toBe(true);
    }
  });

  it("never points at real publishers or domains", () => {
    for (const kind of ["mixed", "insufficient"] as const) {
      const report = getSampleReport(kind);
      const items = [
        ...report.supportingEvidence,
        ...report.contradictingOrContextEvidence,
      ];
      expect(report.mode).toBe("sample");
      expect(report.retrieval).toBe("sample");
      expect(report.analyzedAt).toBeNull();
      expect(items.length).toBeGreaterThan(0);
      for (const entry of items) {
        expect(entry.url.startsWith("https://example.org/")).toBe(true);
        expect(entry.publisher?.endsWith("(sample)")).toBe(true);
      }
    }
  });

  it("marks copied reports as samples", () => {
    const text = buildReportText(getSampleReport("mixed"));
    expect(text).toContain(SAMPLE_LABEL);
    expect(text).toContain("Static sample fixture.");
  });
});

describe("buildRetrievedSources", () => {
  it("filters invalid and duplicate URLs and assigns stable ids", () => {
    const sources = buildRetrievedSources([
      { url: "https://example.org/a", title: "A" },
      { url: "javascript:alert(1)", title: "Bad" },
      { url: "https://example.org/a", title: "Duplicate" },
      { url: "ftp://example.org/file" },
      { url: "https://www.example.org/b", title: "  " },
    ]);

    expect(sources).toHaveLength(2);
    expect(sources[0]).toMatchObject({ id: "s1", title: "A" });
    expect(sources[1]).toMatchObject({
      id: "s2",
      title: null,
      publisher: "example.org",
    });
  });

  it("drops whitespace-only excerpts and notes", () => {
    const [source] = buildRetrievedSources([
      { url: "https://example.org/a", excerpt: "   ", notes: "\n" },
    ]);
    expect(source.excerpt).toBeUndefined();
    expect(source.notes).toBeUndefined();
  });

  it("caps the source list", () => {
    const candidates = Array.from({ length: MAX_SOURCES + 3 }, (_, index) => ({
      url: `https://example.org/${index}`,
    }));
    const sources = buildRetrievedSources(candidates);
    expect(sources).toHaveLength(MAX_SOURCES);
    expect(sources.at(-1)?.id).toBe(`s${MAX_SOURCES}`);
  });

  it("never promotes a provider redirect host to publisher", () => {
    const [source] = buildRetrievedSources([
      {
        url: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc",
        title: "example.org",
      },
    ]);

    expect(source.title).toBe("example.org");
    expect(source.publisher).toBeNull();
  });

  it("keeps a declared publisher over the URL host", () => {
    const [source] = buildRetrievedSources([
      { url: "https://news.example.org/story", publisher: "Example News" },
    ]);
    expect(source.publisher).toBe("Example News");
  });
});

describe("publisherLabel", () => {
  it("prefers a real publisher and never shows a redirect host", () => {
    expect(
      publisherLabel({ publisher: "Example News", url: "https://example.org/a" }),
    ).toBe("Example News");
    expect(publisherLabel({ publisher: null, url: "https://example.org/a" })).toBe(
      "example.org",
    );
    expect(
      publisherLabel({
        publisher: "vertexaisearch.cloud.google.com",
        url: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc",
      }),
    ).toBeNull();
  });
});

describe("normalizeQueries", () => {
  it("trims, dedupes, and caps search queries", () => {
    expect(
      normalizeQueries([" one ", "one", "two", "three", "four", "five", "six"]),
    ).toEqual(["one", "two", "three", "four", "five"]);
    expect(normalizeQueries(undefined)).toEqual([]);
  });
});
