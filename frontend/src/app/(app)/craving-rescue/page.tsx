import type { Metadata } from "next";
import { CravingRescueWorkspace } from "@/components/craving-rescue-workspace";

export const metadata: Metadata = {
  title: "Craving Rescue",
  description:
    "Interactive coping activities, adaptive recommendations, and craving intelligence.",
};

export default function CravingRescuePage() {
  return <CravingRescueWorkspace />;
}
