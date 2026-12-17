import type { Metadata } from "next";
import { BookOpen } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = {
  title: "Cessation Resources",
  description:
    "Verified quitlines, evidence-informed educational guides, and professional support.",
};

export default function ResourcesPage() {
  return (
    <ModulePlaceholder
      title="Professional Cessation Resources"
      description="Access verified quitlines, clinical counseling directories, and evidence-informed guides."
      phase="Phase 5"
      icon={BookOpen}
      plannedCapabilities={[
        "Verified regional & national tobacco quitline directories",
        "Evidence-informed overview of behavioral & medical cessation options",
        "Questions to prepare before speaking with a licensed clinician",
        "Direct links to confidential counseling services",
      ]}
      guardrailNote="BreakLoop provides educational materials only and does not prescribe nicotine replacement therapy or cessation medications."
      primaryActionHref="/dashboard"
      primaryActionLabel="Return to Dashboard"
    />
  );
}
