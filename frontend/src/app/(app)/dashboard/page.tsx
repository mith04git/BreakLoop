import type { Metadata } from "next";
import { RecoveryDashboard } from "@/components/recovery-dashboard";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Smoke-free streaks, cigarettes avoided, savings tracker, and craving analytics.",
};

export default function DashboardPage() {
  return <RecoveryDashboard />;
}
