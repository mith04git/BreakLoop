import type { Metadata } from "next";
import { CalendarHeart } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = {
  title: "Festive Shield",
  description:
    "Social celebration protection for Christmas parties, New Year, and winter weddings.",
};

export default function FestiveShieldPage() {
  return (
    <ModulePlaceholder
      title="Festive Shield"
      description="Stay smoke-free during Christmas parties, New Year celebrations, and winter weddings."
      phase="Phase 4"
      icon={CalendarHeart}
      plannedCapabilities={[
        "Pre-event intention card & smoke-free boundary script",
        "Amazon EventBridge scheduled discreet check-in nudges",
        "One-tap pocket exit cue & rapid Craving Rescue shortcut",
        "Optional pre-armed Support Partner standby window",
      ]}
      guardrailNote="Festive Shield is designed to keep you socially connected at celebrations without feeling isolated or judged."
      primaryActionHref="/support-circle"
      primaryActionLabel="Manage Support Circle"
    />
  );
}
