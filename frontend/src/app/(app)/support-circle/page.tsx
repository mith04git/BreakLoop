import type { Metadata } from "next";
import { SupportCircleDashboard } from "@/components/support-circle-dashboard";

export const metadata: Metadata = {
  title: "Support Circle",
  description:
    "Consent-based trusted contacts, invitations, support requests, and audit history.",
};

export default function SupportCirclePage() {
  return <SupportCircleDashboard />;
}
