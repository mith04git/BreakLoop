import type { Metadata } from "next";
import { LifeBuoy } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = {
  title: "Craving Rescue",
  description:
    "Immediate evidence-informed coping strategies and urge-surfing tools.",
};

export default function CravingRescuePage() {
  return (
    <ModulePlaceholder
      title="Craving Rescue"
      description="Fast, low-friction interventions designed to help you ride out an acute urge."
      phase="Phase 3"
      icon={LifeBuoy}
      plannedCapabilities={[
        "Guided 4-4-6 paced breathing timer",
        "3-minute urge surfing wave visualizer",
        "Evidence-informed 4Ds checklist (Delay, Deep breathe, Drink water, Distract)",
        "Feedback capture (helped / neutral / didn't help) for adaptive ranking",
      ]}
      guardrailNote="Behavioral rescue tools support immediate self-regulation and can escalate to your opted-in Support Circle if you request human help."
      primaryActionHref="/support-circle"
      primaryActionLabel="View Support Circle"
    />
  );
}
