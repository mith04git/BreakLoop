import type { Metadata } from "next";
import { Activity } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = {
  title: "Explainable Insights",
  description:
    "Personalized physiological baselines, anomaly guards, and transparent vulnerability factors.",
};

export default function InsightsPage() {
  return (
    <ModulePlaceholder
      title="Explainable Vulnerability Insights"
      description="Transparent statistical baselines combining physiological, behavioral, and contextual signals."
      phase="Phase 4"
      icon={Activity}
      plannedCapabilities={[
        "Personal rolling baseline for resting heart rate, HRV, and sleep",
        "Explicit confounder flags for workouts, stale syncs, and gaps",
        "Plain-language breakdown of every factor contributing to an alert",
        "Adaptive coping recommendations tuned by your intervention feedback",
      ]}
      guardrailNote="Vulnerability estimates use explainable heuristics to prompt timely self-care—never to clinically predict relapse or diagnose addiction."
      primaryActionHref="/wearable"
      primaryActionLabel="Inspect Wearable Sync"
    />
  );
}
