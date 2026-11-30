import {
  CLAIM_SYSTEM_PROMPT,
  IMAGE_CLAIM_PROMPT,
  buildTextClaimPrompt,
} from "@/lib/ai/prompts";
import { generateGemma, type GemmaPart } from "@/lib/ai/gemma";
import { AnalyzeError } from "@/lib/errors";
import { normalizeExtractedClaim } from "@/lib/validation";
import { STEP_TIMEOUT_MS } from "@/lib/constants";

export type ClaimInput =
  | { kind: "text"; text: string }
  | { kind: "image"; data: string; mimeType: string };

export async function extractClaim(options: {
  input: ClaimInput;
  apiKey: string;
  model: string;
  signal?: AbortSignal;
}): Promise<string> {
  const parts: GemmaPart[] =
    options.input.kind === "image"
      ? [
          {
            inlineData: {
              mimeType: options.input.mimeType,
              data: options.input.data,
            },
          },
          { text: IMAGE_CLAIM_PROMPT },
        ]
      : [{ text: buildTextClaimPrompt(options.input.text) }];

  const result = await generateGemma({
    apiKey: options.apiKey,
    model: options.model,
    capability: options.input.kind === "image" ? "image" : "claim",
    systemInstruction: CLAIM_SYSTEM_PROMPT,
    parts,
    signal: options.signal,
    timeoutMs: STEP_TIMEOUT_MS,
  });

  const claim = normalizeExtractedClaim(result.text);

  if (!claim || /NO_CHECKABLE_CLAIM/i.test(claim) || claim.length < 8) {
    throw new AnalyzeError("no_checkable_claim");
  }

  return claim;
}
