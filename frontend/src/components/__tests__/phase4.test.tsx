import * as React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InsightsDashboard } from "../insights-dashboard";
import { WearableDashboard } from "../wearable-dashboard";
import { clearSession } from "@/lib/auth-client";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("Phase 4 Wearable & Insights UI", () => {
  beforeEach(() => {
    clearSession();
  });

  afterEach(() => {
    cleanup();
  });

  it("gates WearableDashboard behind authentication without fabricating data", () => {
    render(<WearableDashboard />);
    expect(screen.getByText(/Sign in to access Wearable Sync/i)).toBeTruthy();
  });

  it("gates InsightsDashboard behind authentication without fabricating scores", () => {
    render(<InsightsDashboard />);
    expect(
      screen.getByText(/Sign in to access Explainable Insights/i)
    ).toBeTruthy();
  });
});
