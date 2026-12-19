import type { SensorRecordInput } from "@/lib/types";

export type LiveStreamScenario =
  | "normal_resting"
  | "exercise"
  | "stressful_situation"
  | "festive_social_trigger";

export interface StreamScenarioConfig {
  id: LiveStreamScenario;
  label: string;
  description: string;
  mood: string;
  stressLevel: number;
  trigger: string | null;
  eventContext: string | null;
  inExercise: boolean;
  exerciseLabel: string | null;
  minHr: number;
  maxHr: number;
  sleepMinutes: number;
}

export const STREAM_SCENARIOS: Record<
  LiveStreamScenario,
  StreamScenarioConfig
> = {
  normal_resting: {
    id: "normal_resting",
    label: "Normal resting",
    description: "Calm resting heart rate (68–75 bpm), steady mood, rested.",
    mood: "steady",
    stressLevel: 2,
    trigger: null,
    eventContext: null,
    inExercise: false,
    exerciseLabel: null,
    minHr: 68,
    maxHr: 75,
    sleepMinutes: 440,
  },
  exercise: {
    id: "exercise",
    label: "Exercise",
    description:
      "Elevated heart rate (126–144 bpm) during an active workout session; excluded from stress scoring.",
    mood: "steady",
    stressLevel: 2,
    trigger: null,
    eventContext: null,
    inExercise: true,
    exerciseLabel: "Brisk run",
    minHr: 126,
    maxHr: 144,
    sleepMinutes: 430,
  },
  stressful_situation: {
    id: "stressful_situation",
    label: "Stressful situation",
    description:
      "Elevated resting heart rate (87–98 bpm), high stress, and Work stress trigger.",
    mood: "stressed",
    stressLevel: 8,
    trigger: "Work stress",
    eventContext: null,
    inExercise: false,
    exerciseLabel: null,
    minHr: 87,
    maxHr: 98,
    sleepMinutes: 310,
  },
  festive_social_trigger: {
    id: "festive_social_trigger",
    label: "Festive social trigger",
    description:
      "Party context with Social gatherings trigger, moderate stress, and elevated resting HR (83–93 bpm).",
    mood: "social",
    stressLevel: 6,
    trigger: "Social gatherings",
    eventContext: "christmas_party",
    inExercise: false,
    exerciseLabel: null,
    minHr: 83,
    maxHr: 93,
    sleepMinutes: 345,
  },
};

export interface StreamRecordDraft extends SensorRecordInput {
  display_time: string;
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function formatClockTime(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function createInitialWarmupStream(
  now: Date = new Date()
): StreamRecordDraft[] {
  const restingHrs = [70, 72, 71, 69, 73, 71];
  return restingHrs.map((hr, index) => {
    const ts = new Date(now.getTime() - (restingHrs.length - index) * 60_000);
    return {
      source_record_id: `sim-warmup-${index}`,
      recorded_at: ts.toISOString(),
      display_time: formatClockTime(ts),
      heart_rate_bpm: hr,
      steps: 240,
      sleep_minutes: index === 0 ? 430 : undefined,
      in_exercise: false,
      exercise_label: null,
      source_app: "breakloop_synthetic_stream",
      provenance: "simulated_dev",
    };
  });
}

export function generateNextSyntheticTick(
  scenarioId: LiveStreamScenario,
  tickNumber: number,
  previousHr?: number | null,
  now: Date = new Date()
): StreamRecordDraft {
  const cfg = STREAM_SCENARIOS[scenarioId];
  const targetMid = Math.round((cfg.minHr + cfg.maxHr) / 2);
  let nextHr: number;
  if (
    typeof previousHr === "number" &&
    previousHr >= cfg.minHr - 4 &&
    previousHr <= cfg.maxHr + 4
  ) {
    const drift = randomInt(-3, 3);
    nextHr = Math.max(cfg.minHr, Math.min(cfg.maxHr, previousHr + drift));
  } else {
    nextHr = randomInt(targetMid - 3, targetMid + 3);
  }

  return {
    source_record_id: `sim-tick-${now.getTime()}-${tickNumber}`,
    recorded_at: now.toISOString(),
    display_time: formatClockTime(now),
    heart_rate_bpm: nextHr,
    steps: cfg.inExercise ? randomInt(90, 140) : randomInt(0, 18),
    sleep_minutes: cfg.sleepMinutes,
    in_exercise: cfg.inExercise,
    exercise_label: cfg.exerciseLabel,
    source_app: "breakloop_synthetic_stream",
    provenance: "simulated_dev",
  };
}
