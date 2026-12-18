"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { AuthGuard } from "@/components/auth-guard";
import { SafetyNotice } from "@/components/safety-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiClientError, apiFetch } from "@/lib/auth-client";
import {
  calculateFinancialProjections,
  formatBandLabel,
  formatCurrency,
  previewDependenceScore,
} from "@/lib/format";
import type {
  AuthSession,
  CurrencyCode,
  DependenceReflectionResult,
  FagerstromResponses,
  MostDifficultCigarette,
  OnboardingPayload,
  OnboardingResponse,
  QuitStrategy,
  TimeToFirstCigarette,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const TRIGGER_OPTIONS = [
  "Morning coffee",
  "Work stress",
  "After meals",
  "Social gatherings",
  "Commuting",
  "Boredom",
  "Late evening unwind",
];

const MOTIVATION_OPTIONS = [
  "Breathing easier",
  "Protecting long-term health",
  "Saving money",
  "Being present for loved ones",
  "Freedom from daily cravings",
  "Better sleep & energy",
];

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function OnboardingForm({ session }: { session: AuthSession }) {
  const [loadingInitial, setLoadingInitial] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [displayName, setDisplayName] = React.useState(
    session.displayName || session.email.split("@")[0]
  );
  const [yearsSmoked, setYearsSmoked] = React.useState(5);
  const [cigarettesPerDay, setCigarettesPerDay] = React.useState(10);
  const [packSize, setPackSize] = React.useState(20);
  const [packCost, setPackCost] = React.useState(340);
  const [currency, setCurrency] = React.useState<CurrencyCode>("INR");
  const [pastQuitAttempts, setPastQuitAttempts] = React.useState(1);

  const [fagerstrom, setFagerstrom] = React.useState<FagerstromResponses>({
    time_to_first_cigarette: "6_to_30",
    difficult_in_forbidden_places: false,
    most_difficult_cigarette: "first_morning",
    more_in_first_hours: false,
    smoke_when_ill_in_bed: false,
  });

  const [primaryTriggers, setPrimaryTriggers] = React.useState<string[]>([
    "Morning coffee",
    "Work stress",
  ]);
  const [motivations, setMotivations] = React.useState<string[]>([
    "Breathing easier",
    "Saving money",
  ]);
  const [quitStrategy, setQuitStrategy] =
    React.useState<QuitStrategy>("cold_turkey");
  const [quitDate, setQuitDate] = React.useState(todayIsoDate);
  const [targetCpd, setTargetCpd] = React.useState(0);

  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [savedResult, setSavedResult] =
    React.useState<DependenceReflectionResult | null>(null);

  React.useEffect(() => {
    let active = true;
    async function loadExisting() {
      setLoadingInitial(true);
      setLoadError(null);
      try {
        const data = await apiFetch<OnboardingResponse>("/onboarding");
        if (!active) return;
        if (data.profile) {
          setDisplayName(data.profile.display_name);
          setYearsSmoked(data.profile.years_smoked);
          setCigarettesPerDay(data.profile.cigarettes_per_day);
          setPackSize(data.profile.pack_size);
          setPackCost(data.profile.pack_cost);
          setCurrency(data.profile.currency);
          setPastQuitAttempts(data.profile.past_quit_attempts);
          setFagerstrom(data.profile.fagerstrom);
          if (data.profile.dependence_reflection) {
            setSavedResult(data.profile.dependence_reflection);
          }
        }
        if (data.quit_plan) {
          setPrimaryTriggers(data.quit_plan.primary_triggers);
          setMotivations(data.quit_plan.motivations);
          setQuitStrategy(data.quit_plan.quit_strategy);
          setQuitDate(data.quit_plan.quit_date);
          setTargetCpd(data.quit_plan.target_cpd);
        }
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof ApiClientError
            ? err.message
            : "Could not load onboarding data."
        );
      } finally {
        if (active) setLoadingInitial(false);
      }
    }
    loadExisting();
    return () => {
      active = false;
    };
  }, []);

  function toggleSelection(
    item: string,
    current: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) {
    if (current.includes(item)) {
      if (current.length <= 1) return;
      setter(current.filter((entry) => entry !== item));
    } else if (current.length < 10) {
      setter([...current, item]);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setSubmitting(true);

    const payload: OnboardingPayload = {
      display_name: displayName.trim(),
      years_smoked: Number(yearsSmoked),
      cigarettes_per_day: Number(cigarettesPerDay),
      pack_size: Number(packSize),
      pack_cost: Number(packCost),
      currency,
      past_quit_attempts: Number(pastQuitAttempts),
      fagerstrom,
      primary_triggers: primaryTriggers,
      motivations,
      quit_strategy: quitStrategy,
      quit_date: quitDate,
      target_cpd: quitStrategy === "cold_turkey" ? 0 : Number(targetCpd),
    };

    try {
      const res = await apiFetch<OnboardingResponse>("/onboarding", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      if (res.dependence_reflection) {
        setSavedResult(res.dependence_reflection);
      }
    } catch (err) {
      setSubmitError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to save onboarding details."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const reflectionPreview = previewDependenceScore(
    fagerstrom,
    Number(cigarettesPerDay) || 1
  );
  const projection = calculateFinancialProjections(
    Number(cigarettesPerDay) || 0,
    Number(packSize) || 20,
    Number(packCost) || 0
  );

  if (loadingInitial) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-xl bg-muted" />
        <div className="h-64 w-full animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-card text-teal dark:text-mint">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
              Onboarding & Dependence Reflection
            </h1>
            <p className="text-sm text-muted-foreground">
              Map your smoking history and personal cues to build a realistic
              quit plan.
            </p>
          </div>
        </div>
        <Badge variant="mint">Non-diagnostic educational intake</Badge>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          {loadError}
        </div>
      ) : null}

      {savedResult ? (
        <Card className="border-teal/40 bg-secondary/40">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-forest dark:text-mint">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <CardTitle className="text-base">
                  Onboarding saved · Educational reflection score:{" "}
                  <span className="font-mono">
                    {savedResult.score}/{savedResult.max_score}
                  </span>
                </CardTitle>
              </div>
              <Badge variant="teal">{formatBandLabel(savedResult.band)}</Badge>
            </div>
            <CardDescription className="text-foreground/90">
              {savedResult.summary}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Projected yearly savings at baseline:{" "}
              <span className="font-semibold text-foreground">
                {formatCurrency(projection.yearly_cost, currency)}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href="/dashboard">
                  Open Recovery Dashboard
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/quit-plan">Fine-tune Quit Plan</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Smoking History & Cost Baseline */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              1. Smoking history & financial baseline
            </CardTitle>
            <CardDescription>
              Used strictly to compute your personal cigarettes-avoided and
              money-saved metrics.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="onb-name">Display name</Label>
              <Input
                id="onb-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onb-cpd">Cigarettes per day (typical)</Label>
              <Input
                id="onb-cpd"
                type="number"
                min={1}
                max={100}
                value={cigarettesPerDay}
                onChange={(e) => setCigarettesPerDay(Number(e.target.value))}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onb-years">Years smoking</Label>
              <Input
                id="onb-years"
                type="number"
                min={0}
                max={80}
                value={yearsSmoked}
                onChange={(e) => setYearsSmoked(Number(e.target.value))}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onb-pack-size">Cigarettes per pack</Label>
              <Input
                id="onb-pack-size"
                type="number"
                min={1}
                max={50}
                value={packSize}
                onChange={(e) => setPackSize(Number(e.target.value))}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onb-pack-cost">Price per pack</Label>
              <Input
                id="onb-pack-cost"
                type="number"
                min={1}
                max={10000}
                step="0.5"
                value={packCost}
                onChange={(e) => setPackCost(Number(e.target.value))}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onb-currency">Currency</Label>
              <select
                id="onb-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="flex h-10 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <Label htmlFor="onb-attempts">Past quit attempts</Label>
              <Input
                id="onb-attempts"
                type="number"
                min={0}
                max={100}
                className="max-w-xs"
                value={pastQuitAttempts}
                onChange={(e) => setPastQuitAttempts(Number(e.target.value))}
              />
            </div>
          </CardContent>
        </Card>

        {/* 2. Fagerström-informed Educational Reflection */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">
                2. Fagerström-informed dependence reflection
              </CardTitle>
              <Badge variant="outline" className="font-mono text-xs">
                Preview: {reflectionPreview.score}/10 ·{" "}
                {formatBandLabel(reflectionPreview.band)}
              </Badge>
            </div>
            <CardDescription>
              Six brief questions to help tailor coping strategies. This is an
              educational self-reflection—not a clinical diagnosis.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="ftnd-first">
                How soon after waking do you usually smoke your first cigarette?
              </Label>
              <select
                id="ftnd-first"
                value={fagerstrom.time_to_first_cigarette}
                onChange={(e) =>
                  setFagerstrom((prev) => ({
                    ...prev,
                    time_to_first_cigarette: e.target
                      .value as TimeToFirstCigarette,
                  }))
                }
                className="flex h-10 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="within_5">Within 5 minutes</option>
                <option value="6_to_30">6 to 30 minutes</option>
                <option value="31_to_60">31 to 60 minutes</option>
                <option value="after_60">After 60 minutes</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ftnd-hardest">
                Which cigarette would you find most difficult to give up?
              </Label>
              <select
                id="ftnd-hardest"
                value={fagerstrom.most_difficult_cigarette}
                onChange={(e) =>
                  setFagerstrom((prev) => ({
                    ...prev,
                    most_difficult_cigarette: e.target
                      .value as MostDifficultCigarette,
                  }))
                }
                className="flex h-10 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="first_morning">The first one in the morning</option>
                <option value="any_other">Any other cigarette during the day</option>
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  key: "difficult_in_forbidden_places" as const,
                  label: "Hard to refrain in smoke-free places?",
                },
                {
                  key: "more_in_first_hours" as const,
                  label: "Smoke more in the first waking hours?",
                },
                {
                  key: "smoke_when_ill_in_bed" as const,
                  label: "Smoke even when unwell in bed?",
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-background/60 p-3.5 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={fagerstrom[item.key]}
                    onChange={(e) =>
                      setFagerstrom((prev) => ({
                        ...prev,
                        [item.key]: e.target.checked,
                      }))
                    }
                    className="mt-1 h-4 w-4 accent-teal"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* 3. Triggers, Motivations & Quit Approach */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              3. Personal triggers, motivations & quit approach
            </CardTitle>
            <CardDescription>
              Select what prompts cravings most often and how you want to start.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label>Top triggers (select at least 1)</Label>
              <div className="flex flex-wrap gap-2">
                {TRIGGER_OPTIONS.map((trigger) => {
                  const selected = primaryTriggers.includes(trigger);
                  return (
                    <button
                      key={trigger}
                      type="button"
                      onClick={() =>
                        toggleSelection(
                          trigger,
                          primaryTriggers,
                          setPrimaryTriggers
                        )
                      }
                      aria-pressed={selected}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        selected
                          ? "border-forest bg-forest text-cream dark:border-teal dark:bg-teal dark:text-ink"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {trigger}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Personal reasons to quit (select at least 1)</Label>
              <div className="flex flex-wrap gap-2">
                {MOTIVATION_OPTIONS.map((reason) => {
                  const selected = motivations.includes(reason);
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() =>
                        toggleSelection(reason, motivations, setMotivations)
                      }
                      aria-pressed={selected}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        selected
                          ? "border-teal bg-mint/45 text-forest dark:bg-mint/20 dark:text-mint"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {reason}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="onb-strategy">Quit strategy</Label>
                <select
                  id="onb-strategy"
                  value={quitStrategy}
                  onChange={(e) => {
                    const next = e.target.value as QuitStrategy;
                    setQuitStrategy(next);
                    if (next === "cold_turkey") setTargetCpd(0);
                    else if (targetCpd === 0)
                      setTargetCpd(Math.max(1, Math.floor(cigarettesPerDay / 2)));
                  }}
                  className="flex h-10 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="cold_turkey">Quit completely (Quit Date)</option>
                  <option value="gradual_taper">Gradual step-down taper</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="onb-quit-date">Quit / start date</Label>
                <Input
                  id="onb-quit-date"
                  type="date"
                  value={quitDate}
                  onChange={(e) => setQuitDate(e.target.value)}
                  required
                />
              </div>

              {quitStrategy === "gradual_taper" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="onb-target-cpd">Current daily target</Label>
                  <Input
                    id="onb-target-cpd"
                    type="number"
                    min={0}
                    max={100}
                    value={targetCpd}
                    onChange={(e) => setTargetCpd(Number(e.target.value))}
                  />
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {submitError ? (
          <div
            role="alert"
            className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
          >
            {submitError}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground">
            Weekly baseline spend:{" "}
            <span className="font-semibold text-foreground">
              {formatCurrency(projection.weekly_cost, currency)}
            </span>{" "}
            · Monthly:{" "}
            <span className="font-semibold text-foreground">
              {formatCurrency(projection.monthly_cost, currency)}
            </span>
          </p>
          <Button type="submit" size="lg" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Saving plan...
              </>
            ) : (
              "Save onboarding & build quit plan"
            )}
          </Button>
        </div>
      </form>

      <SafetyNotice
        title="Educational reflection guardrail"
        message="BreakLoop uses Fagerstrom-informed questions solely to help organize behavioral strategies. It never diagnoses addiction or prescribes medications."
      />
    </div>
  );
}

export function OnboardingFlow() {
  return (
    <AuthGuard moduleName="Onboarding">
      {(session) => <OnboardingForm session={session} />}
    </AuthGuard>
  );
}
