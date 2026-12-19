import * as React from "react";
import type { Metadata } from "next";
import { CravingRescueWorkspace } from "@/components/craving-rescue-workspace";

export const metadata: Metadata = {
  title: "Craving Rescue",
  description:
    "Interactive coping activities, adaptive recommendations, and craving intelligence.",
};

export default function CravingRescuePage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="h-9 w-56 animate-pulse rounded-xl bg-muted" />
          <div className="h-64 w-full animate-pulse rounded-2xl bg-muted" />
        </div>
      }
    >
      <CravingRescueWorkspace />
    </React.Suspense>
  );
}
