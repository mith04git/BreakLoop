import * as React from "react";
import type { Metadata } from "next";
import { SupportPartnerPortal } from "@/components/support-partner-portal";

export const metadata: Metadata = {
  title: "Support Partner Portal",
  description:
    "Consent-based response portal for trusted Support Circle contacts.",
};

export default function SupportPartnerPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-12">
          <div className="h-56 animate-pulse rounded-2xl bg-muted" />
        </div>
      }
    >
      <SupportPartnerPortal />
    </React.Suspense>
  );
}
