import type { Metadata } from "next";
import { OnboardingFlow } from "@/components/onboarding-flow";

export const metadata: Metadata = {
  title: "Onboarding",
  description:
    "Smoking history intake and non-diagnostic nicotine dependence reflection.",
};

export default function OnboardingPage() {
  return <OnboardingFlow />;
}
