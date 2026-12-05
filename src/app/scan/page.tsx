import { VisionRescueWorkspace } from "@/components/VisionRescueWorkspace";
import { loadInitialBundlesData } from "@/lib/server-loaders";

export const dynamic = "force-dynamic";

export default async function VisionRescuePage() {
  const initialBundles = await loadInitialBundlesData("sample_demo");
  return <VisionRescueWorkspace initialBundles={initialBundles} />;
}
