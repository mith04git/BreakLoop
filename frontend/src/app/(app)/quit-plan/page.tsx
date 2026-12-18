import type { Metadata } from "next";
import { QuitPlanManager } from "@/components/quit-plan-manager";

export const metadata: Metadata = {
  title: "Quit Plan",
  description:
    "Personalized smoking cessation roadmap, cost calculator, and compassionate setback reset.",
};

export default function QuitPlanPage() {
  return <QuitPlanManager />;
}
