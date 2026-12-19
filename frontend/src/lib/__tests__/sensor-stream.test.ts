import { describe, expect, it } from "vitest";
import {
  createInitialWarmupStream,
  generateNextSyntheticTick,
  STREAM_SCENARIOS,
  type LiveStreamScenario,
} from "../sensor-stream";

describe("Live synthetic sensor stream generator", () => {
  it("creates resting warmup records tagged strictly as simulated_dev", () => {
    const warmup = createInitialWarmupStream(new Date("2026-12-19T02:00:00Z"));
    expect(warmup.length).toBe(6);
    for (const pt of warmup) {
      expect(pt.provenance).toBe("simulated_dev");
      expect(pt.in_exercise).toBe(false);
    }
  });

  it("generates scenario-appropriate heart rate ticks without claiming physical hardware", () => {
    const scenarios: LiveStreamScenario[] = [
      "normal_resting",
      "exercise",
      "stressful_situation",
      "festive_social_trigger",
    ];
    for (const id of scenarios) {
      const cfg = STREAM_SCENARIOS[id];
      const tick = generateNextSyntheticTick(id, 1, null);
      expect(tick.provenance).toBe("simulated_dev");
      expect(tick.source_app).toBe("breakloop_synthetic_stream");
      expect(tick.in_exercise).toBe(cfg.inExercise);
      expect(tick.heart_rate_bpm).toBeGreaterThanOrEqual(cfg.minHr);
      expect(tick.heart_rate_bpm).toBeLessThanOrEqual(cfg.maxHr);
    }
  });
});
