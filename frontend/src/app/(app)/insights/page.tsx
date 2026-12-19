import type { Metadata } from "next";
import { InsightsDashboard } from "@/components/insights-dashboard";

export const metadata: Metadata = {
  title: "Explainable Insights",
  description:
    "Personalized physiological baselines, explainable vulnerability breakdown, and engineering simulator.",
};

export default function InsightsPage() {
  return <InsightsDashboard />;
}
