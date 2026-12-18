"""Pure computation helpers for the Recovery Dashboard."""

from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from typing import Any

from breakloop.assessment import calculate_financial_projection
from breakloop.health_safety import NON_CLINICAL_NOTICE
from breakloop.schemas import CheckInType


def _parse_iso_datetime(value: str) -> datetime:
    cleaned = value.replace("Z", "+00:00")
    parsed = datetime.fromisoformat(cleaned)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


def compute_dashboard_summary(
    *,
    profile: dict[str, Any] | None,
    quit_plan: dict[str, Any] | None,
    checkins: list[dict[str, Any]],
    now: datetime | None = None,
) -> dict[str, Any]:
    """Compute real recovery metrics strictly from persisted plan and check-ins."""
    current_time = now or datetime.now(UTC)
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=UTC)

    sorted_checkins = sorted(
        checkins,
        key=lambda item: item.get("occurred_at", ""),
        reverse=True,
    )

    resisted = [
        c for c in sorted_checkins if c.get("checkin_type") == CheckInType.CRAVING_RESISTED.value
    ]
    slips = [
        c for c in sorted_checkins if c.get("checkin_type") == CheckInType.SMOKED.value
    ]

    intensities = [
        int(c["intensity"]) for c in sorted_checkins if c.get("intensity") is not None
    ]
    avg_intensity = round(sum(intensities) / len(intensities), 1) if intensities else None

    # Build 14-day daily series from persisted check-ins only.
    today_date = current_time.date()
    start_window = today_date - timedelta(days=13)
    buckets: dict[date, dict[str, Any]] = defaultdict(
        lambda: {"resisted": 0, "slipped": 0, "intensities": []}
    )

    for item in sorted_checkins:
        occurred_str = item.get("occurred_at")
        if not occurred_str:
            continue
        occurred_dt = _parse_iso_datetime(str(occurred_str))
        day = occurred_dt.date()
        if start_window <= day <= today_date:
            if item.get("checkin_type") == CheckInType.CRAVING_RESISTED.value:
                buckets[day]["resisted"] += 1
            elif item.get("checkin_type") == CheckInType.SMOKED.value:
                buckets[day]["slipped"] += 1
            if item.get("intensity") is not None:
                buckets[day]["intensities"].append(int(item["intensity"]))

    daily_series = []
    for offset in range(14):
        day = start_window + timedelta(days=offset)
        bucket = buckets[day]
        day_intensities = bucket["intensities"]
        daily_series.append(
            {
                "date": day.isoformat(),
                "label": day.strftime("%b %d"),
                "resisted": bucket["resisted"],
                "slipped": bucket["slipped"],
                "avg_intensity": (
                    round(sum(day_intensities) / len(day_intensities), 1)
                    if day_intensities
                    else 0.0
                ),
            }
        )

    if not quit_plan:
        return {
            "has_quit_plan": False,
            "profile": profile,
            "active_plan": None,
            "streak_days": 0,
            "streak_hours": 0,
            "cigarettes_avoided": 0,
            "money_saved": 0.0,
            "currency": profile.get("currency", "INR") if profile else "INR",
            "total_resisted": len(resisted),
            "total_slips": len(slips),
            "avg_craving_intensity": avg_intensity,
            "daily_series": daily_series,
            "recent_checkins": sorted_checkins[:15],
            "projections": None,
            "notice": NON_CLINICAL_NOTICE,
        }

    baseline_cpd = int(quit_plan.get("baseline_cpd", 0))
    pack_size = int(quit_plan.get("pack_size", 20))
    pack_cost = float(quit_plan.get("pack_cost", 0.0))
    currency = str(quit_plan.get("currency", "INR"))

    # Streak anchors on the later of active_streak_started_at or most recent slip check-in.
    streak_anchor = _parse_iso_datetime(
        str(quit_plan.get("active_streak_started_at") or f"{quit_plan['quit_date']}T00:00:00+00:00")
    )
    for slip in slips:
        if slip.get("occurred_at"):
            slip_dt = _parse_iso_datetime(str(slip["occurred_at"]))
            if slip_dt > streak_anchor and slip_dt <= current_time:
                streak_anchor = slip_dt

    elapsed_streak_seconds = max(0.0, (current_time - streak_anchor).total_seconds())
    streak_days = int(elapsed_streak_seconds // 86400)
    streak_hours = int((elapsed_streak_seconds % 86400) // 3600)

    # Avoided cigarettes & money saved computed from quit_date baseline minus logged slips since quit_date.
    quit_start_dt = _parse_iso_datetime(f"{quit_plan['quit_date']}T00:00:00+00:00")
    elapsed_plan_days = max(0.0, (current_time - quit_start_dt).total_seconds() / 86400.0)
    slips_since_quit = sum(
        1
        for slip in slips
        if slip.get("occurred_at")
        and _parse_iso_datetime(str(slip["occurred_at"])) >= quit_start_dt
    )
    expected_baseline = int(elapsed_plan_days * baseline_cpd)
    cigarettes_avoided = max(0, expected_baseline - slips_since_quit)

    projections = calculate_financial_projection(baseline_cpd, pack_size, pack_cost)
    money_saved = round(cigarettes_avoided * projections["cost_per_cigarette"], 2)

    return {
        "has_quit_plan": True,
        "profile": profile,
        "active_plan": quit_plan,
        "streak_days": streak_days,
        "streak_hours": streak_hours,
        "cigarettes_avoided": cigarettes_avoided,
        "money_saved": money_saved,
        "currency": currency,
        "total_resisted": len(resisted),
        "total_slips": len(slips),
        "avg_craving_intensity": avg_intensity,
        "daily_series": daily_series,
        "recent_checkins": sorted_checkins[:15],
        "projections": projections,
        "notice": NON_CLINICAL_NOTICE,
    }
