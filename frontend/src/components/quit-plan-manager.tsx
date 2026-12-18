"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Compass,
  HeartHandshake,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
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
  calculateFinancialProjections,
  formatCurrency,
  formatShortTimestamp,
} from "@/lib/format";
import type {
  CurrencyCode,
  IfThenRule,
  QuitPlan,
  QuitStrategy,
} from "@/lib/types";

interface QuitPlanApiResponse {
  quit_plan: QuitPlan;
  supportive_message?: string;
}

function QuitPlanEditor() {
  const [loading, setLoading] = React.useState(true);
  const [missingPlan, setMissingPlan] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [strategy, setStrategy] = React.useState<QuitStrategy>("cold_turkey");
  const [quitDate, setQuitDate] = React.useState("");
  const [baselineCpd, setBaselineCpd] = React.useState(10);
  const [packSize, setPackSize] = React.useState(20);
  const [packCost, setPackCost] = React.useState(340);
  const [currency, setCurrency] = React.useState<CurrencyCode>("INR");
  const [targetCpd, setTargetCpd] = React.useState(0);
  const [triggersText, setTriggersText] = React.useState("");
  const [motivationsText, setMotivationsText] = React.useState("");
  const [rules, setRules] = React.useState<IfThenRule[]>([]);
  const [setbackCount, setSetbackCount] = React.useState(0);
  const [streakAnchor, setStreakAnchor] = React.useState("");

  const [saving, setSaving] = React.useState(false);
  const [saveMessage, setSaveMessage] = React.useState<string | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  // Setback reset state
  const [setbackTrigger, setSetbackTrigger] = React.useState("Social gatherings");
  const [setbackNote, setSetbackNote] = React.useState("");
  const [resetTimer, setResetTimer] = React.useState(true);
  const [adjustedTarget, setAdjustedTarget] = React.useState<string>("");
  const [resetting, setResetting] = React.useState(false);
  const [resetResponse, setResetResponse] = React.useState<string | null>(null);
  const [resetError, setResetError] = React.useState<string | null>(null);

  const hydratePlan = React.useCallback((plan: QuitPlan) => {
    setStrategy(plan.quit_strategy);
    setQuitDate(plan.quit_date);
    setBaselineCpd(plan.baseline_cpd);
    setPackSize(plan.pack_size);
    setPackCost(plan.pack_cost);
    setCurrency(plan.currency);
    setTargetCpd(plan.target_cpd);
    setTriggersText(plan.primary_triggers.join(", "));
    setMotivationsText(plan.motivations.join(", "));
    setRules(plan.if_then_rules || []);
    setSetbackCount(plan.setback_count || 0);
    setStreakAnchor(plan.active_streak_started_at);
  }, []);

  React.useEffect(() => {
    let active = true;
    async function loadPlan() {
      setLoading(true);
      setLoadError(null);
      setMissingPlan(false);
      try {
        const data = await apiFetch<QuitPlanApiResponse>("/quit-plan");
        if (!active) return;
        hydratePlan(data.quit_plan);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiClientError && err.status === 404) {
          setMissingPlan(true);
        } else {
          setLoadError(
            err instanceof ApiClientError
              ? err.message
              : "Could not load your quit plan."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadPlan();
    return () => {
      active = false;
    };
  }, [hydratePlan]);

  async function handleSavePlan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);

    const primaryTriggers = triggersText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const motivations = motivationsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await apiFetch<QuitPlanApiResponse>("/quit-plan", {
        method: "PUT",
        body: JSON.stringify({
          quit_strategy: strategy,
          quit_date: quitDate,
          baseline_cpd: Number(baselineCpd),
          pack_size: Number(packSize),
          pack_cost: Number(packCost),
          currency,
          target_cpd: strategy === "cold_turkey" ? 0 : Number(targetCpd),
          primary_triggers: primaryTriggers,
          motivations,
          if_then_rules: rules.filter(
            (r) => r.trigger.trim() && r.action.trim()
          ),
        }),
      });
      hydratePlan(res.quit_plan);
      setSaveMessage("Your quit plan and coping rules have been saved.");
    } catch (err) {
      setSaveError(
        err instanceof ApiClientError
          ? err.message
          : "Could not update your quit plan."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSetbackReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResetting(true);
    setResetResponse(null);
    setResetError(null);
    try {
      const res = await apiFetch<QuitPlanApiResponse>(
        "/quit-plan/setback-reset",
        {
          method: "POST",
          body: JSON.stringify({
            trigger: setbackTrigger.trim() || "Unexpected stress",
            reflection_note: setbackNote.trim(),
            reset_streak_timer: resetTimer,
            adjusted_target_cpd:
              adjustedTarget.trim() === "" ? null : Number(adjustedTarget),
          }),
        }
      );
      hydratePlan(res.quit_plan);
      setSetbackNote("");
      setResetResponse(
        res.supportive_message ||
          "Logged gently. Your next smoke-free hour begins now."
      );
    } catch (err) {
      setResetError(
        err instanceof ApiClientError
          ? err.message
          : "Could not process setback check-in."
      );
    } finally {
      setResetting(false);
    }
  }

  function addRule() {
    if (rules.length >= 10) return;
    setRules((prev) => [...prev, { trigger: "", action: "" }]);
  }

  function updateRule(index: number, field: keyof IfThenRule, value: string) {
    setRules((prev) =>
      prev.map((rule, idx) => (idx === index ? { ...rule, [field]: value } : rule))
    );
  }

  function removeRule(index: number) {
    setRules((prev) => prev.filter((_, idx) => idx !== index));
  }

  const projections = calculateFinancialProjections(
    Number(baselineCpd) || 0,
    Number(packSize) || 20,
    Number(packCost) || 0
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="h-9 w-56 animate-pulse rounded-xl bg-muted" />
        <div className="h-64 w-full animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  if (missingPlan) {
    return (
      <div className="mx-auto max-w-2xl py-6">
        <Card>
          <CardHeader className="space-y-2">
            <CardTitle className="font-serif text-2xl">
              Initialize your Quit Plan first
            </CardTitle>
            <CardDescription>
              Complete your short onboarding intake so BreakLoop can configure
              your baseline, financial calculator, and triggers from real inputs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/onboarding">Start Onboarding</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-3xl rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
      >
        {loadError}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-card text-teal dark:text-mint">
            <Compass className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
              Personalized Quit Plan
            </h1>
            <p className="text-sm text-muted-foreground">
              Adjust your strategy, financial cost calculator, and if-then
              coping playbook anytime.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="mint">
            Active streak since {formatShortTimestamp(streakAnchor)}
          </Badge>
          {setbackCount > 0 ? (
            <Badge variant="outline">
              {setbackCount} {setbackCount === 1 ? "recalibration" : "recalibrations"}
            </Badge>
          ) : null}
        </div>
      </div>

      {/* Financial Cost Calculator */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Per cigarette", value: projections.cost_per_cigarette },
          { label: "Weekly spend avoided", value: projections.weekly_cost },
          { label: "Monthly (30d) potential", value: projections.monthly_cost },
          { label: "Yearly (365d) potential", value: projections.yearly_cost },
        ].map((metric) => (
          <Card key={metric.label}>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs">
                {metric.label}
              </CardDescription>
              <CardTitle className="font-mono text-xl text-forest dark:text-mint">
                {formatCurrency(metric.value, currency)}
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Editable Plan */}
        <form onSubmit={handleSavePlan} className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Goal & cost parameters</CardTitle>
              <CardDescription>
                Changes update your Dashboard calculations immediately.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="qp-strategy">Quit strategy</Label>
                  <select
                    id="qp-strategy"
                    value={strategy}
                    onChange={(e) => {
                      const next = e.target.value as QuitStrategy;
                      setStrategy(next);
                      if (next === "cold_turkey") setTargetCpd(0);
                    }}
                    className="flex h-10 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="cold_turkey">Quit completely</option>
                    <option value="gradual_taper">Gradual taper</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="qp-date">Quit date</Label>
                  <Input
                    id="qp-date"
                    type="date"
                    value={quitDate}
                    onChange={(e) => setQuitDate(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="qp-cpd">Baseline cigarettes / day</Label>
                  <Input
                    id="qp-cpd"
                    type="number"
                    min={1}
                    max={100}
                    value={baselineCpd}
                    onChange={(e) => setBaselineCpd(Number(e.target.value))}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="qp-target">Daily target (taper)</Label>
                  <Input
                    id="qp-target"
                    type="number"
                    min={0}
                    max={100}
                    disabled={strategy === "cold_turkey"}
                    value={strategy === "cold_turkey" ? 0 : targetCpd}
                    onChange={(e) => setTargetCpd(Number(e.target.value))}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="qp-pack-size">Pack size</Label>
                  <Input
                    id="qp-pack-size"
                    type="number"
                    min={1}
                    max={50}
                    value={packSize}
                    onChange={(e) => setPackSize(Number(e.target.value))}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="qp-pack-cost">Pack cost ({currency})</Label>
                  <Input
                    id="qp-pack-cost"
                    type="number"
                    min={1}
                    max={10000}
                    step="0.5"
                    value={packCost}
                    onChange={(e) => setPackCost(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="qp-triggers">
                  Personal triggers (comma separated)
                </Label>
                <Input
                  id="qp-triggers"
                  value={triggersText}
                  onChange={(e) => setTriggersText(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="qp-motivations">
                  Reasons for quitting (comma separated)
                </Label>
                <Input
                  id="qp-motivations"
                  value={motivationsText}
                  onChange={(e) => setMotivationsText(e.target.value)}
                  required
                />
              </div>
            </CardContent>
          </Card>

          {/* If-Then Rules */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">If-Then coping rules</CardTitle>
                <CardDescription>
                  Pre-decide how you will respond when a specific trigger hits.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addRule}
                disabled={rules.length >= 10}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add rule
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {rules.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No custom rules yet. Add one to pair a trigger with a calm
                  replacement action.
                </p>
              ) : null}
              {rules.map((rule, index) => (
                <div
                  key={index}
                  className="grid gap-2.5 rounded-xl border border-border bg-background/60 p-3 sm:grid-cols-12"
                >
                  <div className="sm:col-span-4">
                    <Input
                      aria-label={`Trigger ${index + 1}`}
                      placeholder="If trigger..."
                      value={rule.trigger}
                      onChange={(e) =>
                        updateRule(index, "trigger", e.target.value)
                      }
                    />
                  </div>
                  <div className="sm:col-span-7">
                    <Input
                      aria-label={`Coping action ${index + 1}`}
                      placeholder="Then I will..."
                      value={rule.action}
                      onChange={(e) =>
                        updateRule(index, "action", e.target.value)
                      }
                    />
                  </div>
                  <div className="flex justify-end sm:col-span-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove rule ${index + 1}`}
                      onClick={() => removeRule(index)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {saveError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
            >
              {saveError}
            </div>
          ) : null}
          {saveMessage ? (
            <div className="flex items-center gap-2 rounded-xl border border-teal/40 bg-mint/25 px-4 py-3 text-xs font-medium text-forest dark:bg-mint/15 dark:text-mint">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {saveMessage}
            </div>
          ) : null}

          <Button type="submit" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Saving...
              </>
            ) : (
              "Save Quit Plan changes"
            )}
          </Button>
        </form>

        {/* Compassionate Setback Reset Flow */}
        <div className="space-y-6 lg:col-span-5">
          <Card className="border-teal/30">
            <CardHeader>
              <div className="flex items-center gap-2 text-teal dark:text-mint">
                <HeartHandshake className="h-5 w-5" aria-hidden="true" />
                <CardTitle className="text-base">
                  Compassionate Setback Reset
                </CardTitle>
              </div>
              <CardDescription>
                Had a cigarette? Most quit journeys include learning moments.
                Log what happened without judgment and gently recalibrate.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSetbackReset} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="sb-trigger">What prompted the slip?</Label>
                  <Input
                    id="sb-trigger"
                    value={setbackTrigger}
                    onChange={(e) => setSetbackTrigger(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sb-note">
                    Brief reflection (what would help next time?)
                  </Label>
                  <Textarea
                    id="sb-note"
                    placeholder="e.g., Stepped outside during a party; next time bring sparkling water and text a friend."
                    value={setbackNote}
                    onChange={(e) => setSetbackNote(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sb-target">
                    Optional daily target adjustment (leave blank to keep{" "}
                    {targetCpd})
                  </Label>
                  <Input
                    id="sb-target"
                    type="number"
                    min={0}
                    max={100}
                    placeholder="e.g., 2"
                    value={adjustedTarget}
                    onChange={(e) => setAdjustedTarget(e.target.value)}
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-background/60 p-3 text-xs">
                  <input
                    type="checkbox"
                    checked={resetTimer}
                    onChange={(e) => setResetTimer(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-teal"
                  />
                  <span>
                    Restart my current smoke-free streak timer from right now
                    (past avoided cigarettes remain preserved)
                  </span>
                </label>

                {resetError ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                  >
                    {resetError}
                  </div>
                ) : null}

                {resetResponse ? (
                  <div className="rounded-xl border border-teal/40 bg-mint/25 px-3.5 py-3 text-xs leading-relaxed text-forest dark:bg-mint/15 dark:text-mint">
                    {resetResponse}
                  </div>
                ) : null}

                <Button
                  type="submit"
                  variant="secondary"
                  className="w-full"
                  disabled={resetting}
                >
                  {resetting ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Recording gently...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      Log slip & reset gently
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <SafetyNotice
            title="Non-clinical boundary"
            message="BreakLoop helps structure behavioral plans and cost awareness. Talk with a healthcare professional or quitline if you want guidance on NRT or cessation medications."
          />
        </div>
      </div>
    </div>
  );
}

export function QuitPlanManager() {
  return (
    <AuthGuard moduleName="Quit Plan">
      {() => <QuitPlanEditor />}
    </AuthGuard>
  );
}
