"use client";

import * as React from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  CigaretteOff,
  Flame,
  Loader2,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wallet,
} from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { ApiClientError, apiFetch } from "@/lib/auth-client";
import {
  formatBandLabel,
  formatCurrency,
  formatShortTimestamp,
} from "@/lib/format";
import type {
  AuthSession,
  CheckInType,
  DashboardSummary,
} from "@/lib/types";
import { cn } from "@/lib/utils";

function DashboardContent({ session }: { session: AuthSession }) {
  const [summary, setSummary] = React.useState<DashboardSummary | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Check-in form state
  const [checkinType, setCheckinType] =
    React.useState<CheckInType>("craving_resisted");
  const [intensity, setIntensity] = React.useState(5);
  const [trigger, setTrigger] = React.useState("Work stress");
  const [mood, setMood] = React.useState("steady");
  const [note, setNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [submitFeedback, setSubmitFeedback] = React.useState<string | null>(
    null
  );
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const applyDashboardData = React.useCallback((data: DashboardSummary) => {
    setSummary(data);
    setError(null);
    if (data.active_plan?.primary_triggers?.length) {
      setTrigger((current) =>
        current === "Work stress"
          ? data.active_plan!.primary_triggers[0]
          : current
      );
    }
  }, []);

  const loadDashboard = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<DashboardSummary>("/dashboard");
      applyDashboardData(data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not load dashboard metrics."
      );
    } finally {
      setLoading(false);
    }
  }, [applyDashboardData]);

  React.useEffect(() => {
    let active = true;
    async function initialLoad() {
      try {
        const data = await apiFetch<DashboardSummary>("/dashboard");
        if (!active) return;
        applyDashboardData(data);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Could not load dashboard metrics."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    initialLoad();
    return () => {
      active = false;
    };
  }, [applyDashboardData]);

  async function handleLogCheckin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setSubmitFeedback(null);
    setSubmitError(null);

    try {
      const res = await apiFetch<{ encouragement: string }>("/check-ins", {
        method: "POST",
        body: JSON.stringify({
          checkin_type: checkinType,
          intensity: Number(intensity),
          trigger: trigger.trim() || "Daily routine",
          mood: mood.trim() || "steady",
          note: note.trim(),
        }),
      });
      setNote("");
      setSubmitFeedback(res.encouragement);
      await loadDashboard();
    } catch (err) {
      setSubmitError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save your check-in."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteCheckin(checkinId: string) {
    setDeletingId(checkinId);
    try {
      await apiFetch(`/check-ins/${checkinId}`, { method: "DELETE" });
      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not delete check-in."
      );
    } finally {
      setDeletingId(null);
    }
  }

  if (loading && !summary) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="h-9 w-64 animate-pulse rounded-xl bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-2xl bg-muted"
            />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 py-6">
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-5 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <p className="font-semibold">Unable to reach BreakLoop API</p>
          <p className="mt-1 opacity-90">{error}</p>
        </div>
        <Button type="button" variant="outline" onClick={loadDashboard}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </Button>
      </div>
    );
  }

  if (summary && !summary.has_quit_plan) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 py-6">
        <Card>
          <CardHeader className="space-y-3">
            <Badge variant="mint" className="w-fit">
              Welcome, {session.displayName || session.email}
            </Badge>
            <CardTitle className="font-serif text-2xl">
              Complete onboarding to activate your Recovery Dashboard
            </CardTitle>
            <CardDescription>
              BreakLoop calculates your smoke-free streak, cigarettes avoided,
              and savings directly from your personal baseline—never fabricated
              estimates.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/onboarding">
                Complete Onboarding
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>
        <SafetyNotice />
      </div>
    );
  }

  if (!summary) return null;

  const hasChartData = summary.daily_series.some(
    (day) => day.resisted > 0 || day.slipped > 0
  );
  const triggerSuggestions = summary.active_plan?.primary_triggers || [
    "Morning coffee",
    "Work stress",
    "After meals",
    "Social gatherings",
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
            Welcome back,{" "}
            {summary.profile?.display_name ||
              session.displayName ||
              session.email}
          </h1>
          <p className="text-sm text-muted-foreground">
            {summary.active_plan?.quit_strategy === "gradual_taper"
              ? `Gradual taper plan · Daily target: ${summary.active_plan.target_cpd} cigarettes`
              : `Quit date: ${summary.active_plan?.quit_date}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {summary.profile?.dependence_reflection ? (
            <Badge variant="outline">
              Reflection:{" "}
              {formatBandLabel(summary.profile.dependence_reflection.band)}
            </Badge>
          ) : null}
          <Button asChild variant="outline" size="sm">
            <Link href="/quit-plan">Adjust Quit Plan</Link>
          </Button>
        </div>
      </div>

      {/* 4 Recovery Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-xs font-medium">
              Smoke-free streak
            </CardDescription>
            <Flame className="h-4 w-4 text-teal dark:text-mint" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold text-foreground">
              {summary.streak_days}d {summary.streak_hours}h
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Since last smoke or quit start
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-xs font-medium">
              Cigarettes avoided
            </CardDescription>
            <CigaretteOff
              className="h-4 w-4 text-teal dark:text-mint"
              aria-hidden="true"
            />
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold text-foreground">
              {summary.cigarettes_avoided}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Based on {summary.active_plan?.baseline_cpd ?? 0}/day baseline
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-xs font-medium">
              Money saved
            </CardDescription>
            <Wallet className="h-4 w-4 text-teal dark:text-mint" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold text-forest dark:text-mint">
              {formatCurrency(summary.money_saved, summary.currency)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              From avoided cigarettes
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-xs font-medium">
              Cravings navigated
            </CardDescription>
            <ShieldCheck
              className="h-4 w-4 text-teal dark:text-mint"
              aria-hidden="true"
            />
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold text-foreground">
              {summary.total_resisted} resisted
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.avg_craving_intensity !== null
                ? `Avg intensity ${summary.avg_craving_intensity}/10 · ${summary.total_slips} slips`
                : "Log a check-in to track intensity"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Grid: Check-in Logger + 14-day Chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Log Check-in */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PlusCircle className="h-4 w-4 text-teal" aria-hidden="true" />
              Log a craving or check-in
            </CardTitle>
            <CardDescription>
              Every check-in builds awareness of your triggers without judgment.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogCheckin} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCheckinType("craving_resisted")}
                  aria-pressed={checkinType === "craving_resisted"}
                  className={cn(
                    "rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer",
                    checkinType === "craving_resisted"
                      ? "border-forest bg-forest text-cream dark:border-teal dark:bg-teal dark:text-ink"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  )}
                >
                  Craving resisted
                </button>
                <button
                  type="button"
                  onClick={() => setCheckinType("smoked")}
                  aria-pressed={checkinType === "smoked"}
                  className={cn(
                    "rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer",
                    checkinType === "smoked"
                      ? "border-teal bg-mint/45 text-forest dark:bg-mint/20 dark:text-mint"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  )}
                >
                  Logged a slip
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="ci-intensity">Craving intensity</Label>
                  <span className="font-mono text-xs font-semibold text-teal dark:text-mint">
                    {intensity}/10
                  </span>
                </div>
                <input
                  id="ci-intensity"
                  type="range"
                  min={1}
                  max={10}
                  value={intensity}
                  onChange={(e) => setIntensity(Number(e.target.value))}
                  className="w-full accent-teal"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ci-trigger">Trigger</Label>
                  <Input
                    id="ci-trigger"
                    list="trigger-suggestions"
                    value={trigger}
                    onChange={(e) => setTrigger(e.target.value)}
                    required
                  />
                  <datalist id="trigger-suggestions">
                    {triggerSuggestions.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ci-mood">Mood</Label>
                  <select
                    id="ci-mood"
                    value={mood}
                    onChange={(e) => setMood(e.target.value)}
                    className="flex h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="steady">Steady</option>
                    <option value="stressed">Stressed</option>
                    <option value="anxious">Restless</option>
                    <option value="social">Social</option>
                    <option value="tired">Tired</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ci-note">Note (optional)</Label>
                <Textarea
                  id="ci-note"
                  placeholder="What helped or what happened in this moment?"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="min-h-16"
                />
              </div>

              {submitError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                >
                  {submitError}
                </div>
              ) : null}

              {submitFeedback ? (
                <div className="rounded-xl border border-teal/40 bg-mint/25 px-3 py-2.5 text-xs text-forest dark:bg-mint/15 dark:text-mint">
                  {submitFeedback}
                </div>
              ) : null}

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    Saving check-in...
                  </>
                ) : (
                  "Save check-in"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* 14-Day Craving Analytics */}
        <Card className="flex flex-col justify-between lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">
                  14-day craving & check-in trend
                </CardTitle>
                <CardDescription>
                  Daily count of resisted cravings vs. logged slips.
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-[11px]">
                Manual entry provenance
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="h-72 w-full">
            {hasChartData ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.daily_series}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="resisted"
                    name="Resisted"
                    fill="#0D9488"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="slipped"
                    name="Slips"
                    fill="#94A3B8"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-background/50 p-6 text-center">
                <p className="text-sm font-medium text-foreground">
                  No check-ins recorded yet
                </p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  Log your first resisted craving or slip on the left to begin
                  building your real 14-day trigger timeline.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Check-in History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent check-ins</CardTitle>
          <CardDescription>
            Persisted history used to inform your quit plan and insights.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {summary.recent_checkins.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No check-ins logged yet.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {summary.recent_checkins.map((item) => (
                <li
                  key={item.checkin_id}
                  className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          item.checkin_type === "craving_resisted"
                            ? "mint"
                            : "outline"
                        }
                      >
                        {item.checkin_type === "craving_resisted"
                          ? "Craving resisted"
                          : "Slip logged"}
                      </Badge>
                      <span className="text-sm font-medium text-foreground">
                        {item.trigger}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        Intensity {item.intensity}/10 · {item.mood}
                      </span>
                    </div>
                    {item.note ? (
                      <p className="text-xs text-muted-foreground">
                        {item.note}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">
                      {formatShortTimestamp(item.occurred_at)}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete check-in ${item.checkin_id}`}
                      disabled={deletingId === item.checkin_id}
                      onClick={() => handleDeleteCheckin(item.checkin_id)}
                    >
                      {deletingId === item.checkin_id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      )}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <SafetyNotice message={summary.notice} />
    </div>
  );
}

export function RecoveryDashboard() {
  return (
    <AuthGuard moduleName="Recovery Dashboard">
      {(session) => <DashboardContent session={session} />}
    </AuthGuard>
  );
}
