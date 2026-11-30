import {
  MAX_PAGE_BYTES,
  MAX_QUOTE_LENGTH,
  MAX_REDIRECT_HOPS,
  PAGE_FETCH_TIMEOUT_MS,
  SOURCE_FETCH_USER_AGENT,
  VERIFY_MATCH_WINDOW,
  VERIFY_TOTAL_BUDGET_MS,
} from "@/lib/constants";
import {
  extractMetadata,
  extractPageText,
  pickPageSentence,
} from "@/lib/retrieval/page-text";
import { isFetchAllowed } from "@/lib/retrieval/robots";
import type {
  RetrievedSource,
  SourceVerification,
  VerificationReason,
} from "@/lib/types";
import {
  hostnameOf,
  inferSourceType,
  isBlockedHostname,
  isOpaqueSourceHost,
  isValidHttpUrl,
  normalizeSourceDate,
  truncate,
} from "@/lib/validation";

type FetchImpl = typeof fetch;

export type VerificationSummary = {
  contentVerified: number;
  linkChecked: number;
  inaccessible: number;
  unverified: number;
};

/** A page we can open, with its body still unread. */
type OpenedPage = { finalUrl: string; response: Response };
type OpenFailure = { reason: VerificationReason };

/**
 * Scheme, credentials, and address-space guards applied to every hop, including
 * redirect targets. This is what makes reading a retrieved URL safe enough to
 * try: nothing here can reach a private or loopback address as written.
 */
function isSafeUrl(value: string): boolean {
  if (!isValidHttpUrl(value)) return false;
  const host = hostnameOf(value);
  return host !== null && !isBlockedHostname(host);
}

function combinedSignal(signals: (AbortSignal | undefined)[], timeoutMs: number): AbortSignal {
  const list = signals.filter((signal): signal is AbortSignal => Boolean(signal));
  const timeout = AbortSignal.timeout(timeoutMs);
  return list.length > 0 ? AbortSignal.any([...list, timeout]) : timeout;
}

function failureReason(error: unknown, aborted: boolean): VerificationReason {
  if (aborted) return "timeout";
  const name = error instanceof Error ? error.name : "";
  if (name === "TimeoutError" || name === "AbortError") return "timeout";
  return "fetch_failed";
}

async function discardBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // A body that will not cancel is already in the past for us.
  }
}

/**
 * Follows redirects by hand so every hop is re-checked. `redirect: 'follow'`
 * would let a public host bounce the request into an internal one.
 */
async function openPage(
  startUrl: string,
  signal: AbortSignal,
  fetchImpl: FetchImpl,
): Promise<OpenedPage | OpenFailure> {
  let current = startUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    if (!isSafeUrl(current)) return { reason: "host_not_allowed" };

    let response: Response;
    try {
      response = await fetchImpl(current, {
        signal,
        redirect: "manual",
        cache: "no-store",
        headers: {
          "User-Agent": SOURCE_FETCH_USER_AGENT,
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
        },
      });
    } catch (error) {
      return { reason: failureReason(error, signal.aborted) };
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location")?.trim();
      await discardBody(response);
      if (!location) return { reason: "unsafe_destination" };

      let next: string;
      try {
        next = new URL(location, current).toString();
      } catch {
        return { reason: "unsafe_destination" };
      }
      if (!isSafeUrl(next)) return { reason: "host_not_allowed" };
      if (hop === MAX_REDIRECT_HOPS) return { reason: "too_many_hops" };
      current = next;
      continue;
    }

    if (!response.ok) {
      await discardBody(response);
      return { reason: "response_status" };
    }

    return { finalUrl: current, response };
  }

  return { reason: "too_many_hops" };
}

/** Reads at most MAX_PAGE_BYTES, so a huge page cannot exhaust the server. */
async function readCappedText(response: Response): Promise<string | null> {
  try {
    const reader = response.body?.getReader();
    if (!reader) return (await response.text()).slice(0, MAX_PAGE_BYTES);

    const decoder = new TextDecoder("utf-8", { fatal: false });
    const chunks: string[] = [];
    let size = 0;

    while (size < MAX_PAGE_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value?.byteLength ?? 0;
      chunks.push(decoder.decode(value, { stream: true }));
    }

    await reader.cancel().catch(() => undefined);
    chunks.push(decoder.decode());
    return chunks.join("");
  } catch {
    return null;
  }
}

/** Only fills metadata the provider did not supply. Never overwrites a fact. */
function mergeMetadata(source: RetrievedSource, html: string): RetrievedSource {
  const meta = extractMetadata(html);
  const next = { ...source };

  if (!next.title && meta.title) {
    const candidate = meta.title.trim();
    // A headline that is just the site name again is not a title worth showing.
    if (candidate.length > 3 && candidate.toLowerCase() !== (next.publisher ?? "").toLowerCase()) {
      next.title = truncate(candidate, 300);
    }
  }

  if (!next.publisher && meta.siteName) {
    const site = meta.siteName.trim().replace(/^@/, "");
    if (site && !isOpaqueSourceHost(site)) next.publisher = truncate(site, 200);
  }

  if (!next.date && meta.publishedAt) {
    next.date = normalizeSourceDate(meta.publishedAt);
  }

  next.sourceType = inferSourceType(hostnameOf(next.url), next.publisher);
  return next;
}

async function verifyOne(
  source: RetrievedSource,
  options: { signal: AbortSignal; fetchImpl: FetchImpl; parentAborted: () => boolean },
): Promise<RetrievedSource> {
  const checkedAt = new Date().toISOString();
  const startHost = hostnameOf(source.url);

  // A provider redirect must be opened to learn where it really goes, so the
  // robots gate is applied to the destination instead of the redirect host.
  const startIsOpaque = startHost !== null && isOpaqueSourceHost(startHost);
  if (!startIsOpaque && !(await isFetchAllowed(source.url, options.signal))) {
    return {
      ...source,
      verification: { status: "inaccessible", reason: "robots_disallowed", checkedAt },
    };
  }

  const opened = await openPage(source.url, options.signal, options.fetchImpl);

  if ("reason" in opened) {
    if (options.parentAborted()) {
      // The client is gone; leave the record exactly as retrieval made it.
      return source;
    }
    return {
      ...source,
      verification: { status: "inaccessible", reason: opened.reason, checkedAt },
    };
  }

  const contentType = opened.response.headers.get("content-type") ?? "";
  const isHtml = /text\/html|application\/xhtml\+xml/i.test(contentType) || contentType === "";
  const resolvedUrl =
    opened.finalUrl !== source.url && !isOpaqueSourceHost(hostnameOf(opened.finalUrl) ?? "")
      ? opened.finalUrl
      : undefined;

  if (!isHtml) {
    await discardBody(opened.response);
    return {
      ...source,
      verification: {
        status: "link_checked",
        reason: "not_html",
        checkedAt,
        ...(resolvedUrl ? { resolvedUrl } : {}),
      },
    };
  }

  // The destination host may differ from the URL we were allowed to read.
  if (
    resolvedUrl &&
    !(await isFetchAllowed(opened.finalUrl, options.signal))
  ) {
    await discardBody(opened.response);
    return {
      ...source,
      verification: {
        // The reader still gets the canonical link, but we did not read content.
        resolvedUrl,
        status: "inaccessible",
        reason: "robots_disallowed",
        checkedAt,
      },
    };
  }

  const html = await readCappedText(opened.response);

  if (html === null) {
    return {
      ...source,
      verification: {
        status: "link_checked",
        reason: "page_reachable",
        checkedAt,
        ...(resolvedUrl ? { resolvedUrl } : {}),
      },
    };
  }

  const merged = mergeMetadata(source, html);
  const pageText = extractPageText(html).slice(0, VERIFY_MATCH_WINDOW);
  const sentence = pickPageSentence(pageText);

  const verification: SourceVerification = {
    status: "content_verified",
    reason: "page_body_read",
    checkedAt,
    ...(resolvedUrl ? { resolvedUrl } : {}),
  };

  return {
    ...merged,
    verification,
    // Kept server-side only: the window the validator matches quotes against.
    pageText,
    ...(sentence ? { pageQuote: truncate(sentence, MAX_QUOTE_LENGTH) } : {}),
  };
}

/**
 * Best-effort, bounded source check. Runs the sources in parallel under one
 * wall-clock budget and records an honest status for every outcome, including
 * "we did not get as far as checking this one".
 */
export async function verifySources(
  sources: RetrievedSource[],
  options: {
    enabled: boolean;
    signal?: AbortSignal;
    budgetMs?: number;
    fetchImpl?: FetchImpl;
  },
): Promise<{ sources: RetrievedSource[]; summary: VerificationSummary }> {
  const summary: VerificationSummary = {
    contentVerified: 0,
    linkChecked: 0,
    inaccessible: 0,
    unverified: 0,
  };

  if (!options.enabled || sources.length === 0) {
    summary.unverified = sources.length;
    return { sources, summary };
  }

  const parentSignal = options.signal;
  const budget = AbortSignal.timeout(options.budgetMs ?? VERIFY_TOTAL_BUDGET_MS);
  const fetchImpl = options.fetchImpl ?? fetch;

  const settled = await Promise.all(
    sources.map(async (source) => {
      if (budget.aborted) {
        return {
          ...source,
          verification: {
            status: "unverified",
            reason: "budget_exhausted",
            checkedAt: null,
          } satisfies SourceVerification,
        };
      }

      const signal = combinedSignal([parentSignal, budget], PAGE_FETCH_TIMEOUT_MS);

      try {
        return await verifyOne(source, {
          signal,
          fetchImpl,
          parentAborted: () => Boolean(parentSignal?.aborted),
        });
      } catch {
        // Verification must never be the reason an analysis fails.
        return {
          ...source,
          verification: {
            status: "unverified",
            reason: "fetch_failed",
            checkedAt: null,
          } satisfies SourceVerification,
        };
      }
    }),
  );

  for (const source of settled) {
    if (source.verification.status === "content_verified") summary.contentVerified += 1;
    else if (source.verification.status === "link_checked") summary.linkChecked += 1;
    else if (source.verification.status === "inaccessible") summary.inaccessible += 1;
    else summary.unverified += 1;
  }

  return { sources: settled, summary };
}
