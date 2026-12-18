"""Educational nicotine dependence reflection and cost projection helpers."""

from breakloop.health_safety import NON_CLINICAL_NOTICE
from breakloop.schemas import (
    DependenceBand,
    DependenceReflectionResult,
    FagerstromResponses,
    MostDifficultCigarette,
    TimeToFirstCigarette,
)

TIME_TO_FIRST_POINTS = {
    TimeToFirstCigarette.WITHIN_5: 3,
    TimeToFirstCigarette.MIN_6_TO_30: 2,
    TimeToFirstCigarette.MIN_31_TO_60: 1,
    TimeToFirstCigarette.AFTER_60: 0,
}

BAND_SUMMARIES = {
    DependenceBand.LOW: (
        "Your reflection points to lighter physical habit anchoring. Structured "
        "trigger planning and routine swaps are often helpful starting points."
    ),
    DependenceBand.LOW_TO_MODERATE: (
        "Your reflection suggests moderate daily habit cues, especially around "
        "routines or stress. Combining coping drills with human support can help."
    ),
    DependenceBand.MODERATE: (
        "Your reflection reflects consistent nicotine routine cues. Pairing "
        "Craving Rescue tools with a clinician or quitline conversation is encouraged."
    ),
    DependenceBand.HIGH: (
        "Your reflection indicates strong morning or physical nicotine cues. "
        "Consider discussing evidence-informed cessation support options with a "
        "healthcare professional alongside BreakLoop."
    ),
}


def _cpd_points(cigarettes_per_day: int) -> int:
    if cigarettes_per_day <= 10:
        return 0
    if cigarettes_per_day <= 20:
        return 1
    if cigarettes_per_day <= 30:
        return 2
    return 3


def calculate_dependence_reflection(
    responses: FagerstromResponses,
    cigarettes_per_day: int,
) -> DependenceReflectionResult:
    """Compute a Fagerstrom-informed educational score (0-10), never a diagnosis."""
    score = (
        TIME_TO_FIRST_POINTS[responses.time_to_first_cigarette]
        + (1 if responses.difficult_in_forbidden_places else 0)
        + (
            1
            if responses.most_difficult_cigarette
            == MostDifficultCigarette.FIRST_MORNING
            else 0
        )
        + _cpd_points(cigarettes_per_day)
        + (1 if responses.more_in_first_hours else 0)
        + (1 if responses.smoke_when_ill_in_bed else 0)
    )

    if score <= 2:
        band = DependenceBand.LOW
    elif score <= 4:
        band = DependenceBand.LOW_TO_MODERATE
    elif score <= 6:
        band = DependenceBand.MODERATE
    else:
        band = DependenceBand.HIGH

    return DependenceReflectionResult(
        is_clinical_diagnosis=False,
        score=score,
        band=band,
        summary=BAND_SUMMARIES[band],
        notice=(
            "Educational reflection only (0-10 Fagerstrom-informed scale). "
            f"{NON_CLINICAL_NOTICE}"
        ),
    )


def calculate_financial_projection(
    baseline_cpd: int,
    pack_size: int,
    pack_cost: float,
) -> dict[str, float]:
    """Compute daily, weekly, monthly (30d), and yearly (365d) smoking spend."""
    cost_per_cigarette = pack_cost / max(pack_size, 1)
    daily_cost = round(baseline_cpd * cost_per_cigarette, 2)
    return {
        "cost_per_cigarette": round(cost_per_cigarette, 2),
        "daily_cost": daily_cost,
        "weekly_cost": round(daily_cost * 7, 2),
        "monthly_cost": round(daily_cost * 30, 2),
        "yearly_cost": round(daily_cost * 365, 2),
    }
