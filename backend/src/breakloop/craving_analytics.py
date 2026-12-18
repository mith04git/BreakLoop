"""Craving intelligence analytics computed strictly from persisted sessions and attempts."""

from collections import defaultdict
from datetime import UTC, datetime
from typing import Any

from breakloop.health_safety import NON_CLINICAL_NOTICE
from breakloop.interventions import CATALOG_BY_ID


def _time_of_day_bucket(iso_timestamp: str) -> str:
    try:
        parsed = datetime.fromisoformat(iso_timestamp)
        dt = parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)
        hour = dt.hour
    except ValueError:
        return "Evening (17–21)"

    if 5 <= hour < 12:
        return "Morning (05–11)"
    if 12 <= hour < 17:
        return "Afternoon (12–16)"
    if 17 <= hour < 22:
        return "Evening (17–21)"
    return "Night (22–04)"


TIME_BUCKETS_ORDER = (
    "Morning (05–11)",
    "Afternoon (12–16)",
    "Evening (17–21)",
    "Night (22–04)",
)


def compute_craving_analytics(
    *,
    sessions: list[dict[str, Any]],
    attempts: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compute real trigger, time-of-day, and intervention efficacy analytics."""
    total_sessions = len(sessions)
    completed_sessions = [s for s in sessions if s.get("status") == "completed"]
    managed_without_smoking = sum(
        1 for s in sessions if s.get("smoked") is False
    )
    slips_reported = sum(1 for s in sessions if s.get("smoked") is True)

    initial_intensities = [
        int(s["initial_intensity"])
        for s in sessions
        if s.get("initial_intensity") is not None
    ]
    avg_initial = (
        round(sum(initial_intensities) / len(initial_intensities), 1)
        if initial_intensities
        else None
    )

    # Top triggers
    trigger_groups: dict[str, list[int]] = defaultdict(list)
    tod_groups: dict[str, list[int]] = defaultdict(list)
    for session in sessions:
        trig = str(session.get("trigger", "Unspecified")).strip() or "Unspecified"
        intensity = int(session.get("initial_intensity", 5))
        trigger_groups[trig].append(intensity)
        bucket = _time_of_day_bucket(str(session.get("started_at", "")))
        tod_groups[bucket].append(intensity)

    top_triggers = sorted(
        [
            {
                "trigger": trig,
                "count": len(vals),
                "avg_intensity": round(sum(vals) / len(vals), 1),
            }
            for trig, vals in trigger_groups.items()
        ],
        key=lambda item: (-item["count"], -item["avg_intensity"]),
    )

    cravings_by_time_of_day = [
        {
            "bucket": bucket,
            "count": len(tod_groups[bucket]),
            "avg_intensity": (
                round(sum(tod_groups[bucket]) / len(tod_groups[bucket]), 1)
                if tod_groups[bucket]
                else 0.0
            ),
        }
        for bucket in TIME_BUCKETS_ORDER
    ]

    # Intervention completion & before/after deltas
    total_attempts = len(attempts)
    completed_attempts = sum(
        1 for a in attempts if a.get("status") == "completed"
    )
    completion_rate = (
        round((completed_attempts / total_attempts) * 100, 1)
        if total_attempts > 0
        else None
    )

    pre_scores: list[int] = []
    post_scores: list[int] = []
    deltas: list[float] = []

    by_intervention: dict[str, dict[str, Any]] = {}
    for attempt in attempts:
        iid = str(attempt.get("intervention_id", ""))
        if not iid:
            continue
        title = (
            CATALOG_BY_ID[iid].title
            if iid in CATALOG_BY_ID
            else iid.replace("_", " ").title()
        )
        entry = by_intervention.setdefault(
            iid,
            {
                "intervention_id": iid,
                "title": title,
                "attempts": 0,
                "completed": 0,
                "feedback_count": 0,
                "helped_count": 0,
                "deltas": [],
            },
        )
        entry["attempts"] += 1
        if attempt.get("status") == "completed":
            entry["completed"] += 1

        fb = attempt.get("feedback")
        if isinstance(fb, dict):
            entry["feedback_count"] += 1
            if fb.get("helped") == "helped":
                entry["helped_count"] += 1
            pre_i = attempt.get("pre_intensity")
            post_i = fb.get("post_intensity")
            if pre_i is not None and post_i is not None:
                pre_val = int(pre_i)
                post_val = int(post_i)
                pre_scores.append(pre_val)
                post_scores.append(post_val)
                delta = float(pre_val - post_val)
                deltas.append(delta)
                entry["deltas"].append(delta)

    most_helpful_interventions = sorted(
        [
            {
                "intervention_id": row["intervention_id"],
                "title": row["title"],
                "attempts": row["attempts"],
                "completed": row["completed"],
                "feedback_count": row["feedback_count"],
                "helped_count": row["helped_count"],
                "helpful_rate": (
                    round((row["helped_count"] / row["feedback_count"]) * 100, 1)
                    if row["feedback_count"] > 0
                    else None
                ),
                "avg_intensity_delta": (
                    round(sum(row["deltas"]) / len(row["deltas"]), 1)
                    if row["deltas"]
                    else None
                ),
            }
            for row in by_intervention.values()
        ],
        key=lambda item: (
            -(item["helpful_rate"] if item["helpful_rate"] is not None else -1),
            -item["completed"],
        ),
    )

    avg_pre = round(sum(pre_scores) / len(pre_scores), 1) if pre_scores else None
    avg_post = round(sum(post_scores) / len(post_scores), 1) if post_scores else None
    avg_delta = round(sum(deltas) / len(deltas), 1) if deltas else None

    min_recommended = 3
    has_sufficient = total_sessions >= min_recommended
    if total_sessions == 0:
        sufficiency_message = (
            "No craving rescue sessions recorded yet. Start a session to collect real trigger and coping analytics."
        )
    elif not has_sufficient:
        sufficiency_message = (
            f"Showing early patterns from {total_sessions} session(s). Log at least {min_recommended} sessions for stronger personal trends."
        )
    else:
        sufficiency_message = (
            f"Computed strictly from your {total_sessions} persisted craving rescue sessions."
        )

    return {
        "total_sessions": total_sessions,
        "completed_sessions": len(completed_sessions),
        "cravings_managed_without_smoking": managed_without_smoking,
        "slips_reported": slips_reported,
        "avg_craving_intensity": avg_initial,
        "before_after_intensity": {
            "sample_count": len(deltas),
            "avg_before": avg_pre,
            "avg_after": avg_post,
            "avg_delta": avg_delta,
        },
        "total_attempts": total_attempts,
        "completed_attempts": completed_attempts,
        "intervention_completion_rate": completion_rate,
        "top_triggers": top_triggers,
        "cravings_by_time_of_day": cravings_by_time_of_day,
        "most_helpful_interventions": most_helpful_interventions,
        "data_sufficiency": {
            "has_sufficient_sessions": has_sufficient,
            "minimum_recommended": min_recommended,
            "message": sufficiency_message,
        },
        "notice": NON_CLINICAL_NOTICE,
    }
