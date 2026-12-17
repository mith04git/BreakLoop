import type { Metadata } from "next";
import { Settings } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = {
  title: "Privacy & Settings",
  description:
    "Privacy preferences, consent audit log, data export, and account management.",
};

export default function SettingsPage() {
  return (
    <ModulePlaceholder
      title="Privacy, Security & Data Management"
      description="Control wearable permissions, Support Circle consent, and personal data exports."
      phase="Phase 5"
      icon={Settings}
      plannedCapabilities={[
        "Granular Health Connect & notification consent toggles",
        "Full JSON/CSV export of quit plans, check-ins, and wearable signals",
        "Audit log of Support Circle invitations, acknowledgments, and revocations",
        "Self-service account and DynamoDB record deletion",
      ]}
      guardrailNote="You retain ownership of your recovery history. Revoking wearable or Support Circle consent takes effect immediately."
      primaryActionHref="/dashboard"
      primaryActionLabel="Return to Dashboard"
    />
  );
}
