"""Evidence-informed intervention catalog and interpretable recommendation engine."""

import math
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from breakloop.health_safety import RECOMMENDATION_LIMITATION_NOTICE


@dataclass(frozen=True)
class InterventionDefinition:
    """Metadata describing an interactive Craving Rescue activity."""

    intervention_id: str
    title: str
    category: str
    short_description: str
    default_duration_seconds: int
    trigger_affinities: tuple[str, ...]
    ideal_intensity_range: tuple[int, int]
    evidence_basis: str


INTERVENTION_CATALOG: tuple[InterventionDefinition, ...] = (
    InterventionDefinition(
        intervention_id="paced_breathing",
        title="Guided 4-4-6 Breathing",
        category="breathing",
        short_description="Slow paced exhale breathing to calm acute physical arousal.",
        default_duration_seconds=120,
        trigger_affinities=("work stress", "stress", "anxious", "restless", "commuting"),
        ideal_intensity_range=(6, 10),
        evidence_basis="Slow diaphragmatic breathing supports autonomic down-regulation during acute urges.",
    ),
    InterventionDefinition(
        intervention_id="delay_countdown",
        title="Configurable Craving-Delay Countdown",
        category="delay",
        short_description="Set a 3 to 15 minute timer and let the urge wave crest and pass.",
        default_duration_seconds=300,
        trigger_affinities=("social gatherings", "morning coffee", "after meals", "work stress"),
        ideal_intensity_range=(4, 10),
        evidence_basis="Delaying for a few minutes uses the 'Delay' principle of the 4Ds coping framework.",
    ),
    InterventionDefinition(
        intervention_id="grounding_54321",
        title="5-4-3-2-1 Grounding & Release",
        category="grounding",
        short_description="Anchor attention in sensory cues and release jaw and shoulder tension.",
        default_duration_seconds=150,
        trigger_affinities=("work stress", "stress", "late evening unwind", "anxious"),
        ideal_intensity_range=(5, 10),
        evidence_basis="Sensory grounding shifts focus away from intrusive craving thoughts.",
    ),
    InterventionDefinition(
        intervention_id="quick_distraction",
        title="90-Second Pattern Reset",
        category="distraction",
        short_description="Short interactive focus sequence to occupy working memory.",
        default_duration_seconds=90,
        trigger_affinities=("boredom", "commuting", "late evening unwind"),
        ideal_intensity_range=(2, 7),
        evidence_basis="Brief visuospatial or cognitive tasks interrupt craving imagery loops.",
    ),
    InterventionDefinition(
        intervention_id="habit_replacement",
        title="Oral & Hand Habit Swap",
        category="replacement",
        short_description="Pick an immediate physical swap: cold water, mint, brisk walk, or fidget.",
        default_duration_seconds=90,
        trigger_affinities=("morning coffee", "after meals", "boredom", "commuting"),
        ideal_intensity_range=(1, 7),
        evidence_basis="Substituting hand-to-mouth routines eases conditioned situational cues.",
    ),
    InterventionDefinition(
        intervention_id="personal_why",
        title="Personal Reasons & Savings Anchor",
        category="reflection",
        short_description="Reconnect with your motivations and real smoke-free savings so far.",
        default_duration_seconds=60,
        trigger_affinities=("social gatherings", "boredom", "morning coffee"),
        ideal_intensity_range=(1, 7),
        evidence_basis="Values reconnection strengthens motivation during ambivalence.",
    ),
    InterventionDefinition(
        intervention_id="trusted_support_prep",
        title="Reach Out to Trusted Support",
        category="social_support",
        short_description="Prepare a quick message for a friend or view direct support steps.",
        default_duration_seconds=120,
        trigger_affinities=("social gatherings", "work stress", "late evening unwind"),
        ideal_intensity_range=(6, 10),
        evidence_basis="Social support reduces isolation during high-trigger moments.",
    ),
    InterventionDefinition(
        intervention_id="evidence_guide",
        title="2-Minute Craving Science & Quitlines",
        category="education",
        short_description="Understand the urge curve and open verified cessation support links.",
        default_duration_seconds=120,
        trigger_affinities=("after meals", "boredom"),
        ideal_intensity_range=(1, 5),
        evidence_basis="Psychoeducation normalizes temporary withdrawal urges without self-blame.",
    ),
)

CATALOG_BY_ID: dict[str, InterventionDefinition] = {
    item.intervention_id: item for item in INTERVENTION_CATALOG
}


def get_intervention_catalog() -> list[dict[str, Any]]:
    """Return serializable metadata for all supported interactive activities."""
    return [
        {
            "intervention_id": item.intervention_id,
            "title": item.title,
            "category": item.category,
            "short_description": item.short_description,
            "default_duration_seconds": item.default_duration_seconds,
            "evidence_basis": item.evidence_basis,
        }
        for item in INTERVENTION_CATALOG
    ]


def _parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value)
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)
    except ValueError:
        return None


def _compute_trigger_fit(item: InterventionDefinition, trigger: str, mood: str) -> float:
    norm_trigger = trigger.strip().lower()
    norm_mood = mood.strip().lower()
    if any(aff == norm_trigger for aff in item.trigger_affinities):
        return 0.30
    if any(aff in norm_trigger or norm_trigger in aff for aff in item.trigger_affinities):
        return 0.24
    if any(aff == norm_mood for aff in item.trigger_affinities):
        return 0.16
    return 0.08


def _compute_intensity_fit(item: InterventionDefinition, intensity: int) -> float:
    low, high = item.ideal_intensity_range
    if low <= intensity <= high:
        return 0.24
    distance = min(abs(intensity - low), abs(intensity - high))
    return max(0.04, 0.24 - (distance * 0.05))


def _compute_preference_fit(
    item: InterventionDefinition,
    preferred_categories: list[str],
    motivations: list[str],
    event_context: str | None,
) -> float:
    score = 0.0
    normalized_prefs = {p.strip().lower() for p in preferred_categories if p.strip()}
    if item.category in normalized_prefs or item.intervention_id in normalized_prefs:
        score += 0.16

    joined_motivations = " ".join(motivations).lower()
    if item.intervention_id == "personal_why" and (
        "saving" in joined_motivations
        or "family" in joined_motivations
        or "loved" in joined_motivations
        or "health" in joined_motivations
    ):
        score += 0.07

    if event_context and item.intervention_id in (
        "delay_countdown",
        "trusted_support_prep",
        "habit_replacement",
    ):
        score += 0.06

    return round(min(score, 0.22), 4)


def rank_interventions(
    *,
    trigger: str,
    intensity: int,
    mood: str = "steady",
    preferred_categories: list[str] | None = None,
    motivations: list[str] | None = None,
    history: list[dict[str, Any]] | None = None,
    session_id: str | None = None,
    event_context: str | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """
    Rank coping activities using an interpretable weighted heuristic (no LLM).

    Signals combined:
    - trigger_fit (0.08 .. 0.30)
    - intensity_fit (0.04 .. 0.24)
    - preference_fit (0.00 .. 0.22)
    - feedback_helpfulness (-0.22 .. +0.26, Bayesian smoothed from past ratings)
    - intensity_reduction (-0.12 .. +0.20, average pre-minus-post craving drop)
    - recency_adjustment (-0.25 .. 0.00, avoids repeating same activity back-to-back)
    - exploration_bonus (0.00 .. 0.14, restrained UCB exploration for untried activities)
    """
    current_time = now or datetime.now(UTC)
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=UTC)

    prefs = preferred_categories or []
    user_motivations = motivations or []
    attempts_history = history or []

    # Aggregate historical stats per intervention_id
    stats: dict[str, dict[str, Any]] = {}
    total_feedback_attempts = 0

    for attempt in attempts_history:
        iid = str(attempt.get("intervention_id", ""))
        if iid not in CATALOG_BY_ID:
            continue
        bucket = stats.setdefault(
            iid,
            {
                "attempts": 0,
                "positive_weight": 0.0,
                "negative_weight": 0.0,
                "deltas": [],
                "latest_at": None,
                "used_in_session": False,
            },
        )
        bucket["attempts"] += 1
        if session_id and attempt.get("session_id") == session_id:
            bucket["used_in_session"] = True

        ts = _parse_dt(str(attempt.get("started_at") or attempt.get("created_at") or ""))
        if ts and (bucket["latest_at"] is None or ts > bucket["latest_at"]):
            bucket["latest_at"] = ts

        feedback = attempt.get("feedback")
        if isinstance(feedback, dict):
            total_feedback_attempts += 1
            helped = feedback.get("helped")
            would_reuse = bool(feedback.get("would_use_again", False))
            if helped == "helped":
                bucket["positive_weight"] += 1.0 + (0.25 if would_reuse else 0.0)
            elif helped == "somewhat":
                bucket["positive_weight"] += 0.45 + (0.15 if would_reuse else 0.0)
            elif helped == "did_not_help":
                bucket["negative_weight"] += 1.0

            pre_i = attempt.get("pre_intensity")
            post_i = feedback.get("post_intensity")
            if pre_i is not None and post_i is not None:
                bucket["deltas"].append(float(pre_i) - float(post_i))

    is_cold_start = total_feedback_attempts == 0
    total_attempts_all = sum(b["attempts"] for b in stats.values())

    ranked_items: list[dict[str, Any]] = []

    for item in INTERVENTION_CATALOG:
        item_stats = stats.get(item.intervention_id)
        item_attempts = item_stats["attempts"] if item_stats else 0

        trigger_fit = _compute_trigger_fit(item, trigger, mood)
        intensity_fit = _compute_intensity_fit(item, intensity)
        preference_fit = _compute_preference_fit(
            item, prefs, user_motivations, event_context
        )

        # Helpfulness score with Laplace smoothing (neutral prior when no feedback exists)
        if item_stats and (item_stats["positive_weight"] > 0 or item_stats["negative_weight"] > 0):
            pos = item_stats["positive_weight"]
            neg = item_stats["negative_weight"]
            smoothed = (pos + 1.0) / (pos + neg + 2.0)  # 0..1 around 0.5 prior
            feedback_helpfulness = round((smoothed - 0.5) * 0.52, 4)
        else:
            feedback_helpfulness = 0.0

        # Intensity delta score
        if item_stats and item_stats["deltas"]:
            avg_delta = sum(item_stats["deltas"]) / len(item_stats["deltas"])
            intensity_reduction = round(max(-0.12, min(0.20, avg_delta * 0.04)), 4)
        else:
            avg_delta = None
            intensity_reduction = 0.0

        # Recency penalty
        recency_adjustment = 0.0
        if item_stats:
            if item_stats["used_in_session"]:
                recency_adjustment = -0.25
            elif item_stats["latest_at"] is not None:
                hours_since = (current_time - item_stats["latest_at"]).total_seconds() / 3600.0
                if hours_since < 2.0:
                    recency_adjustment = -0.12
                elif hours_since < 8.0:
                    recency_adjustment = -0.05

        # Restrained UCB-like exploration bonus
        exploration_bonus = round(
            min(
                0.14,
                0.08 * math.sqrt(math.log(total_attempts_all + 2) / (item_attempts + 1)),
            ),
            4,
        )

        total_score = round(
            trigger_fit
            + intensity_fit
            + preference_fit
            + feedback_helpfulness
            + intensity_reduction
            + recency_adjustment
            + exploration_bonus,
            4,
        )

        # Build human-readable reasons
        reasons: list[str] = []
        if trigger_fit >= 0.24:
            reasons.append(f"Matched to your '{trigger.strip()}' trigger")
        if intensity_fit >= 0.20:
            reasons.append(f"Well-suited for intensity {intensity}/10")
        if preference_fit >= 0.14:
            reasons.append("Aligned with your preferred coping style")
        if feedback_helpfulness > 0.05:
            reasons.append("Previously rated helpful in your sessions")
        elif feedback_helpfulness < -0.05:
            reasons.append("Lowered in rank based on prior feedback")
        if avg_delta is not None and avg_delta >= 1.5:
            reasons.append(
                f"Previously lowered craving intensity by {avg_delta:.1f} points on average"
            )
        if recency_adjustment <= -0.20:
            reasons.append("Slightly deprioritized since you already tried it in this session")
        if is_cold_start and exploration_bonus >= 0.07:
            reasons.append("Suggested as an evidence-informed starting option")
        elif not is_cold_start and item_attempts == 0 and exploration_bonus >= 0.08:
            reasons.append("Restrained exploration pick so you can discover another effective option")

        if not reasons:
            reasons.append("Balanced evidence-informed fallback for your current check-in")

        ranked_items.append(
            {
                "intervention_id": item.intervention_id,
                "title": item.title,
                "category": item.category,
                "short_description": item.short_description,
                "default_duration_seconds": item.default_duration_seconds,
                "evidence_basis": item.evidence_basis,
                "score": total_score,
                "score_breakdown": {
                    "trigger_fit": trigger_fit,
                    "intensity_fit": intensity_fit,
                    "preference_fit": preference_fit,
                    "feedback_helpfulness": feedback_helpfulness,
                    "intensity_reduction": intensity_reduction,
                    "recency_adjustment": recency_adjustment,
                    "exploration_bonus": exploration_bonus,
                },
                "reasons": reasons,
                "previous_attempts": item_attempts,
            }
        )

    ranked_items.sort(key=lambda entry: entry["score"], reverse=True)

    return {
        "cold_start": is_cold_start,
        "total_historical_attempts": total_attempts_all,
        "recommendations": ranked_items,
        "algorithm": "interpretable_weighted_heuristic_v1",
        "is_clinically_validated": False,
        "notice": RECOMMENDATION_LIMITATION_NOTICE,
    }
