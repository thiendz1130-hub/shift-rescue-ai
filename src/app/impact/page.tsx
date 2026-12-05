import { ImpactDashboardWorkspace } from "@/components/ImpactDashboardWorkspace";
import { loadInitialImpactData } from "@/lib/server-loaders";

export const dynamic = "force-dynamic";

export default async function ImpactDashboardPage() {
  const initialTelemetry = await loadInitialImpactData("sample_demo");
  return <ImpactDashboardWorkspace initialTelemetry={initialTelemetry} />;
}
