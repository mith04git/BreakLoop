"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  Copy,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Square,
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
import { formatCurrency } from "@/lib/format";
import type { DashboardSummary, RankedIntervention } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ActivityRunnerProps {
  intervention: RankedIntervention;
  dashboardSummary: DashboardSummary | null;
  onComplete: (durationSeconds: number) => void;
  onSkip: (durationSeconds: number) => void;
  onChooseAnother: (durationSeconds: number) => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ActivityRunner({
  intervention,
  dashboardSummary,
  onComplete,
  onSkip,
  onChooseAnother,
}: ActivityRunnerProps) {
  const startedAtRef = React.useRef<number>(0);

  React.useEffect(() => {
    startedAtRef.current = Date.now();
  }, [intervention.intervention_id]);

  function getElapsedSeconds(): number {
    if (!startedAtRef.current) return 15;
    return Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
  }

  return (
    <Card className="border-teal/35">
      <CardHeader className="border-b border-border bg-secondary/35 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="mint" className="capitalize">
            {intervention.category.replace("_", " ")}
          </Badge>
          <span className="font-mono text-xs text-muted-foreground">
            Match score {intervention.score.toFixed(2)}
          </span>
        </div>
        <CardTitle className="font-serif text-2xl">
          {intervention.title}
        </CardTitle>
        <CardDescription>{intervention.evidence_basis}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-6 pt-6">
        {intervention.intervention_id === "delay_countdown" ? (
          <DelayCountdownActivity />
        ) : intervention.intervention_id === "paced_breathing" ? (
          <PacedBreathingActivity />
        ) : intervention.intervention_id === "grounding_54321" ? (
          <GroundingActivity />
        ) : intervention.intervention_id === "quick_distraction" ? (
          <PatternDistractionActivity />
        ) : intervention.intervention_id === "habit_replacement" ? (
          <HabitReplacementActivity />
        ) : intervention.intervention_id === "personal_why" ? (
          <PersonalWhyActivity dashboardSummary={dashboardSummary} />
        ) : intervention.intervention_id === "trusted_support_prep" ? (
          <TrustedSupportPrepActivity />
        ) : (
          <EvidenceGuideActivity />
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onSkip(getElapsedSeconds())}
            >
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              Skip activity
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onChooseAnother(getElapsedSeconds())}
            >
              Choose another activity
            </Button>
          </div>

          <Button
            type="button"
            onClick={() => onComplete(getElapsedSeconds())}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Finish & check in
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function DelayCountdownActivity() {
  const [minutesPreset, setMinutesPreset] = React.useState(5);
  const [remaining, setRemaining] = React.useState(5 * 60);
  const [running, setRunning] = React.useState(true);

  React.useEffect(() => {
    if (!running || remaining <= 0) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, remaining]);

  function selectPreset(mins: number) {
    setMinutesPreset(mins);
    setRemaining(mins * 60);
    setRunning(true);
  }

  const total = minutesPreset * 60;
  const pct = total > 0 ? Math.round(((total - remaining) / total) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          Delay duration:
        </span>
        {[3, 5, 10, 15].map((mins) => (
          <button
            key={mins}
            type="button"
            onClick={() => selectPreset(mins)}
            aria-pressed={minutesPreset === mins}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium cursor-pointer",
              minutesPreset === mins
                ? "border-forest bg-forest text-cream dark:border-teal dark:bg-teal dark:text-ink"
                : "border-border bg-background text-muted-foreground hover:text-foreground"
            )}
          >
            {mins} min
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-background/70 p-6 text-center">
        <p
          aria-live="polite"
          className="font-mono text-4xl font-semibold tracking-tight text-forest dark:text-mint sm:text-5xl"
        >
          {formatClock(remaining)}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          {remaining === 0
            ? "Countdown complete — notice if the urge wave has softened."
            : "Most intense cravings peak and pass within minutes if you wait them out."}
        </p>

        <div className="mx-auto mt-4 h-2 w-full max-w-md overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-teal transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="mt-5 flex justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRunning((prev) => !prev)}
          >
            {running ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Resume
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => selectPreset(minutesPreset)}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </Button>
        </div>
      </div>
    </div>
  );
}

const BREATH_PHASES = [
  { label: "Inhale gently", seconds: 4, scale: 1.25 },
  { label: "Hold softly", seconds: 4, scale: 1.25 },
  { label: "Exhale slowly", seconds: 6, scale: 0.9 },
] as const;

function PacedBreathingActivity() {
  const prefersReducedMotion = useReducedMotion();
  const [running, setRunning] = React.useState(true);
  const [phaseIdx, setPhaseIdx] = React.useState(0);
  const [phaseRemaining, setPhaseRemaining] = React.useState<number>(
    BREATH_PHASES[0].seconds
  );
  const [cycles, setCycles] = React.useState(0);

  React.useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setPhaseRemaining((prev) => {
        if (prev > 1) return prev - 1;
        setPhaseIdx((curIdx) => {
          const nextIdx = (curIdx + 1) % BREATH_PHASES.length;
          if (nextIdx === 0) setCycles((c) => c + 1);
          setPhaseRemaining(BREATH_PHASES[nextIdx].seconds);
          return nextIdx;
        });
        return 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const currentPhase = BREATH_PHASES[phaseIdx];

  return (
    <div className="flex flex-col items-center space-y-5 rounded-2xl border border-border bg-background/70 p-6 text-center">
      <div className="relative flex h-44 w-44 items-center justify-center">
        <motion.div
          animate={
            prefersReducedMotion || !running
              ? { scale: 1 }
              : { scale: currentPhase.scale }
          }
          transition={{ duration: currentPhase.seconds, ease: "easeInOut" }}
          className="flex h-32 w-32 items-center justify-center rounded-full border-2 border-teal/50 bg-mint/35 text-forest dark:bg-teal/20 dark:text-mint"
        >
          <div>
            <p className="font-mono text-2xl font-semibold">
              {phaseRemaining}s
            </p>
            <p className="text-[11px] font-medium">4-4-6</p>
          </div>
        </motion.div>
      </div>

      <div aria-live="polite" className="space-y-1">
        <p className="text-lg font-semibold text-foreground">
          {running ? currentPhase.label : "Breathing paused"}
        </p>
        <p className="text-xs text-muted-foreground">
          Completed cycles: <span className="font-mono">{cycles}</span> · Long
          exhales help settle stress tension.
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRunning((prev) => !prev)}
        >
          {running ? (
            <>
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              Stop breathing guide
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Resume guide
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

const GROUNDING_STEPS = [
  "5 things you can see around you right now",
  "4 things you can physically feel (chair, floor, fabric)",
  "3 distinct sounds in your environment",
  "2 calm scents or neutral air sensations",
  "1 slow shoulder drop and jaw release",
];

function GroundingActivity() {
  const [checked, setChecked] = React.useState<number[]>([]);

  function toggleStep(idx: number) {
    setChecked((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Check off each sensory anchor at your own pace ({checked.length}/
        {GROUNDING_STEPS.length} complete):
      </p>
      <div className="space-y-2">
        {GROUNDING_STEPS.map((step, idx) => {
          const done = checked.includes(idx);
          return (
            <label
              key={step}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-sm transition-colors",
                done
                  ? "border-teal/50 bg-mint/25 text-forest dark:bg-mint/15 dark:text-mint"
                  : "border-border bg-background/60 text-foreground"
              )}
            >
              <input
                type="checkbox"
                checked={done}
                onChange={() => toggleStep(idx)}
                className="h-4 w-4 accent-teal"
              />
              <span>{step}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function PatternDistractionActivity() {
  const [nextExpected, setNextExpected] = React.useState(1);
  const [tiles, setTiles] = React.useState<number[]>([
    7, 2, 11, 4, 9, 1, 12, 5, 8, 3, 10, 6,
  ]);

  function resetPuzzle() {
    setNextExpected(1);
    setTiles((prev) => [...prev].reverse());
  }

  function handleTap(num: number) {
    if (num === nextExpected) {
      setNextExpected((prev) => prev + 1);
    }
  }

  const finished = nextExpected > 12;

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-background/70 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">
          {finished
            ? "Sequence complete — your mind shifted gears!"
            : `Tap numbers in order from 1 to 12 (Next: ${nextExpected})`}
        </p>
        <Button type="button" variant="ghost" size="sm" onClick={resetPuzzle}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Shuffle
        </Button>
      </div>

      <div className="grid grid-cols-4 gap-2.5">
        {tiles.map((num) => {
          const cleared = num < nextExpected;
          return (
            <button
              key={num}
              type="button"
              disabled={cleared}
              onClick={() => handleTap(num)}
              className={cn(
                "h-12 rounded-xl border font-mono text-base font-semibold transition-colors cursor-pointer",
                cleared
                  ? "border-teal/30 bg-mint/30 text-forest/60 dark:bg-mint/15 dark:text-mint/60"
                  : "border-border bg-card text-foreground hover:border-teal"
              )}
            >
              {num}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const SWAP_OPTIONS = [
  {
    id: "cold_water",
    label: "Drink a full glass of cold water slowly",
    tip: "Engages oral and hand motor habits immediately.",
  },
  {
    id: "mint",
    label: "Chew sugar-free mint gum or cinnamon toothpick",
    tip: "Refreshes taste cues after coffee or meals.",
  },
  {
    id: "walk",
    label: "Take a brisk 3-minute walk or change rooms",
    tip: "Breaks location-linked smoking cues.",
  },
  {
    id: "hands",
    label: "Hold a stress ball, pen, or warm mug with both hands",
    tip: "Keeps hands occupied while the urge peaks.",
  },
];

function HabitReplacementActivity() {
  const [selectedId, setSelectedId] = React.useState(SWAP_OPTIONS[0].id);

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Choose one immediate physical swap to do right now:
      </p>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {SWAP_OPTIONS.map((opt) => {
          const active = selectedId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSelectedId(opt.id)}
              aria-pressed={active}
              className={cn(
                "rounded-xl border p-3.5 text-left transition-colors cursor-pointer",
                active
                  ? "border-forest bg-forest text-cream dark:border-teal dark:bg-teal dark:text-ink"
                  : "border-border bg-background/60 text-foreground hover:border-teal/50"
              )}
            >
              <p className="text-sm font-medium">{opt.label}</p>
              <p
                className={cn(
                  "mt-1 text-xs",
                  active ? "opacity-85" : "text-muted-foreground"
                )}
              >
                {opt.tip}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PersonalWhyActivity({
  dashboardSummary,
}: {
  dashboardSummary: DashboardSummary | null;
}) {
  const motivations = dashboardSummary?.active_plan?.motivations || [];

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-background/70 p-5">
      {dashboardSummary?.has_quit_plan ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Current streak</p>
            <p className="font-mono text-xl font-semibold text-foreground">
              {dashboardSummary.streak_days}d {dashboardSummary.streak_hours}h
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Cigarettes avoided</p>
            <p className="font-mono text-xl font-semibold text-foreground">
              {dashboardSummary.cigarettes_avoided}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Saved so far</p>
            <p className="font-mono text-xl font-semibold text-forest dark:text-mint">
              {formatCurrency(
                dashboardSummary.money_saved,
                dashboardSummary.currency
              )}
            </p>
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Your personal reasons for quitting
        </p>
        {motivations.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {motivations.map((reason) => (
              <li
                key={reason}
                className="rounded-full border border-teal/30 bg-mint/35 px-3 py-1 text-xs font-medium text-forest dark:bg-mint/15 dark:text-mint"
              >
                {reason}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Complete onboarding or update your Quit Plan to display your
            personal quit motivations and savings here.
          </p>
        )}
      </div>
    </div>
  );
}

function TrustedSupportPrepActivity() {
  const [copied, setCopied] = React.useState(false);
  const templateText =
    "Hey — having a strong smoking craving right now and just taking a quick pause. Mind chatting for 2 minutes?";

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(templateText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-background/70 p-5">
      <div className="rounded-xl border border-teal/35 bg-secondary/40 p-3.5 text-xs leading-relaxed text-foreground">
        Reach out to an accepted contact in your{" "}
        <Link href="/support-circle" prefetch={false} className="font-semibold underline">
          Trusted Support Circle
        </Link>{" "}
        (requires explicit consent &amp; invitation acceptance), or copy the
        quick message below to text a friend directly.
      </div>

      <div className="rounded-xl border border-border bg-card p-3.5 text-sm text-foreground">
        &ldquo;{templateText}&rdquo;
      </div>

      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <Link href="/support-circle" prefetch={false}>Open Support Circle</Link>
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={copyDraft}>
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          {copied ? "Copied message draft" : "Copy message draft"}
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/resources" prefetch={false}>Open Quitlines &amp; Resources</Link>
        </Button>
      </div>
    </div>
  );
}

function EvidenceGuideActivity() {
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-background/70 p-5 text-sm leading-relaxed text-foreground">
      <p>
        <strong>The 4Ds rule (Delay, Deep breathe, Drink water, Distract):</strong>{" "}
        Acute smoking urges behave like waves—rising sharply, cresting, and
        subsiding within minutes when not reinforced.
      </p>
      <p className="text-xs text-muted-foreground">
        Evidence-informed behavioral support paired with professional counseling
        or clinician-guided cessation options improves long-term comfort.
      </p>
      <Button asChild variant="outline" size="sm">
        <Link href="/resources" prefetch={false}>View WHO & Smokefree.gov Resources</Link>
      </Button>
    </div>
  );
}
