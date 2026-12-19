"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { AuthGuard } from "@/components/auth-guard";
import { CravingAnalyticsPanel } from "@/components/craving-analytics-panel";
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
import { formatShortTimestamp } from "@/lib/format";
import type {
  SimulationResult,
  SimulationScenarioId,
  SyntheticBenchmarkResult,
  VulnerabilityAssessment,
  VulnerabilityHistoryItem,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const SIMULATION_SCENARIOS: Array<{
  id: SimulationScenarioId;
  label: string;
}> = [
  { id: "normal_routine", label: "1. Normal routine" },
  { id: "exercise_elevation", label: "2. Exercise HR elevation" },
  { id: "festive_trigger", label: "3. Festive trigger" },
  { id: "stale_or_missing", label: "4. Stale / missing sensor" },
  { id: "elevated_confirmed_craving", label: "5. Elevated + craving" },
  { id: "dismissed_cooldown", label: "6. Dismissed + cooldown" },
];

function InsightsInner() {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<
    "vulnerability" | "cravings" | "simulator"
  >("vulnerability");

  // Assessment state
  const [mood, setMood] = React.useState("steady");
  const [stressLevel, setStressLevel] = React.useState(4);
  const [currentTrigger, setCurrentTrigger] = React.useState("");
  const [eventContext, setEventContext] = React.useState("");
  const [assessing, setAssessing] = React.useState(false);

  const [latestAssessmentId, setLatestAssessmentId] = React.useState<
    string | null
  >(null);
  const [assessment, setAssessment] =
    React.useState<VulnerabilityAssessment | null>(null);
  const [history, setHistory] = React.useState<VulnerabilityHistoryItem[]>([]);
  const [promptStats, setPromptStats] = React.useState({
    confirmed: 0,
    dismissed: 0,
  });
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [promptBanner, setPromptBanner] = React.useState<string | null>(null);
  const [submittingPrompt, setSubmittingPrompt] = React.useState(false);

  // Simulator & benchmark state
  const [simRunning, setSimRunning] = React.useState(false);
  const [simResult, setSimResult] = React.useState<SimulationResult | null>(
    null
  );
  const [benchmark, setBenchmark] =
    React.useState<SyntheticBenchmarkResult | null>(null);

  const loadHistory = React.useCallback(async () => {
    try {
      const histRes = await apiFetch<{
        assessments: VulnerabilityHistoryItem[];
        prompt_stats: { confirmed: number; dismissed: number };
      }>("/vulnerability/history");
      setHistory(histRes.assessments || []);
      setPromptStats(histRes.prompt_stats || { confirmed: 0, dismissed: 0 });
    } catch {
      // Handled by main fetch
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [assessRes, histRes] = await Promise.all([
          apiFetch<{
            assessment_id: string;
            assessment: VulnerabilityAssessment;
          }>("/vulnerability/assess", {
            method: "POST",
            body: JSON.stringify({ mood: "steady", stress_level: 4 }),
          }),
          apiFetch<{
            assessments: VulnerabilityHistoryItem[];
            prompt_stats: { confirmed: number; dismissed: number };
          }>("/vulnerability/history"),
        ]);
        if (!active) return;
        setLatestAssessmentId(assessRes.assessment_id);
        setAssessment(assessRes.assessment);
        setHistory(histRes.assessments || []);
        setPromptStats(histRes.prompt_stats || { confirmed: 0, dismissed: 0 });
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Could not evaluate explainable insights."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  async function handleRunAssessment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAssessing(true);
    setError(null);
    setPromptBanner(null);

    try {
      const res = await apiFetch<{
        assessment_id: string;
        assessment: VulnerabilityAssessment;
      }>("/vulnerability/assess", {
        method: "POST",
        body: JSON.stringify({
          mood: mood.trim() || null,
          stress_level: Number(stressLevel),
          current_trigger: currentTrigger.trim() || null,
          event_context: eventContext.trim() || null,
          include_simulated: false,
        }),
      });
      setLatestAssessmentId(res.assessment_id);
      setAssessment(res.assessment);
      await loadHistory();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not compute vulnerability assessment."
      );
    } finally {
      setAssessing(false);
    }
  }

  async function handlePromptOutcome(outcome: "confirmed" | "dismissed") {
    if (!latestAssessmentId) return;
    setSubmittingPrompt(true);
    setError(null);
    try {
      const res = await apiFetch<{
        open_craving_rescue: boolean;
        prefill?: {
          trigger: string;
          estimated_intensity: number;
          mood: string;
          event_context: string | null;
        };
        message: string;
      }>("/vulnerability/checkin-feedback", {
        method: "POST",
        body: JSON.stringify({
          assessment_id: latestAssessmentId,
          outcome,
          dismiss_reason:
            outcome === "dismissed" ? "Dismissed from insights" : "",
        }),
      });
      await loadHistory();

      if (res.open_craving_rescue && res.prefill) {
        const params = new URLSearchParams({
          trigger: res.prefill.trigger,
          intensity: String(res.prefill.estimated_intensity),
          mood: res.prefill.mood,
        });
        if (res.prefill.event_context) {
          params.set("event_context", res.prefill.event_context);
        }
        router.push(`/craving-rescue?${params.toString()}`);
        return;
      }

      setPromptBanner(res.message);
      setAssessment((prev) =>
        prev
          ? {
              ...prev,
              suggest_checkin: false,
              cooldown: {
                in_cooldown: true,
                cooldown_until: null,
                reason: res.message,
              },
            }
          : prev
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not record check-in feedback."
      );
    } finally {
      setSubmittingPrompt(false);
    }
  }

  async function handleRunScenario(scenarioId: SimulationScenarioId) {
    setSimRunning(true);
    setError(null);
    try {
      const [simRes, benchRes] = await Promise.all([
        apiFetch<SimulationResult>("/vulnerability/simulate", {
          method: "POST",
          body: JSON.stringify({ scenario_id: scenarioId }),
        }),
        benchmark
          ? Promise.resolve(benchmark)
          : apiFetch<SyntheticBenchmarkResult>("/vulnerability/benchmark"),
      ]);
      setSimResult(simRes);
      setBenchmark(benchRes);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not execute simulation scenario."
      );
    } finally {
      setSimRunning(false);
    }
  }

  const trendSeries = history
    .slice(0, 14)
    .reverse()
    .map((item) => ({
      time: formatShortTimestamp(item.evaluated_at),
      score: item.experimental_score,
    }));

  if (loading && !assessment) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-xl bg-muted" />
        <div className="h-56 w-full animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header + Tabs */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-card text-teal dark:text-mint">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
              Explainable Insights
            </h1>
            <p className="text-sm text-muted-foreground">
              Transparent physiological baselines, contextual vulnerability
              factors, and engineering simulations.
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Insights views"
          className="inline-flex flex-wrap rounded-xl border border-border bg-card p-1"
        >
          {(
            [
              { id: "vulnerability", label: "Vulnerability & Signals" },
              { id: "cravings", label: "Craving Patterns" },
              { id: "simulator", label: "Engineering Demo" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer",
                activeTab === tab.id
                  ? "bg-forest text-cream dark:bg-teal dark:text-ink"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </div>
      ) : null}

      {activeTab === "cravings" ? (
        <CravingAnalyticsPanel />
      ) : activeTab === "simulator" ? (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-300/70 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200">
            <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>Isolated Engineering Demonstration:</strong> Running any
              scenario below executes in memory and{" "}
              <strong>never writes to your real wearable records or baseline</strong>
              .
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Select a demonstration scenario
              </CardTitle>
              <CardDescription>
                Verify how BreakLoop handles exercise, stale readings, festive
                context, confirmed cravings, and cooldowns.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {SIMULATION_SCENARIOS.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant={
                    simResult?.scenario_id === item.id ? "default" : "outline"
                  }
                  size="sm"
                  disabled={simRunning}
                  onClick={() => handleRunScenario(item.id)}
                >
                  {item.label}
                </Button>
              ))}
            </CardContent>
          </Card>

          {simResult ? (
            <Card className="border-teal/40">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="teal">
                    SIMULATION · Real baseline untouched
                  </Badge>
                  <span className="font-mono text-xs text-muted-foreground">
                    Freshness: {simResult.assessment.signal_freshness} ·
                    Completeness:{" "}
                    {simResult.assessment.data_completeness.percentage}%
                  </span>
                </div>
                <CardTitle className="text-lg">
                  {simResult.scenario_title} — Experimental Score:{" "}
                  <span className="font-mono">
                    {simResult.assessment.experimental_score}/100
                  </span>{" "}
                  ({simResult.assessment.level})
                </CardTitle>
                <CardDescription>
                  {simResult.assessment.human_explanation}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Contributing factors
                  </p>
                  {simResult.assessment.contributing_factors.map((f) => (
                    <div
                      key={f.factor}
                      className="rounded-xl border border-border bg-background/60 p-3 text-xs"
                    >
                      <div className="flex justify-between font-semibold">
                        <span>{f.label}</span>
                        <span className="font-mono">
                          {f.contribution_points}% share
                        </span>
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        {f.explanation}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Excluded signals & next action
                  </p>
                  <div className="rounded-xl border border-border bg-background/60 p-3 text-xs">
                    <p className="font-semibold text-foreground">
                      Suggested action:{" "}
                      {simResult.assessment.suggested_next_action}
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      {simResult.assessment.suggested_next_action_text}
                    </p>
                  </div>
                  <ul className="space-y-1.5 text-xs text-muted-foreground">
                    {simResult.assessment.excluded_factors.map((ex) => (
                      <li
                        key={ex}
                        className="rounded-lg border border-border/70 px-3 py-2"
                      >
                        {ex}
                      </li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {benchmark ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    Synthetic Engineering Benchmark (Not Clinical Validation)
                  </CardTitle>
                  <Badge variant="outline">
                    {benchmark.total_scenarios} labelled synthetic scenarios
                  </Badge>
                </div>
                <CardDescription>
                  Compares BreakLoop&apos;s personalized MAD + context engine
                  against a naive static `HR &gt; 95 bpm` rule.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-border bg-background/60 p-4">
                  <p className="text-xs text-muted-foreground">
                    Naive HR &gt; 95 bpm threshold
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold">
                    {Math.round(
                      benchmark.naive_threshold_hr_gt_95.accuracy * 100
                    )}
                    % accuracy
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    False positives:{" "}
                    {benchmark.naive_threshold_hr_gt_95.false_positives} · False
                    negatives:{" "}
                    {benchmark.naive_threshold_hr_gt_95.false_negatives}
                  </p>
                </div>
                <div className="rounded-2xl border border-teal/40 bg-mint/20 p-4 dark:bg-mint/10">
                  <p className="text-xs text-forest dark:text-mint">
                    BreakLoop Explainable Engine
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-forest dark:text-mint">
                    {Math.round(
                      benchmark.breakloop_explainable_engine.accuracy * 100
                    )}
                    % accuracy
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    False positives:{" "}
                    {benchmark.breakloop_explainable_engine.false_positives} ·
                    False negatives:{" "}
                    {benchmark.breakloop_explainable_engine.false_negatives}
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Adaptive Check-In Suggestion Banner */}
          {assessment?.suggest_checkin ? (
            <Card className="border-teal bg-secondary/45">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2 text-forest dark:text-mint">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                  <CardTitle className="text-base">
                    Are you experiencing a craving right now?
                  </CardTitle>
                </div>
                <CardDescription className="text-foreground/90">
                  {assessment.suggested_next_action_text} BreakLoop never
                  automatically messages anyone else from sensor readings.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  disabled={submittingPrompt}
                  onClick={() => handlePromptOutcome("confirmed")}
                >
                  Yes, open Craving Rescue
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={submittingPrompt}
                  onClick={() => handlePromptOutcome("dismissed")}
                >
                  No, I&apos;m okay (pause prompts)
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {promptBanner ? (
            <div className="flex items-center gap-2 rounded-2xl border border-teal/40 bg-mint/25 px-4 py-3 text-xs text-forest dark:bg-mint/15 dark:text-mint">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {promptBanner}
            </div>
          ) : null}

          {/* Assessment Controls + Score Summary */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="text-base">
                  Current context check
                </CardTitle>
                <CardDescription>
                  Combines your wearable baseline with current mood, stress,
                  triggers, and social context.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleRunAssessment} className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="ins-mood">Current mood</Label>
                      <select
                        id="ins-mood"
                        value={mood}
                        onChange={(e) => setMood(e.target.value)}
                        className="flex h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                      >
                        <option value="steady">Steady</option>
                        <option value="stressed">Stressed</option>
                        <option value="restless">Restless</option>
                        <option value="social">Social</option>
                        <option value="tired">Tired</option>
                        <option value="bored">Bored</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ins-stress">
                        Stress ({stressLevel}/10)
                      </Label>
                      <input
                        id="ins-stress"
                        type="range"
                        min={1}
                        max={10}
                        value={stressLevel}
                        onChange={(e) => setStressLevel(Number(e.target.value))}
                        className="mt-2 w-full accent-teal"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ins-trigger">
                      Active trigger (optional)
                    </Label>
                    <Input
                      id="ins-trigger"
                      placeholder="e.g., Work stress, Social gatherings"
                      value={currentTrigger}
                      onChange={(e) => setCurrentTrigger(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ins-event">
                      Social / festive event (optional)
                    </Label>
                    <select
                      id="ins-event"
                      value={eventContext}
                      onChange={(e) => setEventContext(e.target.value)}
                      className="flex h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    >
                      <option value="">None</option>
                      <option value="christmas_party">Christmas party</option>
                      <option value="new_year_celebration">
                        New Year celebration
                      </option>
                      <option value="winter_wedding">Winter wedding</option>
                    </select>
                  </div>

                  <Button type="submit" className="w-full" disabled={assessing}>
                    {assessing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Evaluating...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-4 w-4" />
                        Evaluate explainable insights
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {assessment ? (
              <Card className="lg:col-span-7">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge
                      variant={
                        assessment.level === "elevated"
                          ? "teal"
                          : assessment.level === "moderate"
                            ? "mint"
                            : "outline"
                      }
                    >
                      Experimental score: {assessment.experimental_score}/100 (
                      {assessment.level})
                    </Badge>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <Badge variant="outline">
                        Completeness: {assessment.data_completeness.percentage}% (
                        {assessment.data_completeness.label})
                      </Badge>
                      <Badge variant="outline">
                        Freshness: {assessment.signal_freshness}
                      </Badge>
                    </div>
                  </div>
                  <CardTitle className="mt-2 text-lg">
                    {assessment.human_explanation}
                  </CardTitle>
                  <CardDescription>
                    {assessment.suggested_next_action_text}
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Active score breakdown
                    </p>
                    {assessment.contributing_factors.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No active factors available yet.
                      </p>
                    ) : (
                      assessment.contributing_factors.map((f) => (
                        <div
                          key={f.factor}
                          className="rounded-xl border border-border bg-background/60 p-3 text-xs"
                        >
                          <div className="flex justify-between font-semibold">
                            <span>{f.label}</span>
                            <span className="font-mono">
                              {f.contribution_points}% share
                            </span>
                          </div>
                          <p className="mt-1 text-muted-foreground">
                            {f.explanation}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Excluded or missing signals
                    </p>
                    <ul className="space-y-1.5 text-xs text-muted-foreground">
                      {assessment.excluded_factors.map((item) => (
                        <li
                          key={item}
                          className="rounded-xl border border-border/70 bg-background/50 px-3 py-2"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </div>

          {/* Vulnerability Trends & Prompt History */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="text-base">
                  Vulnerability score trend
                </CardTitle>
                <CardDescription>
                  Experimental contextual scores across recent evaluations.
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64 w-full">
                {trendSeries.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={trendSeries}
                      margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="score"
                        name="Experimental score"
                        stroke="#0D9488"
                        fill="#A7F3D0"
                        fillOpacity={0.35}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-border text-xs text-muted-foreground">
                    Run evaluations above to build your trend timeline.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">
                    Check-in prompt history
                  </CardTitle>
                  <div className="flex gap-1.5 text-[11px]">
                    <Badge variant="mint">
                      {promptStats.confirmed} confirmed
                    </Badge>
                    <Badge variant="outline">
                      {promptStats.dismissed} dismissed
                    </Badge>
                  </div>
                </div>
                <CardDescription>
                  Tracks whether suggested check-ins matched your actual
                  experience.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {history.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No assessment history recorded yet.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {history.slice(0, 6).map((item) => (
                      <li
                        key={item.assessment_id}
                        className="flex items-center justify-between rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-mono font-semibold">
                            {item.experimental_score}/100
                          </span>{" "}
                          <span className="text-muted-foreground">
                            · {formatShortTimestamp(item.evaluated_at)}
                          </span>
                        </div>
                        <Badge
                          variant={
                            item.prompt_outcome === "confirmed"
                              ? "mint"
                              : "outline"
                          }
                        >
                          {item.prompt_outcome || "No prompt"}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl border border-border bg-card/70 px-4 py-3 text-xs text-muted-foreground">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
            <span>
              <strong className="text-foreground">Responsible AI notice:</strong>{" "}
              {assessment?.notice ||
                "Experimental vulnerability estimates are non-clinical and never establish cravings from heart rate alone."}
            </span>
          </div>

          <SafetyNotice
            title="Non-clinical wellness boundary"
            message="BreakLoop never predicts clinical relapse, diagnoses cardiovascular conditions, or notifies third parties based on wearable readings."
          />
        </div>
      )}
    </div>
  );
}

export function InsightsDashboard() {
  return (
    <AuthGuard moduleName="Explainable Insights">
      {() => <InsightsInner />}
    </AuthGuard>
  );
}
