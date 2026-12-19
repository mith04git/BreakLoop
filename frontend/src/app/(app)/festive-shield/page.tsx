import type { Metadata } from "next";
import { FestiveShieldDashboard } from "@/components/festive-shield-dashboard";

export const metadata: Metadata = {
  title: "Festive Shield",
  description:
    "Social event protection for Christmas parties, New Year celebrations, and winter weddings.",
};

export default function FestiveShieldPage() {
  return <FestiveShieldDashboard />;
}
