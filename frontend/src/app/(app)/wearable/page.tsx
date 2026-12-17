import type { Metadata } from "next";
import { Watch } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = {
  title: "Wearable Sync",
  description:
    "boAt Storm and Android Health Connect wearable status and provenance.",
};

export default function WearablePage() {
  return (
    <ModulePlaceholder
      title="Wearable & Health Connect Sync"
      description="Manage Android Health Connect permissions and inspect wearable data quality."
      phase="Phase 3"
      icon={Watch}
      plannedCapabilities={[
        "Compatibility-gated boAt Storm sync via Android Health Connect",
        "Explicit provenance badges separating Real, Manual, and Simulated signals",
        "Missing-window, stale-sync, and exercise-session indicators",
        "Graceful manual check-in fallback when no compatible wearable is paired",
      ]}
      guardrailNote="Smartwatch heart rate, HRV, sleep, and step metrics are general physiological signals—never treated as direct evidence of nicotine cravings."
      primaryActionHref="/insights"
      primaryActionLabel="View Explainable Insights"
    />
  );
}
