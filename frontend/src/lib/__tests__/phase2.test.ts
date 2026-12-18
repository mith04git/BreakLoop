import { describe, expect, it } from "vitest";
import {
  calculateFinancialProjections,
  formatBandLabel,
  formatCurrency,
  previewDependenceScore,
} from "../format";

describe("Phase 2 financial and dependence reflection helpers", () => {
  it("calculates daily, weekly, monthly, and yearly smoking cost accurately", () => {
    const proj = calculateFinancialProjections(10, 20, 300);
    expect(proj.cost_per_cigarette).toBe(15);
    expect(proj.daily_cost).toBe(150);
    expect(proj.weekly_cost).toBe(1050);
    expect(proj.monthly_cost).toBe(4500);
    expect(proj.yearly_cost).toBe(54750);
  });

  it("formats currency cleanly", () => {
    expect(formatCurrency(1500, "INR")).toContain("1,500");
    expect(formatCurrency(42, "USD")).toContain("$42");
  });

  it("scores Fagerstrom-informed educational reflection across bands", () => {
    const low = previewDependenceScore(
      {
        time_to_first_cigarette: "after_60",
        difficult_in_forbidden_places: false,
        most_difficult_cigarette: "any_other",
        more_in_first_hours: false,
        smoke_when_ill_in_bed: false,
      },
      6
    );
    expect(low.score).toBe(0);
    expect(low.band).toBe("low");

    const high = previewDependenceScore(
      {
        time_to_first_cigarette: "within_5",
        difficult_in_forbidden_places: true,
        most_difficult_cigarette: "first_morning",
        more_in_first_hours: true,
        smoke_when_ill_in_bed: true,
      },
      25
    );
    expect(high.score).toBe(9);
    expect(high.band).toBe("high");
    expect(formatBandLabel(high.band)).toContain("High");
  });
});
