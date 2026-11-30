/**
 * Extracts the first JSON object from model output, tolerating markdown fences
 * and short preamble text. Returns null when no parseable object exists.
 */
export function extractJsonObject(raw: string): unknown | null {
  if (!raw) return null;

  const stripped = raw.replace(/```json/gi, "```").replace(/```/g, "").trim();
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");

  if (start === -1 || end <= start) return null;

  const candidate = stripped.slice(start, end + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}
