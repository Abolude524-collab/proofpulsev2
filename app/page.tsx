import ProofPulseApp from "@/components/proofpulse-app";
import { getServerConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function Home() {
  const config = getServerConfig();

  return (
    <ProofPulseApp
      demoMode={!config.apiKey}
      model={config.model}
      searchProvider={config.searchProvider}
    />
  );
}
