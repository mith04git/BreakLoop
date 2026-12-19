import type { Metadata } from "next";
import { WearableDashboard } from "@/components/wearable-dashboard";

export const metadata: Metadata = {
  title: "Wearable Sync",
  description:
    "Android Health Connect import, manual sensor entry, personal MAD baseline, and provenance controls.",
};

export default function WearablePage() {
  return <WearableDashboard />;
}
