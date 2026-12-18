import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActivityRunner } from "../craving-activities";
import { CravingRescueWorkspace } from "../craving-rescue-workspace";
import ResourcesPage from "@/app/(app)/resources/page";
import { clearSession } from "@/lib/auth-client";
import type { RankedIntervention } from "@/lib/types";

const SAMPLE_INTERVENTION: RankedIntervention = {
  intervention_id: "grounding_54321",
  title: "5-4-3-2-1 Grounding & Release",
  category: "grounding",
  short_description: "Anchor attention in sensory cues.",
  default_duration_seconds: 150,
  evidence_basis: "Sensory grounding shifts focus away from urges.",
  score: 0.72,
  score_breakdown: {
    trigger_fit: 0.3,
    intensity_fit: 0.24,
    preference_fit: 0.0,
    feedback_helpfulness: 0.0,
    intensity_reduction: 0.0,
    recency_adjustment: 0.0,
    exploration_bonus: 0.1,
  },
  reasons: ["Matched to your 'Work stress' trigger"],
  previous_attempts: 0,
};

describe("Phase 3 Craving Rescue & Resources UI", () => {
  beforeEach(() => {
    clearSession();
  });

  afterEach(() => {
    cleanup();
  });

  it("gates CravingRescueWorkspace behind sign-in when unauthenticated", () => {
    render(<CravingRescueWorkspace />);
    expect(screen.getByText(/Sign in to access Craving Rescue/i)).toBeTruthy();
  });

  it("supports complete, skip, and choose-another actions in ActivityRunner", () => {
    const onComplete = vi.fn();
    const onSkip = vi.fn();
    const onChooseAnother = vi.fn();

    render(
      <ActivityRunner
        intervention={SAMPLE_INTERVENTION}
        dashboardSummary={null}
        onComplete={onComplete}
        onSkip={onSkip}
        onChooseAnother={onChooseAnother}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Skip activity/i }));
    expect(onSkip).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole("button", { name: /Choose another activity/i })
    );
    expect(onChooseAnother).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Finish & check in/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("renders authoritative WHO, Smokefree.gov, and verified quitlines on ResourcesPage", () => {
    render(<ResourcesPage />);
    expect(
      screen.getByRole("link", { name: /Read WHO Guideline/i }).getAttribute("href")
    ).toBe("https://www.who.int/publications/i/item/9789240096431");
    expect(
      screen.getByRole("link", { name: /Visit Smokefree\.gov/i }).getAttribute("href")
    ).toBe("https://smokefree.gov/");
    expect(screen.getByText("1800-11-2356")).toBeTruthy();
    expect(screen.getByText(/1-800-QUIT-NOW/i)).toBeTruthy();
    expect(screen.getByText("0300 123 1044")).toBeTruthy();
    expect(
      screen.getByText(/never prescribes medication/i)
    ).toBeTruthy();
  });
});
