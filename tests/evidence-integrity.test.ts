import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  applyDeterministicCorrections,
  materialNumbers,
  validateAnalysis,
  validateModelAnalysis,
} from "@/lib/analysis/validate-report";
import { buildLiveReport } from "@/lib/analysis/build-report";
import { assessEvidence } from "@/lib/analysis/assess-evidence";
import { getSampleReport } from "@/lib/demo";
import { AnalyzeError } from "@/lib/errors";
import { citationHeading, verificationDisplay } from "@/lib/format";
import { resetRobotsCache } from "@/lib/retrieval/robots";
import { verifySources } from "@/lib/retrieval/verify-source";
import type { ModelAnalysis } from "@/lib/analysis/report-schema";
import type { RetrievedSource } from "@/lib/types";
import { assessmentResult, modelAnalysis, source, verification } from "./factories";

// The provider layer is mocked so no test reaches a paid API. Only the two
// AI-boundary scenarios consume this; everything else is deterministic.
const gemma = vi.hoisted(() => ({ generateGemma: vi.fn() }));
vi.mock("@/lib/ai/gemma", () => ({ generateGemma: gemma.generateGemma }));

const REDIRECT_URL =
  "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AQZZABCDEFG";
const CANONICAL_URL = "https://news.example.org/reports/million-goal";
const PAGE_HTML = `<!doctype html><html><head><title>Player nears career goal record</title>
<meta property="og:site_name" content="Example News">
<meta property="article:published_time" content="2026-05-02T09:00:00Z">
</head><body><p>The player has publicly counted every senior goal this season.</p>
<p>He said the target was reachable before the next tournament.</p></body></html>`;

/** Routes robots.txt to "no rules" and every other URL to the page handler. */
function installFetch(pageFor: (url: string) => Response | Promise<Response>) {
  const router = vi.fn(async (input: string | Request): Promise<Response> => {
    const url = typeof input === "string" ? input : input.url;
    if (url.endsWith("/robots.txt")) {
      return new Response("", { status: 404 });
    }
    return pageFor(url);
  });
  vi.stubGlobal("fetch", router);
  return router;
}

function htmlResponse(url: string): Response {
  if (url === REDIRECT_URL) {
    return new Response(null, { status: 302, headers: { location: CANONICAL_URL } });
  }
  return new Response(PAGE_HTML, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

const REPORT_META = {
  model: "gemma-4-26b-a4b-it",
  retrieval: "gemini-grounding" as const,
  analyzedAt: "2026-10-23T10:00:00.000Z",
  searchQueries: ["player career goals total"],
};

function verifiedSource(overrides: Partial<RetrievedSource> & { id: string; url: string }) {
  return source({
    ...overrides,
    verification: verification({ status: "content_verified", reason: "page_body_read", checkedAt: "2026-10-23T10:00:00.000Z" }),
  });
}

beforeEach(() => {
  resetRobotsCache();
  gemma.generateGemma.mockReset();
  vi.unstubAllGlobals();
});

describe("source integrity — safe page check (spec §2)", () => {
  it("#5 resolves a provider grounding redirect to the canonical page", async () => {
    installFetch((url) => htmlResponse(url));
    const result = await verifySources(
      [source({ id: "s1", url: REDIRECT_URL, excerpt: "snippet" })],
      { enabled: true },
    );
    const checked = result.sources[0];
    expect(checked.verification.status).toBe("content_verified");
    expect(checked.verification.resolvedUrl).toBe(CANONICAL_URL);
    expect(checked.publisher).toBe("Example News");
    // A redirect host is never shown as the publisher.
    expect(checked.publisher).not.toContain("vertexaisearch");
    expect(result.summary.contentVerified).toBe(1);
  });

  it("#7 records an inaccessible source honestly, never as proof", async () => {
    installFetch(() => Promise.reject(new Error("ECONNREFUSED")));
    const result = await verifySources(
      [source({ id: "s1", url: "https://offline.example.com/article" })],
      { enabled: true },
    );
    expect(result.sources[0].verification.status).toBe("inaccessible");
    expect(result.sources[0].verification.reason).toBe("fetch_failed");
    expect(result.summary.inaccessible).toBe(1);
  });

  it("#8 reads page content and fills incomplete metadata only where it was missing", async () => {
    installFetch((url) => htmlResponse(url));
    const result = await verifySources(
      [
        source({ id: "s1", url: CANONICAL_URL }), // no title/publisher/date yet
        source({
          id: "s2",
          url: "https://news.example.org/second",
          title: "Provider headline stays",
        }),
      ],
      { enabled: true },
    );
    const filled = result.sources[0];
    expect(filled.verification.status).toBe("content_verified");
    expect(filled.title).toBe("Player nears career goal record");
    expect(filled.date).toBe("2026-05-02");
    expect(filled.pageQuote).toBeTruthy();

    const preserved = result.sources.find((entry) => entry.id === "s2");
    expect(preserved?.title).toBe("Provider headline stays");
  });

  it("refuses to open a private or internal address (SSRF guard)", async () => {
    const router = installFetch(() => new Response("should not be read", { status: 200 }));
    const result = await verifySources(
      [source({ id: "s1", url: "http://169.254.169.254/latest/meta-data" })],
      { enabled: true },
    );
    expect(result.sources[0].verification.status).toBe("inaccessible");
    expect(result.sources[0].verification.reason).toBe("host_not_allowed");
    // Only the robots probe may touch the host; the page is never requested.
    const pageRequests = router.mock.calls.filter(
      (call) => !String(call[0]).endsWith("/robots.txt"),
    );
    expect(pageRequests).toHaveLength(0);
  });
});

describe("citation accuracy — reader-facing labels (spec §3)", () => {
  it("#6 a citation with no title or date still names the source", () => {
    const bare = citationHeading({
      id: "s1",
      title: null,
      publisher: null,
      url: "https://registry.example.com/trial",
      date: null,
      relevance: "Speaks to the claim.",
      relationship: "supports",
    });
    expect(bare).toBe("registry.example.com");
    expect(bare).not.toMatch(/Title unavailable|Untitled/i);
  });

  it("#17 sample rows state they were never checked", () => {
    const report = getSampleReport("mixed");
    const all = [...report.supportingEvidence, ...report.contradictingOrContextEvidence];
    expect(report.subclaims && report.subclaims.length > 0).toBe(true);
    for (const item of all) {
      expect(item.verificationStatus).toBe("not_checked");
      expect(item.verificationReason).toBe("sample_data");
    }
    expect(
      verificationDisplay({ status: "not_checked", reason: "sample_data", checkedAt: null }),
    ).toBe("Sample data - no real source");
  });
});

describe("verdict-consistency validator (spec §4–5)", () => {
  const claim = "A rule starts in January.";
  const codesOf = (analysis: ModelAnalysis, sources: RetrievedSource[]) =>
    validateModelAnalysis(analysis, sources, claim).map((issue) => issue.code);

  it("#12 flags a citation to a source retrieval never returned", () => {
    const sources = [verifiedSource({ id: "s1", url: "https://a.example/1" })];
    const analysis = modelAnalysis({
      evidence: [
        { sourceId: "s9", relationship: "supports", relevance: "This id does not exist in the record." },
      ],
    });
    expect(codesOf(analysis, sources)).toContain("unknown_source");
  });

  it("flags a source cited more than once", () => {
    const sources = [verifiedSource({ id: "s1", url: "https://a.example/1" })];
    const analysis = modelAnalysis({
      assessment: "Mixed evidence",
      evidence: [
        { sourceId: "s1", relationship: "supports", relevance: "First mention of the same source." },
        { sourceId: "s1", relationship: "context", relevance: "Second mention of the same source." },
      ],
    });
    expect(codesOf(analysis, sources)).toContain("duplicate_source");
  });

  it("#13 removes an invented quotation and discloses the removal", () => {
    const sources = [
      verifiedSource({ id: "s1", url: "https://a.example/1", excerpt: "A draft rule was published." }),
    ];
    const analysis = modelAnalysis({
      evidence: [
        {
          sourceId: "s1",
          relationship: "supports",
          relevance: "Reports the draft rule.",
          quote: "The minister resigned in tears on live television.",
        },
      ],
    });
    const outcome = validateAnalysis(analysis, sources, claim);
    expect(outcome.analysis.evidence[0].quote).toBeUndefined();
    expect(
      outcome.corrections.some((note) => /quotation/i.test(note)),
    ).toBe(true);
    expect(outcome.issues.map((issue) => issue.code)).not.toContain("invented_quote");
  });

  it("keeps a verbatim page quotation but drops a link to an unlisted subclaim", () => {
    const sources = [
      verifiedSource({
        id: "s1",
        url: "https://a.example/1",
        pageText: "The player has publicly counted every senior goal this season.",
      }),
    ];
    const analysis = modelAnalysis({
      subclaims: ["The player scored the goals."],
      evidence: [
        {
          sourceId: "s1",
          relationship: "supports",
          relevance: "Quotes the counting method directly.",
          quote: "publicly counted every senior goal this season",
          subclaim: "The player retired early.", // not a listed subclaim
        },
      ],
    });
    const outcome = validateAnalysis(analysis, sources, claim);
    expect(outcome.analysis.evidence[0].quote).toBe(
      "publicly counted every senior goal this season",
    );
    expect(outcome.analysis.evidence[0].subclaim).toBeUndefined();
    expect(
      outcome.corrections.some((note) => /part of the claim/i.test(note)),
    ).toBe(true);
  });

  it("#11 turns a verdict that its own mapping does not support into a conflict", () => {
    const sources = [
      verifiedSource({ id: "s1", url: "https://a.example/1" }),
      verifiedSource({ id: "s2", url: "https://b.example/2" }),
    ];
    const analysis = modelAnalysis({
      assessment: "Supported",
      evidence: [
        { sourceId: "s1", relationship: "supports", relevance: "Backs the January start date." },
        { sourceId: "s2", relationship: "contradicts", relevance: "Says no date was agreed." },
      ],
    });
    expect(codesOf(analysis, sources)).toContain("verdict_conflict");
  });

  it("#7 blocks a settled verdict built on a source that could not be read", () => {
    const sources = [
      source({
        id: "s1",
        url: "https://a.example/1",
        verification: verification({ status: "inaccessible", reason: "fetch_failed", checkedAt: null }),
      }),
    ];
    const analysis = modelAnalysis({
      assessment: "Supported",
      evidence: [
        { sourceId: "s1", relationship: "supports", relevance: "The snippet alone backs the claim." },
      ],
    });
    expect(codesOf(analysis, sources)).toContain("unverified_basis");
  });

  it("rejects confirmation language when no page was actually read", () => {
    const sources = [source({ id: "s1", url: "https://a.example/1", excerpt: "Reports a draft." })];
    const analysis = modelAnalysis({
      assessment: "Mixed evidence",
      summary: "The sources confirm and verify the claim beyond any doubt.",
      evidence: [
        { sourceId: "s1", relationship: "context", relevance: "Adds background to the claim." },
      ],
    });
    expect(codesOf(analysis, sources)).toContain("overclaim_language");
  });

  it("#15 flags an exact figure that appears in no retrieved source (counting-method honesty)", () => {
    const sources = [
      verifiedSource({ id: "s1", url: "https://a.example/1", excerpt: "He has scored close to a thousand goals." }),
    ];
    const analysis = modelAnalysis({
      assessment: "Supported",
      summary: "The sources establish that he scored exactly 1,042 career goals.",
      evidence: [
        { sourceId: "s1", relationship: "supports", relevance: "Confirms a very high goal tally." },
      ],
    });
    expect(materialNumbers(analysis.summary)).toContain("1,042");
    expect(codesOf(analysis, sources)).toContain("numeric_untraceable");
  });

  it("#14 flags a both-ways result the explanation never acknowledges", () => {
    const sources = [
      verifiedSource({ id: "s1", url: "https://a.example/1" }),
      verifiedSource({ id: "s2", url: "https://b.example/2" }),
    ];
    const analysis = modelAnalysis({
      assessment: "Mixed evidence",
      summary: "The retrieved material settles the matter clearly and directly.",
      evidence: [
        { sourceId: "s1", relationship: "supports", relevance: "Counts only official senior goals." },
        { sourceId: "s2", relationship: "contradicts", relevance: "Includes youth and friendly goals." },
      ],
    });
    expect(codesOf(analysis, sources)).toContain("conflict_not_acknowledged");
  });

  it("flags a verdict that disagrees with its own summary", () => {
    const sources = [verifiedSource({ id: "s1", url: "https://a.example/1" })];
    const analysis = modelAnalysis({
      assessment: "Supported",
      summary: "The evidence shows the claim is likely false.",
      evidence: [
        { sourceId: "s1", relationship: "supports", relevance: "Supports the claim directly." },
      ],
    });
    expect(codesOf(analysis, sources)).toContain("verdict_summary_conflict");
  });

  it("strips a numeric confidence score and discloses it", () => {
    const sources = [verifiedSource({ id: "s1", url: "https://a.example/1" })];
    const analysis = modelAnalysis({
      summary: "We are 95% confident that the claim holds. The sources address it directly.",
      evidence: [
        { sourceId: "s1", relationship: "supports", relevance: "Addresses the claim directly." },
      ],
    });
    const outcome = applyDeterministicCorrections(analysis, sources);
    expect(outcome.analysis.summary).not.toContain("95%");
    expect(
      outcome.corrections.some((note) => /confidence/i.test(note)),
    ).toBe(true);
  });
});

describe("report assembly — corroboration honesty (spec §6)", () => {
  it("#10 counts one publisher's repeated story as a single account", () => {
    const sources = [
      verifiedSource({ id: "s1", url: "https://news.example.org/a" }),
      verifiedSource({ id: "s2", url: "https://www.news.example.org/b" }),
    ];
    const analysis = modelAnalysis({
      assessment: "Supported",
      evidence: [
        { sourceId: "s1", relationship: "supports", relevance: "Reports the figure from the outlet." },
        { sourceId: "s2", relationship: "supports", relevance: "Repeats the same outlet report." },
      ],
    });
    const report = buildLiveReport("A rule starts in January.", assessmentResult(analysis), sources, REPORT_META);
    expect(report.independentPublishers).toBe(1);
    expect(
      report.limitations.some((limitation) => /single account|not independent/i.test(limitation)),
    ).toBe(true);
  });
});

describe("AI boundaries — provider failure is never disguised as research (spec §7)", () => {
  it("#16 propagates a provider timeout instead of inventing a verdict", async () => {
    gemma.generateGemma.mockRejectedValue(new AnalyzeError("provider_timeout"));
    await expect(
      assessEvidence({
        claim: "A rule starts in January.",
        sources: [verifiedSource({ id: "s1", url: "https://a.example/1" })],
        briefing: null,
        apiKey: "test-key",
        model: "gemma-4-26b-a4b-it",
      }),
    ).rejects.toMatchObject({ code: "provider_timeout" });
  });

  it("#18 rejects a malformed response after one repair attempt", async () => {
    gemma.generateGemma.mockResolvedValue({ text: "this is not json at all", grounding: null });
    await expect(
      assessEvidence({
        claim: "A rule starts in January.",
        sources: [verifiedSource({ id: "s1", url: "https://a.example/1" })],
        briefing: null,
        apiKey: "test-key",
        model: "gemma-4-26b-a4b-it",
      }),
    ).rejects.toMatchObject({ code: "invalid_model_output" });
    // Initial attempt + exactly one format repair; never more than two calls.
    expect(gemma.generateGemma.mock.calls.length).toBeLessThanOrEqual(2);
  });
});

describe("regression: Cristiano Ronaldo 1,000 career goals (spec §8)", () => {
  // This checks the pipeline's *reasoning behaviour*, not a permanent verdict.
  // Sources legitimately disagree on what counts (official senior vs youth and
  // friendlies), so the brief must never present an exact settled total.
  const goalSources: RetrievedSource[] = [
    verifiedSource({
      id: "s1",
      url: "https://stats.example.org/ronaldo/official",
      title: "Official match goal record",
      publisher: "Sporting Stats",
      excerpt: "Official competition tally listed at 950 goals.",
    }),
    verifiedSource({
      id: "s2",
      url: "https://news.example.org/ronaldo/milestone",
      title: "Ronaldo closes in on 1,000 goals",
      publisher: "Football Daily",
      excerpt: "Including friendlies and youth games he is credited with 1,000 goals.",
    }),
  ];

  it("keeps a conflicting, definition-sensitive claim out of a settled verdict", () => {
    const analysis = modelAnalysis({
      assessment: "Supported",
      summary: "He has reached exactly 1,000 career goals, which is confirmed.",
      subclaims: [
        "Ronaldo has scored 1,000 career goals.",
        "The count covers every match, not only official senior games.",
      ],
      evidence: [
        {
          sourceId: "s1",
          relationship: "contradicts",
          relevance: "The official competition tally is below 1,000.",
          subclaim: "Ronaldo has scored 1,000 career goals.",
        },
        {
          sourceId: "s2",
          relationship: "supports",
          relevance: "A broader count that includes friendlies reaches 1,000.",
          subclaim: "The count covers every match, not only official senior games.",
        },
      ],
    });

    const report = buildLiveReport(
      "Cristiano Ronaldo has scored 1,000 career goals.",
      assessmentResult(analysis, {
        issues: validateModelAnalysis(analysis, goalSources, "Cristiano Ronaldo has scored 1,000 career goals."),
      }),
      goalSources,
      REPORT_META,
    );

    // A Supported proposal against contradicting + supporting evidence is never
    // allowed to survive as a settled verdict.
    expect(report.assessment).not.toBe("Supported");
    expect(report.mode).toBe("live");

    // Both counting methods stay visible, each tied to its real source.
    const ids = [...report.supportingEvidence, ...report.contradictingOrContextEvidence].map((i) => i.id);
    expect(ids.sort()).toEqual(["s1", "s2"]);

    // The reader is told the disagreement is about definitions, not about who is right.
    expect(
      report.consistencyNotes && report.consistencyNotes.length > 0,
    ).toBe(true);
  });
});
