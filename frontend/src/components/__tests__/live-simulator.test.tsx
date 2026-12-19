import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LiveSensorSimulator } from "../live-sensor-simulator";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

describe("LiveSensorSimulator", () => {
  afterEach(() => {
    cleanup();
  });

  it("displays explicit Simulation Mode notice and start/pause/reset/scenario controls", () => {
    render(<LiveSensorSimulator />);

    expect(
      screen.getByText(/SIMULATION MODE · Synthetic Stream/i)
    ).toBeTruthy();
    expect(
      screen.getByText(/come from a physical smartwatch/i)
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /Start stream/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Reset/i })).toBeTruthy();

    const exerciseBtn = screen.getByRole("button", { name: /Exercise/i });
    fireEvent.click(exerciseBtn);
    expect(exerciseBtn.getAttribute("aria-pressed")).toBe("true");

    const festiveBtn = screen.getByRole("button", {
      name: /Festive social trigger/i,
    });
    fireEvent.click(festiveBtn);
    expect(festiveBtn.getAttribute("aria-pressed")).toBe("true");
  });
});
