"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  HeartHandshake,
  LifeBuoy,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ApiClientError, apiFetch } from "@/lib/auth-client";
import {
  createInitialWarmupStream,
  generateNextSyntheticTick,
  STREAM_SCENARIOS,
  type LiveStreamScenario,
  type StreamRecordDraft,
} from "@/lib/sensor-stream";
import type {
  StreamVulnerabilityResponse,
  SupportCircleHandoffStatus,
  VulnerabilityAssessment,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface PromptHistoryEntry {
  prompt_outcome: "confirmed" | "dismissed";
  prompt_feedback_at: string;
}

const MAX_STREAM_POINTS = 30;

export function LiveSensorSimulator() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [scenario, setScenario] =
    React.useState<LiveStreamScenario>("normal_resting");
  const [intervalSeconds, setIntervalSeconds] = React.useState<2 | 3 | 4 | 5>(
    3
  );
  const [running, setRunning] = React.useState(false);

  const [streamPoints, setStreamPoints] = React.useState<StreamRecordDraft[]>(
    () => createInitialWarmupStream()
  );
  const [promptHistory, setPromptHistory] = React.useState<
    PromptHistoryEntry[]
  >([]);
  const [assessment, setAssessment] =
    React.useState<VulnerabilityAssessment | null>(null);
  const [evaluating, setEvaluating] = React.useState(false);
  const [streamError, setStreamError] = React.useState<string | null>(null);

  const [authorizeSupportCircle, setAuthorizeSupportCircle] =
    React.useState(false);
  const [confirmingCraving, setConfirmingCraving] = React.useState(false);
  const [supportHandoff, setSupportHandoff] =
    React.useState<SupportCircleHandoffStatus | null>(null);
  const [confirmedPrefillUrl, setConfirmedPrefillUrl] = React.useState<
    string | null
  >(null);
  const [dismissNotice, setDismissNotice] = React.useState<string | null>(null);

  const tickCounterRef = React.useRef(0);
  const streamPointsRef = React.useRef<StreamRecordDraft[]>(streamPoints);
  const promptHistoryRef = React.useRef<PromptHistoryEntry[]>(promptHistory);

  React.useEffect(() => {
    streamPointsRef.current = streamPoints;
  }, [streamPoints]);

  React.useEffect(() => {
    promptHistoryRef.current = promptHistory;
  }, [promptHistory]);

  const evaluateStreamWithBackend = React.useCallback(
    async (
      records: StreamRecordDraft[],
      activeScenario: LiveStreamScenario,
      history: PromptHistoryEntry[]
    ) => {
      const cfg = STREAM_SCENARIOS[activeScenario];
      setEvaluating(true);
      setStreamError(null);
      try {
        const res = await apiFetch<StreamVulnerabilityResponse>(
          "/vulnerability/assess-stream",
          {
            method: "POST",
            body: JSON.stringify({
              records: records.map((r) => ({
                source_record_id: r.source_record_id,
                recorded_at: r.recorded_at,
                heart_rate_bpm: r.heart_rate_bpm,
                steps: r.steps,
                sleep_minutes: r.sleep_minutes,
                in_exercise: r.in_exercise,
                exercise_label: r.exercise_label,
                source_app: r.source_app,
                provenance: "simulated_dev",
              })),
              mood: cfg.mood,
              stress_level: cfg.stressLevel,
              current_trigger: cfg.trigger,
              event_context: cfg.eventContext,
              prompt_history: history,
            }),
          }
        );
        setAssessment(res.assessment);
      } catch (err) {
        setStreamError(
          err instanceof ApiClientError
            ? err.message
            : "Could not evaluate synthetic stream against backend."
        );
      } finally {
        setEvaluating(false);
      }
    },
    []
  );

  const stepStreamOnce = React.useCallback(
    async (activeScenario: LiveStreamScenario) => {
      tickCounterRef.current += 1;
      const current = streamPointsRef.current;
      const previousHr =
        current.length > 0 ? current[current.length - 1].heart_rate_bpm : null;
      const nextTick = generateNextSyntheticTick(
        activeScenario,
        tickCounterRef.current,
        previousHr
      );
      const nextPoints = [...current, nextTick].slice(-MAX_STREAM_POINTS);
      setStreamPoints(nextPoints);
      await evaluateStreamWithBackend(
        nextPoints,
        activeScenario,
        promptHistoryRef.current
      );
    },
    [evaluateStreamWithBackend]
  );

  React.useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      void stepStreamOnce(scenario);
    }, intervalSeconds * 1000);
    return () => window.clearInterval(id);
  }, [running, intervalSeconds, scenario, stepStreamOnce]);

  function handleStart() {
    setDismissNotice(null);
    setConfirmedPrefillUrl(null);
    setSupportHandoff(null);
    setRunning(true);
    void stepStreamOnce(scenario);
  }

  function handlePause() {
    setRunning(false);
  }

  function handleReset() {
    setRunning(false);
    tickCounterRef.current = 0;
    const fresh = createInitialWarmupStream();
    setStreamPoints(fresh);
    setPromptHistory([]);
    setAssessment(null);
    setStreamError(null);
    setConfirmedPrefillUrl(null);
    setSupportHandoff(null);
    setDismissNotice(null);
  }

  function handleScenarioChange(nextScenario: LiveStreamScenario) {
    setScenario(nextScenario);
    setDismissNotice(null);
    if (running) {
      void stepStreamOnce(nextScenario);
    }
  }

  async function handleConfirmCraving() {
    const cfg = STREAM_SCENARIOS[scenario];
    setConfirmingCraving(true);
    setStreamError(null);

    const updatedHistory: PromptHistoryEntry[] = [
      {
        prompt_outcome: "confirmed",
        prompt_feedback_at: new Date().toISOString(),
      },
      ...promptHistoryRef.current,
    ];
    setPromptHistory(updatedHistory);

    try {
      const res = await apiFetch<StreamVulnerabilityResponse>(
        "/vulnerability/assess-stream",
        {
          method: "POST",
          body: JSON.stringify({
            records: streamPointsRef.current.map((r) => ({
              source_record_id: r.source_record_id,
              recorded_at: r.recorded_at,
              heart_rate_bpm: r.heart_rate_bpm,
              steps: r.steps,
              sleep_minutes: r.sleep_minutes,
              in_exercise: r.in_exercise,
              exercise_label: r.exercise_label,
              source_app: r.source_app,
              provenance: "simulated_dev",
            })),
            mood: cfg.mood,
            stress_level: cfg.stressLevel,
            current_trigger: cfg.trigger,
            event_context: cfg.eventContext,
            prompt_history: updatedHistory,
            confirm_craving: true,
            authorize_support_circle: authorizeSupportCircle,
          }),
        }
      );

      setAssessment(res.assessment);
      setSupportHandoff(res.support_handoff || null);

      const prefill = res.craving_rescue?.prefill;
      if (prefill) {
        const params = new URLSearchParams({
          trigger: prefill.trigger,
          intensity: String(prefill.estimated_intensity),
          mood: prefill.mood,
        });
        if (prefill.event_context) {
          params.set("event_context", prefill.event_context);
        }
        const rescueUrl = `/craving-rescue?${params.toString()}`;
        setConfirmedPrefillUrl(rescueUrl);
        setRunning(false);
        if (!authorizeSupportCircle) {
          router.push(rescueUrl);
        }
      }
    } catch (err) {
      setStreamError(
        err instanceof ApiClientError
          ? err.message
          : "Could not confirm craving check-in."
      );
    } finally {
      setConfirmingCraving(false);
    }
  }

  async function handleDismissPrompt() {
    const updatedHistory: PromptHistoryEntry[] = [
      {
        prompt_outcome: "dismissed",
        prompt_feedback_at: new Date().toISOString(),
      },
      ...promptHistoryRef.current,
    ];
    setPromptHistory(updatedHistory);
    setDismissNotice(
      "Prompt dismissed. Backend cooldown is now active and will suppress repeat check-in prompts."
    );
    await evaluateStreamWithBackend(
      streamPointsRef.current,
      scenario,
      updatedHistory
    );
  }

  const latestPoint = streamPoints[streamPoints.length - 1];
  const scenarioCfg = STREAM_SCENARIOS[scenario];
  const chartData = streamPoints.map((pt) => ({
    time: pt.display_time,
    hr: pt.heart_rate_bpm,
    inExercise: pt.in_exercise,
  }));

  return (
    <Card className="border-amber-400/60 bg-card">
      <CardHeader className="border-b border-border bg-amber-50/65 pb-4 dark:bg-amber-950/25">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="border-amber-500/60 bg-amber-100 text-amber-950 dark:bg-amber-900/40 dark:text-amber-200"
              >
                <FlaskConical className="h-3 w-3" aria-hidden="true" />
                SIMULATION MODE · Synthetic Stream
              </Badge>
              {running ? (
                <Badge variant="mint" className="font-mono text-[11px]">
                  <Radio
                    className={cn(
                      "h-3 w-3",
                      !prefersReducedMotion && "animate-pulse"
                    )}
                    aria-hidden="true"
                  />
                  Live every {intervalSeconds}s
                </Badge>
              ) : (
                <Badge variant="outline" className="font-mono text-[11px]">
                  Paused
                </Badge>
              )}
            </div>
            <CardTitle className="text-lg">
              Real-Time Synthetic Sensor Stream & Vulnerability Engine
            </CardTitle>
            <CardDescription className="text-amber-950/80 dark:text-amber-200/80">
              Generates synthetic readings every 2–5 seconds and feeds them into
              BreakLoop&apos;s real rolling-median/MAD baseline and vulnerability
              engine. These readings do{" "}
              <strong>not</strong> come from a physical smartwatch and never
              modify your real user baseline.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!running ? (
              <Button type="button" size="sm" onClick={handleStart}>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Start stream
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handlePause}
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Pause
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReset}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {/* Scenario & Cadence Controls */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-9">
            <Label>Synthetic scenario</Label>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {(Object.keys(STREAM_SCENARIOS) as LiveStreamScenario[]).map(
                (key) => {
                  const item = STREAM_SCENARIOS[key];
                  const active = scenario === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleScenarioChange(key)}
                      aria-pressed={active}
                      className={cn(
                        "rounded-xl border p-3 text-left text-xs transition-colors cursor-pointer",
                        active
                          ? "border-forest bg-forest text-cream dark:border-teal dark:bg-teal dark:text-ink"
                          : "border-border bg-background/70 text-foreground hover:border-teal/50"
                      )}
                    >
                      <p className="font-semibold">{item.label}</p>
                      <p
                        className={cn(
                          "mt-0.5 line-clamp-2 text-[11px]",
                          active ? "opacity-85" : "text-muted-foreground"
                        )}
                      >
                        {item.minHr}–{item.maxHr} bpm
                      </p>
                    </button>
                  );
                }
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {scenarioCfg.description}
            </p>
          </div>

          <div className="space-y-2 lg:col-span-3">
            <Label htmlFor="sim-cadence">Stream interval</Label>
            <select
              id="sim-cadence"
              value={intervalSeconds}
              onChange={(e) =>
                setIntervalSeconds(Number(e.target.value) as 2 | 3 | 4 | 5)
              }
              className="flex h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
            >
              <option value={2}>Every 2 seconds</option>
              <option value={3}>Every 3 seconds</option>
              <option value={4}>Every 4 seconds</option>
              <option value={5}>Every 5 seconds</option>
            </select>
            <p className="font-mono text-[11px] text-muted-foreground">
              Latest synthetic HR: {latestPoint?.heart_rate_bpm ?? "—"} bpm
            </p>
          </div>
        </div>

        {streamError ? (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
          >
            {streamError}
          </div>
        ) : null}

        {/* Animated Live Heart Rate Chart + Live Backend Readout */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-border bg-background/60 p-4 lg:col-span-7">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">
                Live synthetic HR stream ({streamPoints.length} points ·{" "}
                <span className="font-mono">simulated_dev</span>)
              </p>
              {assessment?.baseline_summary?.rolling_median_hr ? (
                <Badge variant="outline" className="font-mono text-[11px]">
                  Resting median{" "}
                  {assessment.baseline_summary.rolling_median_hr} bpm · MAD ±
                  {assessment.baseline_summary.mad_hr ?? 0}
                </Badge>
              ) : null}
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                  <YAxis domain={[55, 160]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  {assessment?.baseline_summary?.rolling_median_hr ? (
                    <ReferenceLine
                      y={assessment.baseline_summary.rolling_median_hr}
                      stroke="#0D9488"
                      strokeDasharray="4 4"
                    />
                  ) : null}
                  <Line
                    type="monotone"
                    dataKey="hr"
                    name="Synthetic HR (bpm)"
                    stroke="#0D9488"
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={350}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-3 rounded-2xl border border-border bg-background/60 p-4 lg:col-span-5">
            {assessment ? (
              <>
                <div className="space-y-2">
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
                      Backend score: {assessment.experimental_score}/100 (
                      {assessment.level})
                    </Badge>
                    <Badge variant="outline" className="text-[11px]">
                      {assessment.signal_freshness}
                    </Badge>
                  </div>
                  <p className="text-xs font-medium text-foreground">
                    {assessment.human_explanation}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {assessment.suggested_next_action_text}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Real backend factor output
                  </p>
                  {assessment.contributing_factors.slice(0, 3).map((f) => (
                    <div
                      key={f.factor}
                      className="flex items-center justify-between rounded-lg border border-border/70 bg-card px-2.5 py-1.5 text-[11px]"
                    >
                      <span>{f.label}</span>
                      <span className="font-mono">
                        {f.contribution_points}%
                      </span>
                    </div>
                  ))}
                  {assessment.excluded_factors
                    .filter((item) => item.toLowerCase().includes("exercise"))
                    .map((ex) => (
                      <div
                        key={ex}
                        className="rounded-lg border border-teal/35 bg-mint/20 px-2.5 py-1.5 text-[11px] text-forest dark:bg-mint/10 dark:text-mint"
                      >
                        {ex}
                      </div>
                    ))}
                </div>
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-center text-xs text-muted-foreground">
                <AlertTriangle className="mb-2 h-5 w-5 text-amber-600" />
                Press <strong>Start stream</strong> to stream synthetic sensor
                readings into the real Python baseline and vulnerability
                engines.
              </div>
            )}

            {evaluating ? (
              <p className="font-mono text-[11px] text-muted-foreground">
                Evaluating tick via /api/v1/vulnerability/assess-stream...
              </p>
            ) : null}
          </div>
        </div>

        {/* Adaptive Check-In Suggestion from Real Engine */}
        {assessment?.suggest_checkin ? (
          <div className="space-y-3 rounded-2xl border border-teal bg-secondary/45 p-4">
            <div className="flex items-center gap-2 text-forest dark:text-mint">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <p className="text-sm font-semibold">
                Are you experiencing a craving right now?
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              Triggered by real backend vulnerability evaluation (score{" "}
              {assessment.experimental_score}/100). BreakLoop never contacts
              anyone automatically without your explicit confirmation.
            </p>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={authorizeSupportCircle}
                onChange={(e) => setAuthorizeSupportCircle(e.target.checked)}
                className="h-4 w-4 accent-teal"
              />
              <span>
                Also send a user-authorized Support Circle request (requires an
                accepted contact)
              </span>
            </label>

            <div className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                size="sm"
                disabled={confirmingCraving}
                onClick={handleConfirmCraving}
              >
                <LifeBuoy className="h-3.5 w-3.5" aria-hidden="true" />
                Yes, confirm craving & open Craving Rescue
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDismissPrompt}
              >
                No, dismiss (start cooldown)
              </Button>
            </div>
          </div>
        ) : null}

        {dismissNotice ? (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-background/70 px-3.5 py-2.5 text-xs text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-teal" />
            {dismissNotice}
          </div>
        ) : null}

        {confirmedPrefillUrl ? (
          <div className="space-y-3 rounded-2xl border border-teal/50 bg-mint/20 p-4 text-xs dark:bg-mint/10">
            <p className="font-semibold text-forest dark:text-mint">
              Craving confirmed — Craving Rescue context prepared
            </p>
            {supportHandoff ? (
              <div className="flex items-start gap-2 rounded-xl border border-teal/35 bg-card p-3 text-foreground">
                <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
                <div className="space-y-1">
                  <p>
                    <strong>
                      Support Circle ({supportHandoff.status}
                      {supportHandoff.is_simulated ? " · simulated outbox" : ""}
                      ):
                    </strong>{" "}
                    {supportHandoff.message}
                  </p>
                </div>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href={confirmedPrefillUrl} prefetch={false}>
                  Continue to Craving Rescue
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/support-circle" prefetch={false}>View Support Circle</Link>
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
