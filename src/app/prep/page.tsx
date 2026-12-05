import { ShiftPrepWorkspace } from "@/components/ShiftPrepWorkspace";
import { loadInitialPrepData } from "@/lib/server-loaders";

export const dynamic = "force-dynamic";

export default async function PrepPage() {
  const initialData = await loadInitialPrepData("sample_demo");
  return <ShiftPrepWorkspace initialData={initialData} />;
}
