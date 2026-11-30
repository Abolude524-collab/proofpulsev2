import { DEFAULT_GEMMA_MODEL, SEARCH_PROVIDERS } from "@/lib/constants";
import type { SearchProviderName } from "@/lib/constants";

export type ServerConfig = {
  apiKey: string | null;
  model: string;
  searchProvider: SearchProviderName;
  searchApiKey: string | null;
  /** Opt-out switch for the server-side page check. On unless set to `off`. */
  verifySources: boolean;
};

export function getServerConfig(): ServerConfig {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || null;
  const model = process.env.GEMMA_MODEL?.trim() || DEFAULT_GEMMA_MODEL;

  const configured = (process.env.SEARCH_PROVIDER ?? "").trim().toLowerCase();
  const searchProvider = (SEARCH_PROVIDERS as readonly string[]).includes(
    configured,
  )
    ? (configured as SearchProviderName)
    : "gemini-grounding";

  return {
    apiKey,
    model,
    searchProvider,
    searchApiKey: process.env.SEARCH_API_KEY?.trim() || null,
    verifySources: (process.env.SOURCE_VERIFICATION ?? "").trim().toLowerCase() !== "off",
  };
}

export function isLiveConfigured(): boolean {
  return Boolean(getServerConfig().apiKey);
}
