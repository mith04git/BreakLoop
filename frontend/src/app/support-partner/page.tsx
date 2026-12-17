import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, HeartHandshake } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { SafetyNotice } from "@/components/safety-notice";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Support Partner Portal",
  description:
    "Consent-based response portal for trusted Support Circle contacts.",
};

export default function SupportPartnerPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-16 items-center justify-between border-b border-border px-4 sm:px-6">
        <BrandLogo href="/" />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button asChild variant="ghost" size="sm">
            <Link href="/">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Home
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-12">
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-teal dark:text-mint">
                <HeartHandshake className="h-5 w-5" aria-hidden="true" />
              </div>
              <Badge variant="mint">Scheduled · Phase 5</Badge>
            </div>
            <CardTitle className="font-serif text-2xl">
              Trusted Support Partner Portal
            </CardTitle>
            <CardDescription>
              Dedicated token-verified portal where opted-in friends or family
              can accept invitations, acknowledge support requests, or confirm
              they are stepping in to help.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                • Explicit opt-in consent acceptance before any notifications are
                delivered.
              </li>
              <li>
                • One-tap acknowledgment and status sync that halts unnecessary
                escalation retries.
              </li>
              <li>
                • Immediate invalidation if the primary user revokes contact
                access.
              </li>
            </ul>
            <Button asChild variant="outline" size="sm">
              <Link href="/support-circle">View Support Circle module</Link>
            </Button>
          </CardContent>
        </Card>

        <SafetyNotice
          title="Consent & privacy boundary"
          message="Support partners never receive raw smartwatch readings, medical claims, or unapproved alerts. All outreach is initiated or authorized by the BreakLoop user."
        />
      </main>
    </div>
  );
}
