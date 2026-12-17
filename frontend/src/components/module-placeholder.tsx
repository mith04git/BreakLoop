import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SafetyNotice } from "@/components/safety-notice";

interface ModulePlaceholderProps {
  title: string;
  description: string;
  phase: string;
  icon: LucideIcon;
  plannedCapabilities: string[];
  guardrailNote: string;
  primaryActionHref?: string;
  primaryActionLabel?: string;
}

export function ModulePlaceholder({
  title,
  description,
  phase,
  icon: Icon,
  plannedCapabilities,
  guardrailNote,
  primaryActionHref = "/dashboard",
  primaryActionLabel = "Return to Dashboard",
}: ModulePlaceholderProps) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-card text-teal dark:text-mint">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-serif text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {title}
              </h1>
              <Badge variant="mint">
                <Clock className="h-3 w-3" aria-hidden="true" />
                Scheduled · {phase}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground sm:text-base">
              {description}
            </p>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Module architecture ready — awaiting {phase} implementation
          </CardTitle>
          <CardDescription>
            In Phase 1, BreakLoop establishes the navigation, design system, and
            non-clinical guardrails without displaying fabricated metrics or
            simulated API responses.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div>
            <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Planned scope for {phase}
            </h2>
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {plannedCapabilities.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-background/60 px-3.5 py-2.5 text-sm text-foreground"
                >
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button asChild variant="outline" size="sm">
              <Link href={primaryActionHref}>
                {primaryActionLabel}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/">Back to landing page</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <SafetyNotice title="Module guardrail" message={guardrailNote} />
    </div>
  );
}
