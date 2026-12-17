import type { Metadata } from "next";
import { LayoutDashboard } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Smoke-free streaks, savings tracker, and craving analytics.",
};

export default function DashboardPage() {
  return (
    <ModulePlaceholder
      title="Recovery Dashboard"
      description="Track smoke-free time, cigarettes avoided, financial savings, and craving check-ins."
      phase="Phase 2"
      icon={LayoutDashboard}
      plannedCapabilities={[
        "Smoke-free streak and milestone timeline",
        "Money saved & cigarettes avoided calculation from your plan",
        "Daily craving & mood check-in charts powered by Recharts",
        "Compassionate slip-reset workflow without shaming language",
      ]}
      guardrailNote="Phase 1 shows no fabricated streak counts, fake savings, or simulated chart series. Real user metrics connect in Phase 2."
      primaryActionHref="/quit-plan"
      primaryActionLabel="Go to Quit Plan"
    />
  );
}
