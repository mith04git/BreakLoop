import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LandingPage from "@/app/page";
import { clearSession } from "@/lib/auth-client";
import { FestiveShieldDashboard } from "../festive-shield-dashboard";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("Phase 6 Festive Shield, NYE Demo & Audit Fixes", () => {
  beforeEach(() => {
    clearSession();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("gates FestiveShieldDashboard behind authentication", () => {
    render(<FestiveShieldDashboard />);
    expect(screen.getByText(/Sign in to access Festive Shield/i)).toBeTruthy();
  });

  it("renders refined hero, preview metrics, and non-technical copy on LandingPage", () => {
    render(<LandingPage />);
    expect(
      screen.queryByText(/Scheduled via Amazon EventBridge in Phase 4/i)
    ).toBeNull();
    expect(screen.queryByText(/Urges ridden out/i)).toBeNull();
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /Break the habit\. Reclaim your life\./i,
      })
    ).toBeTruthy();
    expect(screen.getByText(/Cravings overcome/i)).toBeTruthy();
    expect(screen.getByText(/Money saved/i)).toBeTruthy();
    expect(
      screen.getByText(/Includes an interactive New Year's Eve walkthrough/i)
    ).toBeTruthy();
  });

  it("renders Festive Shield events, preparation plan, and isolated 9-step NYE demo", async () => {
    const validSession = {
      userId: "user-1",
      email: "user1@breakloop.local",
      displayName: "Alex",
      accessToken: "dev-token",
      idToken: "dev-token",
      expiresAt: Date.now() + 3600_000,
    };
    window.localStorage.setItem(
      "breakloop.session.v1",
      JSON.stringify(validSession)
    );

    const mockFetch = vi.spyOn(globalThis, "fetch").mockImplementation(
      async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/festive-shield/events")) {
          return new Response(
            JSON.stringify({
              events: [
                {
                  user_id: "user-1",
                  event_id: "fsv_test1",
                  title: "Office Christmas Party",
                  event_type: "christmas_party",
                  timezone: "Asia/Kolkata",
                  starts_at: "2026-12-24T13:30:00+00:00",
                  ends_at: "2026-12-24T18:00:00+00:00",
                  starts_at_local: "2026-12-24T19:00:00+05:30",
                  ends_at_local: "2026-12-24T23:30:00+05:30",
                  location_label: "Studio Hall",
                  expected_triggers: ["Alcohol / toasts"],
                  preferred_categories: ["breathing"],
                  support_contact_id: null,
                  checkin_frequency_minutes: 90,
                  pre_event_lead_minutes: 60,
                  post_event_delay_minutes: 60,
                  notify_via_email: false,
                  notes: "",
                  status: "scheduled",
                  runtime_phase: "upcoming",
                  checkins: [
                    {
                      checkin_id: "fchk_1",
                      slot_key: "pre_event#0",
                      phase: "pre_event",
                      scheduled_for_utc: "2026-12-24T12:30:00+00:00",
                      scheduled_for_local: "2026-12-24T18:00:00+05:30",
                      prompt: "Pre-event readiness check",
                      status: "pending",
                      processed_at: null,
                      acknowledged_at: null,
                      mood: null,
                      stress_level: null,
                      experiencing_craving: null,
                      notification_status: null,
                    },
                  ],
                  reflection: null,
                  preparation_plan: {
                    has_sufficient_history: false,
                    history_summary:
                      "Limited craving history so far: blends Quit Plan and defaults.",
                    historical_triggers: [],
                    reasons_for_quitting: ["Breathe easier"],
                    has_quit_plan: true,
                    if_then_strategies: [
                      {
                        source: "event_plan",
                        if_trigger: "Friends toast",
                        then_action: "Hold sparkling water first",
                      },
                    ],
                    social_pressure_scripts: ["Staying warm inside tonight."],
                    recommended_activities: [
                      {
                        intervention_id: "box_breathing",
                        title: "Box Breathing",
                        category: "breathing",
                        short_description: "Steady exhale pacing",
                        default_duration_seconds: 120,
                        evidence_basis: "Slow breathing",
                        score: 0.85,
                        score_breakdown: {
                          trigger_fit: 0.3,
                          intensity_fit: 0.2,
                          preference_fit: 0.2,
                          feedback_helpfulness: 0,
                          intensity_reduction: 0,
                          recency_adjustment: 0,
                          exploration_bonus: 0.15,
                        },
                        reasons: ["Matched to preferred coping style"],
                        previous_attempts: 0,
                      },
                    ],
                    support_partner_prep: {
                      partner_configured: false,
                      contact_id: null,
                      contact_name: null,
                      relationship: null,
                      accepted_contacts_available: 0,
                      guidance: "Self-guided prep ready.",
                      consent_rule:
                        "BreakLoop never notifies your support partner automatically.",
                    },
                  },
                  created_at: "2026-12-19T10:00:00+00:00",
                  updated_at: "2026-12-19T10:00:00+00:00",
                },
              ],
              count: 1,
              accepted_contacts: [],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url.includes("/festive-shield/demo-nye")) {
          return new Response(
            JSON.stringify({
              demo_mode: true,
              isolated_from_user_id: "user-1",
              synthetic_sensor_notice:
                "All wearable heart-rate values in this walkthrough are clearly labelled simulated_dev records.",
              catalog_count: 8,
              steps: [
                {
                  step: 1,
                  title: "Activate Festive Shield",
                  status: "completed",
                  detail: { title: "NYE Demo" },
                },
                {
                  step: 9,
                  title: "Post-Intervention Feedback",
                  status: "completed",
                  detail: { smoked_during_event: false },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response("{}", { status: 404 });
      }
    );

    render(<FestiveShieldDashboard />);

    await waitFor(() => {
      expect(screen.getAllByText(/Office Christmas Party/i).length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/Personalized preparation plan/i)).toBeTruthy();
    expect(screen.getByText(/Hold sparkling water first/i)).toBeTruthy();
    expect(screen.getByText(/Box Breathing/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /NYE Walkthrough Demo/i }));
    fireEvent.click(screen.getByRole("button", { name: /Run 9-Step NYE Demo/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/clearly labelled simulated_dev records/i)
      ).toBeTruthy();
    });
    expect(mockFetch).toHaveBeenCalled();
  });
});
