import type { Metadata } from "next";
import { Compass } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = {
  title: "Quit Plan",
  description:
    "Personalized smoking cessation roadmap, milestones, and trigger strategies.",
};

export default function QuitPlanPage() {
  return (
    <ModulePlaceholder
      title="Personalized Quit Plan"
      description="Structured cessation milestones, trigger countermeasures, and recovery preferences."
      phase="Phase 2"
      icon={Compass}
      plannedCapabilities={[
        "Quit date and step-down or cold-turkey goal configuration",
        "If-then coping rules mapped to your top smoking triggers",
        "Weekly recovery milestones and non-judgmental plan adjustments",
        "DynamoDB persistence with server-side Pydantic validation",
      ]}
      guardrailNote="BreakLoop does not prescribe cessation medications or replace clinician advice. Explore /resources for NRT education and professional quitlines."
      primaryActionHref="/craving-rescue"
      primaryActionLabel="Explore Craving Rescue"
    />
  );
}
