import {
  ROBOTS_CACHE_TTL_MS,
  ROBOTS_TIMEOUT_MS,
  SOURCE_FETCH_USER_AGENT,
} from "@/lib/constants";

type RobotsRule = { allow: boolean; path: string };

type RobotsEntry = { rules: RobotsRule[]; expires: number };

/**
 * Best-effort robots.txt gate for the optional source page check.
 *
 * This is not a full crawler policy engine: it reads the `User-agent: *` group
 * (plus any group naming our agent), applies the standard longest-match rule,
 * and treats anything it cannot read as allowed. Failing open keeps a publisher
 * with a slow or missing robots file from breaking verification, which is the
 * conservative choice for a tool that makes at most a handful of requests.
 */
const cache = new Map<string, RobotsEntry>();

const UA_TOKEN = SOURCE_FETCH_USER_AGENT.split("/")[0].toLowerCase().split(" ")[0];

/** Visible for tests: clears the per-instance cache. */
export function resetRobotsCache(): void {
  cache.clear();
}

function parseRules(text: string): RobotsRule[] {
  const rules: RobotsRule[] = [];
  let relevant = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.split("#")[0].trim();
    if (!line) continue;

    const separator = line.indexOf(":");
    if (separator === -1) continue;

    const field = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (field === "user-agent") {
      const agent = value.toLowerCase();
      relevant = agent === "*" || agent === UA_TOKEN;
      continue;
    }
    if (!relevant) continue;
    if (field === "disallow" && value) {
      rules.push({ allow: false, path: value });
    } else if (field === "allow" && value) {
      rules.push({ allow: true, path: value });
    }
  }

  return rules.sort((a, b) => b.path.length - a.path.length);
}

async function loadRules(
  origin: string,
  signal: AbortSignal,
): Promise<RobotsRule[] | null> {
  const cached = cache.get(origin);
  if (cached && cached.expires > Date.now()) return cached.rules;

  let rules: RobotsRule[] = [];
  try {
    const response = await fetch(`${origin}/robots.txt`, {
      signal,
      redirect: "follow",
      cache: "no-store",
      headers: { "User-Agent": SOURCE_FETCH_USER_AGENT, Accept: "text/plain,*/*" },
    });
    // Unreadable or missing files carry no instructions, so nothing is disallowed.
    if (response.ok) {
      rules = parseRules((await response.text()).slice(0, 64_000));
    }
  } catch {
    rules = [];
  }

  cache.set(origin, { rules, expires: Date.now() + ROBOTS_CACHE_TTL_MS });
  return rules;
}

/** True when a publisher's robots file lets us read this exact page. */
export async function isFetchAllowed(
  url: string,
  parentSignal?: AbortSignal,
): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  const signal = parentSignal
    ? AbortSignal.any([parentSignal, AbortSignal.timeout(ROBOTS_TIMEOUT_MS)])
    : AbortSignal.timeout(ROBOTS_TIMEOUT_MS);

  const rules = await loadRules(`${parsed.protocol}//${parsed.host}`, signal);
  if (!rules) return true;

  const target = `${parsed.pathname}${parsed.search}`;
  const match = rules.find((rule) => target.startsWith(rule.path));
  return !match || match.allow;
}
