/**
 * Minimal HTML readers for the optional source page check. No parser library:
 * these are deliberately approximate, and everything they produce is treated as
 * "what the page text contains", never as a structured fact about the world.
 */

export type PageMetadata = {
  title: string | null;
  siteName: string | null;
  publishedAt: string | null;
};

const NOISE_BLOCKS = /<(script|style|noscript|template|svg|iframe)\b[\s\S]*?<\/\1>/gi;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "-",
  ndash: "-",
};

function codePointEntity(body: string, radix: number, skip: number): string | null {
  const cp = Number.parseInt(body.slice(skip), radix);
  if (!Number.isFinite(cp) || cp < 0 || cp > 0x10ffff) return null;
  return String.fromCodePoint(cp);
}

/** Decodes the handful of entities that show up in headline and title text. */
export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, body: string) => {
    const lower = body.toLowerCase();
    if (lower.startsWith("#x")) return codePointEntity(lower, 16, 2) ?? whole;
    if (lower.startsWith("#")) return codePointEntity(lower, 10, 1) ?? whole;
    return NAMED_ENTITIES[lower] ?? whole;
  });
}

function readMeta(html: string, key: string): string | null {
  // Matches `<meta ... property|name="key" ... content="...">` in any order.
  const tagPattern = /<meta\b([^>]*)>/gi;
  let match: RegExpExecArray | null;

  while ((match = tagPattern.exec(html))) {
    const attrs = match[1];
    const keyMatch = new RegExp(`\\b(?:property|name)\\s*=\\s*["']?${key}["']?`, "i").exec(attrs);
    if (!keyMatch) continue;
    const content = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const value = (content?.[1] ?? content?.[2] ?? content?.[3] ?? "").trim();
    if (value) return decodeEntities(value);
  }

  return null;
}

/** Visible page text, with markup and boilerplate blocks removed. */
export function extractPageText(html: string): string {
  const withoutBlocks = html.replace(NOISE_BLOCKS, " ").replace(/<!--[\s\S]*?-->/g, " ");
  const text = withoutBlocks
    // Block-level ends become line breaks so sentences are not glued together.
    .replace(/<\/(p|div|li|h[1-6]|section|article|tr)[^>]*>/gi, "\n")
    .replace(/<br\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  return decodeEntities(text)
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

export function extractMetadata(html: string): PageMetadata {
  const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim();
  const timeTag = /<time\b[^>]*datetime\s*=\s*["']([^"']+)["']/i.exec(html)?.[1];

  return {
    title: readMeta(html, "og:title") ?? (titleTag ? decodeEntities(titleTag) : null),
    siteName:
      readMeta(html, "og:site_name") ??
      readMeta(html, "twitter:site") ??
      readMeta(html, "application-name"),
    publishedAt:
      readMeta(html, "article:published_time") ??
      readMeta(html, "datePublished") ??
      readMeta(html, "date") ??
      timeTag ??
      null,
  };
}

const BOILERPLATE = [
  "cookie",
  "subscribe",
  "sign in",
  "log in",
  "javascript",
  "all rights reserved",
  "privacy policy",
  "terms of",
  "newsletter",
  "advertis",
];

/**
 * Shortest honest way to show "a line from the page": pick one readable sentence
 * that is unlikely to be navigation or consent boilerplate.
 */
export function pickPageSentence(text: string): string | null {
  const sentences = text
    .split(/\n|(?<=[.!?]) +/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  for (const sentence of sentences) {
    const words = sentence.split(" ");
    const lower = sentence.toLowerCase();
    if (words.length < 5 || sentence.length > 280) continue;
    if (BOILERPLATE.some((needle) => lower.includes(needle))) continue;
    if (!/[a-z]{3}/i.test(sentence)) continue;
    return sentence;
  }

  return null;
}
