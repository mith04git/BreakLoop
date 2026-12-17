import type { Metadata } from "next";
import { Users } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = {
  title: "Support Circle",
  description:
    "Consent-based trusted contacts, invitations, and outreach control.",
};

export default function SupportCirclePage() {
  return (
    <ModulePlaceholder
      title="Trusted Support Circle"
      description="Invite friends or family to back your quit journey with explicit consent and full user control."
      phase="Phase 5"
      icon={Users}
      plannedCapabilities={[
        "Invite trusted contacts with explicit opt-in acceptance",
        "Instant pause or permanent access revocation per contact",
        "Idempotent support requests with acknowledgment & cancellation",
        "EventBridge retry/escalation ladder with duplicate suppression",
      ]}
      guardrailNote="No trusted contact is ever notified without both your authorization and their prior invitation acceptance."
      primaryActionHref="/support-partner"
      primaryActionLabel="Preview Support Partner Portal"
    />
  );
}
