"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  LifeBuoy,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AuthGuard } from "@/components/auth-guard";
import { ActivityRunner } from "@/components/craving-activities";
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
import { Textarea } from "@/components/ui/textarea";
import { ApiClientError, apiFetch } from "@/lib/auth-client";
import { formatShortTimestamp } from "@/lib/format";
import type {
  CravingSession,
  DashboardSummary,
  HelpfulnessRating,
  InterventionAttempt,
  RankedIntervention,
  RecommendationBundle,
  SupportCircleHandoffStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const QUICK_TRIGGERS = [
  "Work stress",
  "Morning coffee",
  "Social gatherings",
  "After meals",
  "Boredom",
  "Commuting",
];

const QUICK_MOODS = ["stressed", "restless", "social", "tired", "steady"];

type RescueStep = "intake" | "pick" | "active" | "feedback" | "done";

function createIdempotencyKey(attemptId: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${attemptId}-${crypto.randomUUID()}`;
  }
  return `${attemptId}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function CravingRescueInner() {
  const searchParams = useSearchParams();
  const prefilledTrigger = searchParams.get("trigger");
  const prefilledIntensity = searchParams.get("intensity");
  const prefilledMood = searchParams.get("mood");
  const prefilledEventContext = searchParams.get("event_context");

  const [activeTab, setActiveTab] = React.useState<"rescue" | "analytics">(
    "rescue"
  );
  const [analyticsRefresh, setAnalyticsRefresh] = React.useState(0);

  // Dashboard context (real motivations & triggers if onboarded)
  const [dashboardSummary, setDashboardSummary] =
    React.useState<DashboardSummary | null>(null);
  const [recentSessions, setRecentSessions] = React.useState<CravingSession[]>(
    []
  );

  // Step state
  const [step, setStep] = React.useState<RescueStep>("intake");

  // Intake form
  const parsedPrefillIntensity = Number(prefilledIntensity);
  const [intensity, setIntensity] = React.useState(
    !Number.isNaN(parsedPrefillIntensity) &&
      parsedPrefillIntensity >= 1 &&
      parsedPrefillIntensity <= 10
      ? parsedPrefillIntensity
      : 6
  );
  const [trigger, setTrigger] = React.useState(
    prefilledTrigger || "Work stress"
  );
  const [mood, setMood] = React.useState(prefilledMood || "stressed");
  const [notes, setNotes] = React.useState("");
  const [eventContext, setEventContext] = React.useState(
    prefilledEventContext || ""
  );
  const [startingSession, setStartingSession] = React.useState(false);
  const [sessionError, setSessionError] = React.useState<string | null>(null);

  // Active session & recommendation bundle
  const [session, setSession] = React.useState<CravingSession | null>(null);
  const [bundle, setBundle] = React.useState<RecommendationBundle | null>(null);
  const [selectedActivity, setSelectedActivity] =
    React.useState<RankedIntervention | null>(null);
  const [currentAttempt, setCurrentAttempt] =
    React.useState<InterventionAttempt | null>(null);
  const [lastDuration, setLastDuration] = React.useState(60);
  const [expandedWhyId, setExpandedWhyId] = React.useState<string | null>(null);

  // Feedback form
  const [postIntensity, setPostIntensity] = React.useState(4);
  const [helped, setHelped] = React.useState<HelpfulnessRating>("helped");
  const [smoked, setSmoked] = React.useState(false);
  const [wouldUseAgain, setWouldUseAgain] = React.useState(true);
  const [needsSupport, setNeedsSupport] = React.useState(false);
  const [feedbackIdempotencyKey, setFeedbackIdempotencyKey] = React.useState("");
  const [submittingFeedback, setSubmittingFeedback] = React.useState(false);
  const [feedbackError, setFeedbackError] = React.useState<string | null>(null);
  const [supportiveMessage, setSupportiveMessage] = React.useState<
    string | null
  >(null);
  const [supportHandoff, setSupportHandoff] =
    React.useState<SupportCircleHandoffStatus | null>(null);

  const loadContextAndSessions = React.useCallback(async () => {
    try {
      const [dashRes, sessRes] = await Promise.all([
        apiFetch<DashboardSummary>("/dashboard").catch(() => null),
        apiFetch<{ sessions: CravingSession[] }>("/craving-sessions"),
      ]);
      if (dashRes) {
        setDashboardSummary(dashRes);
        if (dashRes.active_plan?.primary_triggers?.length) {
          setTrigger((prev) =>
            prev === "Work stress"
              ? dashRes.active_plan!.primary_triggers[0]
              : prev
          );
        }
      }
      setRecentSessions(sessRes.sessions || []);
    } catch {
      // Non-blocking context fetch
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [dashRes, sessRes] = await Promise.all([
          apiFetch<DashboardSummary>("/dashboard").catch(() => null),
          apiFetch<{ sessions: CravingSession[] }>("/craving-sessions"),
        ]);
        if (!active) return;
        if (dashRes) {
          setDashboardSummary(dashRes);
          if (dashRes.active_plan?.primary_triggers?.length) {
            setTrigger(dashRes.active_plan.primary_triggers[0]);
          }
        }
        setRecentSessions(sessRes.sessions || []);
      } catch {
        // Handled cleanly on user interaction
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  async function handleStartSession(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStartingSession(true);
    setSessionError(null);
    setSupportiveMessage(null);
    setSupportHandoff(null);

    try {
      const res = await apiFetch<{
        session: CravingSession;
        recommendation_bundle: RecommendationBundle;
      }>("/craving-sessions", {
        method: "POST",
        body: JSON.stringify({
          intensity: Number(intensity),
          trigger: trigger.trim() || "Daily routine",
          mood: mood.trim() || "steady",
          notes: notes.trim(),
          session_context: {
            source_module: "craving_rescue",
            event_context: eventContext.trim() || null,
            preferred_categories: [],
          },
        }),
      });
      setSession(res.session);
      setBundle(res.recommendation_bundle);
      setPostIntensity(Math.max(1, Number(intensity) - 2));
      setStep("pick");
      setAnalyticsRefresh((n) => n + 1);
      await loadContextAndSessions();
    } catch (err) {
      setSessionError(
        err instanceof ApiClientError
          ? err.message
          : "Could not start craving rescue session."
      );
    } finally {
      setStartingSession(false);
    }
  }

  async function launchActivity(item: RankedIntervention) {
    if (!session) return;
    setSessionError(null);
    try {
      const res = await apiFetch<{ attempt: InterventionAttempt }>(
        "/interventions/attempts",
        {
          method: "POST",
          body: JSON.stringify({
            session_id: session.session_id,
            intervention_id: item.intervention_id,
            status: "started",
            duration_seconds: 0,
          }),
        }
      );
      setSelectedActivity(item);
      setCurrentAttempt(res.attempt);
      setFeedbackIdempotencyKey(createIdempotencyKey(res.attempt.attempt_id));
      setStep("active");
    } catch (err) {
      setSessionError(
        err instanceof ApiClientError
          ? err.message
          : "Could not start activity."
      );
    }
  }

  async function handleSkipOrSwitch(
    status: "skipped" | "cancelled",
    durationSeconds: number
  ) {
    if (currentAttempt) {
      try {
        await apiFetch(`/interventions/attempts/${currentAttempt.attempt_id}`, {
          method: "PATCH",
          body: JSON.stringify({
            status,
            duration_seconds: durationSeconds,
          }),
        });
      } catch {
        // Non-blocking status update
      }
    }
    if (session) {
      try {
        const refreshed = await apiFetch<RecommendationBundle>(
          "/interventions/recommend",
          {
            method: "POST",
            body: JSON.stringify({
              intensity: session.current_intensity,
              trigger: session.trigger,
              mood: session.mood,
              session_id: session.session_id,
              event_context: session.session_context?.event_context ?? null,
            }),
          }
        );
        setBundle(refreshed);
      } catch {
        // Keep current bundle
      }
    }
    setAnalyticsRefresh((n) => n + 1);
    setStep("pick");
  }

  function handleActivityComplete(durationSeconds: number) {
    setLastDuration(durationSeconds);
    setFeedbackError(null);
    setStep("feedback");
  }

  async function handleSubmitFeedback(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !currentAttempt) return;

    setSubmittingFeedback(true);
    setFeedbackError(null);

    try {
      const res = await apiFetch<{
        session: CravingSession;
        recommendation_bundle: RecommendationBundle;
        support_handoff: SupportCircleHandoffStatus | null;
        supportive_message: string;
      }>(`/craving-sessions/${session.session_id}/feedback`, {
        method: "POST",
        body: JSON.stringify({
          attempt_id: currentAttempt.attempt_id,
          idempotency_key:
            feedbackIdempotencyKey ||
            createIdempotencyKey(currentAttempt.attempt_id),
          post_intensity: Number(postIntensity),
          helped,
          smoked,
          would_use_again: wouldUseAgain,
          needs_additional_support: needsSupport,
          duration_seconds: lastDuration,
        }),
      });
      setSession(res.session);
      setBundle(res.recommendation_bundle);
      setSupportiveMessage(res.supportive_message);
      setSupportHandoff(res.support_handoff);
      setAnalyticsRefresh((n) => n + 1);
      await loadContextAndSessions();
      setStep("done");
    } catch (err) {
      setFeedbackError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save your feedback."
      );
    } finally {
      setSubmittingFeedback(false);
    }
  }

  function resetToNewSession() {
    setSession(null);
    setBundle(null);
    setSelectedActivity(null);
    setCurrentAttempt(null);
    setNotes("");
    setSupportiveMessage(null);
    setSupportHandoff(null);
    setStep("intake");
  }

  async function handleDeleteSession(sessionId: string) {
    try {
      await apiFetch(`/craving-sessions/${sessionId}`, { method: "DELETE" });
      await loadContextAndSessions();
      setAnalyticsRefresh((n) => n + 1);
    } catch (err) {
      setSessionError(
        err instanceof ApiClientError
          ? err.message
          : "Could not delete craving session."
      );
    }
  }

  const triggerChoices = Array.from(
    new Set([
      ...(dashboardSummary?.active_plan?.primary_triggers || []),
      ...QUICK_TRIGGERS,
    ])
  ).slice(0, 8);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header + Tab Switch */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-card text-teal dark:text-mint">
            <LifeBuoy className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
              Craving Rescue
            </h1>
            <p className="text-sm text-muted-foreground">
              Rapid urge support, adaptive activity recommendations, and craving
              intelligence.
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Craving Rescue views"
          className="inline-flex rounded-xl border border-border bg-card p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "rescue"}
            onClick={() => setActiveTab("rescue")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
              activeTab === "rescue"
                ? "bg-forest text-cream dark:bg-teal dark:text-ink"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <LifeBuoy className="h-3.5 w-3.5" aria-hidden="true" />
            Rescue Session
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "analytics"}
            onClick={() => setActiveTab("analytics")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
              activeTab === "analytics"
                ? "bg-forest text-cream dark:bg-teal dark:text-ink"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            Craving Intelligence
          </button>
        </div>
      </div>

      {activeTab === "analytics" ? (
        <CravingAnalyticsPanel refreshToken={analyticsRefresh} />
      ) : (
        <div className="space-y-6">
          {/* Progress steps indicator */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {[
              { id: "intake", label: "1. Check in" },
              { id: "pick", label: "2. Pick activity" },
              { id: "active", label: "3. Practice" },
              { id: "feedback", label: "4. Reflect" },
            ].map((item) => {
              const isCurrent =
                step === item.id || (step === "done" && item.id === "feedback");
              return (
                <Badge
                  key={item.id}
                  variant={isCurrent ? "mint" : "outline"}
                  className="text-[11px]"
                >
                  {item.label}
                </Badge>
              );
            })}
          </div>

          {sessionError ? (
            <div
              role="alert"
              className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
            >
              {sessionError}
            </div>
          ) : null}

          {/* STEP 1: Rapid Intake */}
          {step === "intake" ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  What is happening right now?
                </CardTitle>
                <CardDescription>
                  Share a quick snapshot so BreakLoop can recommend the
                  best-fitting coping activity for this moment.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleStartSession} className="space-y-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="cr-intensity">
                        Craving intensity (1–10)
                      </Label>
                      <span className="font-mono text-base font-semibold text-teal dark:text-mint">
                        {intensity}/10
                      </span>
                    </div>
                    <input
                      id="cr-intensity"
                      type="range"
                      min={1}
                      max={10}
                      value={intensity}
                      onChange={(e) => setIntensity(Number(e.target.value))}
                      className="w-full accent-teal"
                    />
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>Mild whisper (1)</span>
                      <span>Moderate urge (5)</span>
                      <span>Intense wave (10)</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="cr-trigger">Current trigger</Label>
                    <div className="flex flex-wrap gap-2">
                      {triggerChoices.map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => setTrigger(choice)}
                          aria-pressed={trigger === choice}
                          className={cn(
                            "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                            trigger === choice
                              ? "border-forest bg-forest text-cream dark:border-teal dark:bg-teal dark:text-ink"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {choice}
                        </button>
                      ))}
                    </div>
                    <Input
                      id="cr-trigger"
                      value={trigger}
                      onChange={(e) => setTrigger(e.target.value)}
                      placeholder="Or type a specific trigger..."
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="cr-mood">Current mood</Label>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_MOODS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMood(m)}
                          aria-pressed={mood === m}
                          className={cn(
                            "rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer",
                            mood === m
                              ? "border-teal bg-mint/45 text-forest dark:bg-mint/20 dark:text-mint"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="cr-notes">Optional note</Label>
                      <Textarea
                        id="cr-notes"
                        placeholder="Anything helpful to remember about this moment?"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="min-h-16"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="cr-context">
                        Social / event context (optional)
                      </Label>
                      <select
                        id="cr-context"
                        value={eventContext}
                        onChange={(e) => setEventContext(e.target.value)}
                        className="flex h-10 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <option value="">Everyday routine</option>
                        <option value="winter_party">
                          Party / social celebration
                        </option>
                        <option value="work_deadline">
                          High-pressure workday
                        </option>
                        <option value="travel_commute">Travel / commute</option>
                      </select>
                      <p className="text-[11px] text-muted-foreground">
                        Prepares context compatibility with Phase 4 Festive
                        Shield.
                      </p>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    size="lg"
                    className="w-full sm:w-auto"
                    disabled={startingSession}
                  >
                    {startingSession ? (
                      <>
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                        Finding best rescue activity...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        Get immediate rescue plan
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {/* STEP 2: Pick recommended or alternative activity */}
          {step === "pick" && bundle && session ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="mint">
                    Intensity {session.current_intensity}/10
                  </Badge>
                  <span className="font-semibold text-foreground">
                    {session.trigger}
                  </span>
                  <span className="text-muted-foreground capitalize">
                    · {session.mood}
                  </span>
                </div>
                <Badge variant="outline">
                  {bundle.cold_start
                    ? "Cold-start personalized prior"
                    : `Adaptive (${bundle.total_historical_attempts} past attempts)`}
                </Badge>
              </div>

              <div className="grid gap-4">
                {bundle.recommendations.map((item, idx) => {
                  const isTop = idx === 0;
                  const expanded = expandedWhyId === item.intervention_id;
                  return (
                    <Card
                      key={item.intervention_id}
                      className={cn(
                        isTop ? "border-teal/50 bg-secondary/25" : ""
                      )}
                    >
                      <CardHeader className="pb-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {isTop ? (
                                <Badge variant="teal">
                                  Top recommendation
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="font-mono">
                                  #{idx + 1}
                                </Badge>
                              )}
                              <span className="text-xs capitalize text-muted-foreground">
                                {item.category.replace("_", " ")} · ~
                                {Math.round(item.default_duration_seconds / 60)}{" "}
                                min
                              </span>
                            </div>
                            <CardTitle className="text-lg">
                              {item.title}
                            </CardTitle>
                            <CardDescription>
                              {item.short_description}
                            </CardDescription>
                          </div>

                          <Button
                            type="button"
                            variant={isTop ? "default" : "outline"}
                            onClick={() => launchActivity(item)}
                          >
                            Start activity
                          </Button>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-2.5 pt-0">
                        <div className="flex flex-wrap gap-1.5">
                          {item.reasons.map((reason) => (
                            <span
                              key={reason}
                              className="rounded-lg bg-muted px-2.5 py-1 text-[11px] text-foreground"
                            >
                              {reason}
                            </span>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedWhyId(
                              expanded ? null : item.intervention_id
                            )
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          {expanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                          Score breakdown ({item.score.toFixed(2)})
                        </button>

                        {expanded ? (
                          <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-background/60 p-3 font-mono text-[11px] text-muted-foreground sm:grid-cols-4">
                            <span>
                              Trigger: {item.score_breakdown.trigger_fit}
                            </span>
                            <span>
                              Intensity: {item.score_breakdown.intensity_fit}
                            </span>
                            <span>
                              Feedback:{" "}
                              {item.score_breakdown.feedback_helpfulness}
                            </span>
                            <span>
                              Delta: {item.score_breakdown.intensity_reduction}
                            </span>
                            <span>
                              Pref: {item.score_breakdown.preference_fit}
                            </span>
                            <span>
                              Recency:{" "}
                              {item.score_breakdown.recency_adjustment}
                            </span>
                            <span>
                              Explore: {item.score_breakdown.exploration_bonus}
                            </span>
                            <span>Past tries: {item.previous_attempts}</span>
                          </div>
                        ) : null}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              <div className="flex items-start gap-2.5 rounded-2xl border border-border bg-card/70 px-4 py-3 text-xs text-muted-foreground">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-teal"
                  aria-hidden="true"
                />
                <span>{bundle.notice}</span>
              </div>
            </div>
          ) : null}

          {/* STEP 3: Interactive Activity Runner */}
          {step === "active" && selectedActivity ? (
            <ActivityRunner
              intervention={selectedActivity}
              dashboardSummary={dashboardSummary}
              onComplete={handleActivityComplete}
              onSkip={(dur) => handleSkipOrSwitch("skipped", dur)}
              onChooseAnother={(dur) => handleSkipOrSwitch("cancelled", dur)}
            />
          ) : null}

          {/* STEP 4: Post-activity Feedback */}
          {step === "feedback" && selectedActivity ? (
            <Card>
              <CardHeader>
                <CardTitle className="font-serif text-2xl">
                  Quick check-in after {selectedActivity.title}
                </CardTitle>
                <CardDescription>
                  Your honest response updates future recommendations and
                  records this moment without judgment.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmitFeedback} className="space-y-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="fb-post">
                        How strong is your craving now?
                      </Label>
                      <span className="font-mono text-base font-semibold text-teal dark:text-mint">
                        {postIntensity}/10
                      </span>
                    </div>
                    <input
                      id="fb-post"
                      type="range"
                      min={1}
                      max={10}
                      value={postIntensity}
                      onChange={(e) => setPostIntensity(Number(e.target.value))}
                      className="w-full accent-teal"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Did this activity help?</Label>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {(
                        [
                          { value: "helped", label: "Yes, helped" },
                          { value: "somewhat", label: "Somewhat" },
                          { value: "did_not_help", label: "Not really" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setHelped(opt.value)}
                          aria-pressed={helped === opt.value}
                          className={cn(
                            "rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer",
                            helped === opt.value
                              ? "border-forest bg-forest text-cream dark:border-teal dark:bg-teal dark:text-ink"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Did you smoke?</Label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setSmoked(false)}
                        aria-pressed={smoked === false}
                        className={cn(
                          "rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer",
                          !smoked
                            ? "border-teal bg-mint/45 text-forest dark:bg-mint/20 dark:text-mint"
                            : "border-border bg-background text-muted-foreground"
                        )}
                      >
                        No, stayed smoke-free
                      </button>
                      <button
                        type="button"
                        onClick={() => setSmoked(true)}
                        aria-pressed={smoked === true}
                        className={cn(
                          "rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer",
                          smoked
                            ? "border-forest bg-forest text-cream dark:border-teal dark:bg-teal dark:text-ink"
                            : "border-border bg-background text-muted-foreground"
                        )}
                      >
                        Yes, I smoked
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background/60 p-3.5 text-xs">
                      <input
                        type="checkbox"
                        checked={wouldUseAgain}
                        onChange={(e) => setWouldUseAgain(e.target.checked)}
                        className="h-4 w-4 accent-teal"
                      />
                      <span>Would you use this activity again?</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background/60 p-3.5 text-xs">
                      <input
                        type="checkbox"
                        checked={needsSupport}
                        onChange={(e) => setNeedsSupport(e.target.checked)}
                        className="h-4 w-4 accent-teal"
                      />
                      <span>Do you need additional support right now?</span>
                    </label>
                  </div>

                  {feedbackError ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                    >
                      {feedbackError}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-3">
                    <Button type="submit" disabled={submittingFeedback}>
                      {submittingFeedback ? (
                        <>
                          <Loader2
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                          Saving reflection...
                        </>
                      ) : (
                        "Submit feedback"
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setStep("pick")}
                    >
                      Try another activity instead
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {/* STEP 5: Completed Session Summary */}
          {step === "done" ? (
            <Card className="border-teal/40 bg-secondary/30">
              <CardHeader>
                <div className="flex items-center gap-2 text-forest dark:text-mint">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  <CardTitle className="text-lg">
                    Session updated & saved
                  </CardTitle>
                </div>
                <CardDescription className="text-foreground/90">
                  {supportiveMessage}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {supportHandoff ? (
                  <div className="space-y-2 rounded-xl border border-teal/35 bg-card p-3.5 text-xs leading-relaxed text-foreground">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">
                        Support status: {supportHandoff.status}
                      </Badge>
                      {supportHandoff.request_id ? (
                        <span className="font-mono text-muted-foreground">
                          {supportHandoff.request_id}
                        </span>
                      ) : null}
                      {supportHandoff.is_simulated ? (
                        <Badge variant="outline">Simulated local outbox</Badge>
                      ) : null}
                    </div>
                    <p>{supportHandoff.message}</p>
                    <Button asChild variant="outline" size="sm">
                      <Link href="/support-circle">
                        Manage Support Request
                      </Link>
                    </Button>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2.5">
                  <Button type="button" onClick={() => setStep("pick")}>
                    Try another activity in this session
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setActiveTab("analytics")}
                  >
                    View Craving Intelligence
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={resetToNewSession}
                  >
                    Start a new session
                  </Button>
                  <Button asChild variant="ghost">
                    <Link href="/resources">Cessation Resources</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {/* Recent Craving Sessions */}
          {recentSessions.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Recent craving rescue sessions
                </CardTitle>
                <CardDescription>
                  Synced with your Recovery Dashboard without double counting.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y divide-border">
                  {recentSessions.slice(0, 8).map((item) => (
                    <li
                      key={item.session_id}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              item.smoked === false ? "mint" : "outline"
                            }
                          >
                            {item.smoked === false
                              ? "Managed smoke-free"
                              : item.smoked === true
                                ? "Slip logged"
                                : "In progress"}
                          </Badge>
                          <span className="text-sm font-medium">
                            {item.trigger}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {item.initial_intensity} → {item.current_intensity}/10
                          </span>
                        </div>
                        {item.notes ? (
                          <p className="text-xs text-muted-foreground">
                            {item.notes}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs text-muted-foreground">
                          {formatShortTimestamp(item.started_at)}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete session ${item.session_id}`}
                          onClick={() => handleDeleteSession(item.session_id)}
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <SafetyNotice />
        </div>
      )}
    </div>
  );
}

export function CravingRescueWorkspace() {
  return (
    <AuthGuard moduleName="Craving Rescue">
      {() => <CravingRescueInner />}
    </AuthGuard>
  );
}
