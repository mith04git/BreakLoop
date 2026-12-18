import type {
  CurrencyCode,
  DependenceBand,
  FagerstromResponses,
  FinancialProjections,
} from "@/lib/types";

const CURRENCY_LOCALES: Record<CurrencyCode, string> = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "de-DE",
  GBP: "en-GB",
};

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  return new Intl.NumberFormat(CURRENCY_LOCALES[currency] ?? "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: amount >= 100 ? 0 : 2,
  }).format(amount);
}

export function calculateFinancialProjections(
  baselineCpd: number,
  packSize: number,
  packCost: number
): FinancialProjections {
  const safePackSize = Math.max(packSize, 1);
  const safeCpd = Math.max(baselineCpd, 0);
  const safePackCost = Math.max(packCost, 0);
  const costPerCigarette = safePackCost / safePackSize;
  const dailyCost = Number((safeCpd * costPerCigarette).toFixed(2));
  return {
    cost_per_cigarette: Number(costPerCigarette.toFixed(2)),
    daily_cost: dailyCost,
    weekly_cost: Number((dailyCost * 7).toFixed(2)),
    monthly_cost: Number((dailyCost * 30).toFixed(2)),
    yearly_cost: Number((dailyCost * 365).toFixed(2)),
  };
}

export function previewDependenceScore(
  responses: FagerstromResponses,
  cigarettesPerDay: number
): { score: number; band: DependenceBand; label: string } {
  const timePoints: Record<FagerstromResponses["time_to_first_cigarette"], number> = {
    within_5: 3,
    "6_to_30": 2,
    "31_to_60": 1,
    after_60: 0,
  };
  const cpdPoints =
    cigarettesPerDay <= 10
      ? 0
      : cigarettesPerDay <= 20
        ? 1
        : cigarettesPerDay <= 30
          ? 2
          : 3;

  const score =
    timePoints[responses.time_to_first_cigarette] +
    (responses.difficult_in_forbidden_places ? 1 : 0) +
    (responses.most_difficult_cigarette === "first_morning" ? 1 : 0) +
    cpdPoints +
    (responses.more_in_first_hours ? 1 : 0) +
    (responses.smoke_when_ill_in_bed ? 1 : 0);

  if (score <= 2) {
    return { score, band: "low", label: "Low habit intensity" };
  }
  if (score <= 4) {
    return { score, band: "low_to_moderate", label: "Low-to-moderate habit intensity" };
  }
  if (score <= 6) {
    return { score, band: "moderate", label: "Moderate habit intensity" };
  }
  return { score, band: "high", label: "High habit intensity" };
}

export function formatBandLabel(band: DependenceBand): string {
  const labels: Record<DependenceBand, string> = {
    low: "Low (0–2)",
    low_to_moderate: "Low to Moderate (3–4)",
    moderate: "Moderate (5–6)",
    high: "High (7–10)",
  };
  return labels[band];
}

export function formatShortTimestamp(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);
}
