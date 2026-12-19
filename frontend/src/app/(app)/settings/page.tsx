import type { Metadata } from "next";
import { SettingsDashboard } from "@/components/settings-dashboard";

export const metadata: Metadata = {
  title: "Privacy & Settings",
  description:
    "Wearable permissions, Support Circle consent, contact revocation, and recovery history deletion.",
};

export default function SettingsPage() {
  return <SettingsDashboard />;
}
