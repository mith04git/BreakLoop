import * as React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LandingPage from "@/app/page";
import { SettingsDashboard } from "../settings-dashboard";
import { SupportCircleDashboard } from "../support-circle-dashboard";
import { SupportPartnerPortal } from "../support-partner-portal";
import { clearSession } from "@/lib/auth-client";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("Phase 5 Support Circle, Partner Portal, Settings & Landing", () => {
  beforeEach(() => {
    clearSession();
  });

  afterEach(() => {
    cleanup();
  });

  it("gates SupportCircleDashboard and SettingsDashboard behind auth", () => {
    render(<SupportCircleDashboard />);
    expect(
      screen.getByText(/Sign in to access Support Circle/i)
    ).toBeTruthy();

    cleanup();

    render(<SettingsDashboard />);
    expect(
      screen.getByText(/Sign in to access Privacy & Settings/i)
    ).toBeTruthy();
  });

  it("renders SupportPartnerPortal token lookup with privacy boundary notice", () => {
    render(<SupportPartnerPortal />);
    expect(screen.getByText(/Trusted Support Partner Portal/i)).toBeTruthy();
    expect(
      screen.getByText(/Smartwatch readings and detailed recovery history are never disclosed/i)
    ).toBeTruthy();
  });

  it("distinguishes implemented features, optional wearable, simulation, and unverified hardware on LandingPage", () => {
    render(<LandingPage />);
    expect(
      screen.getByText(/All core cessation tools work without a smartwatch/i)
    ).toBeTruthy();
    expect(
      screen.getByText(/Unverified hardware integration:/i)
    ).toBeTruthy();
  });
});
