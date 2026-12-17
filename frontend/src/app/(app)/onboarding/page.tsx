import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = {
  title: "Onboarding",
  description:
    "Smoking history intake and non-diagnostic nicotine dependence reflection.",
};

export default function OnboardingPage() {
  return (
    <ModulePlaceholder
      title="Onboarding & Dependence Reflection"
      description="Capture smoking baseline, daily routines, and personal motivations for quitting."
      phase="Phase 2"
      icon={Sparkles}
      plannedCapabilities={[
        "Smoking history & cigarettes-per-day baseline",
        "Fagerström-informed educational dependence reflection",
        "Primary trigger selection (stress, social, coffee, commute)",
        "Personalized quit path preference (target date or gradual taper)",
      ]}
      guardrailNote="Dependence reflection scores are educational self-assessments to tailor behavioral coping tools—never a medical diagnosis."
      primaryActionHref="/quit-plan"
      primaryActionLabel="Inspect Quit Plan route"
    />
  );
}
