"""Onboarding and Fagerstrom-informed dependence reflection Lambda handler."""

from datetime import UTC, datetime
from typing import Any

from breakloop.assessment import (
    calculate_dependence_reflection,
    calculate_financial_projection,
)
from breakloop.auth import authenticate_event
from breakloop.config import Settings
from breakloop.health_safety import NON_CLINICAL_NOTICE
from breakloop.repository import BreakLoopRepository, get_repository
from breakloop.responses import (
    error_response,
    get_http_method,
    json_response,
    parse_json_body,
    validation_error_response,
)
from breakloop.schemas import OnboardingRequest, QuitStrategy
from pydantic import ValidationError


def _default_rules_for_triggers(triggers: list[str]) -> list[dict[str, str]]:
    defaults = {
        "Morning coffee": "Pair coffee with a glass of cold water and 5 slow breaths.",
        "Work stress": "Step away for a 2-minute stretch or 4-4-6 breathing reset.",
        "After meals": "Brush teeth or chew sugar-free mint gum right after eating.",
        "Social gatherings": "Hold a sparkling drink and text your Support Circle if tempted.",
        "Commuting": "Queue a favorite podcast or keep hands busy with a stress ball.",
        "Boredom": "Take a brisk 5-minute walk or switch environments immediately.",
    }
    return [
        {
            "trigger": trigger,
            "action": defaults.get(
                trigger,
                "Pause for 3 minutes, drink water, and ride out the urge wave.",
            ),
        }
        for trigger in triggers[:5]
    ]


def lambda_handler(
    event: dict[str, Any],
    context: Any,
    repo: BreakLoopRepository | None = None,
) -> dict[str, Any]:
    """Handle GET and PUT /api/v1/onboarding."""
    settings = Settings.from_env()
    user, auth_err = authenticate_event(event, settings)
    if auth_err or not user:
        return auth_err  # type: ignore[return-value]

    store = repo or get_repository(settings)
    method = get_http_method(event)

    if method == "GET":
        profile = store.get_user_profile(user.user_id)
        plan = store.get_quit_plan(user.user_id)
        return json_response(
            200,
            {
                "onboarded": bool(profile and profile.get("onboarding_completed")),
                "profile": profile,
                "quit_plan": plan,
                "notice": NON_CLINICAL_NOTICE,
            },
        )

    if method != "PUT":
        return error_response(405, "method_not_allowed", f"Method {method} not allowed.")

    payload, parse_err = parse_json_body(event)
    if parse_err or payload is None:
        return parse_err  # type: ignore[return-value]

    try:
        req = OnboardingRequest.model_validate(payload)
    except ValidationError as exc:
        return validation_error_response(exc)

    now_iso = datetime.now(UTC).isoformat()
    reflection = calculate_dependence_reflection(
        req.fagerstrom,
        req.cigarettes_per_day,
    )

    profile_record = {
        "user_id": user.user_id,
        "email": user.email,
        "display_name": req.display_name,
        "years_smoked": req.years_smoked,
        "cigarettes_per_day": req.cigarettes_per_day,
        "pack_size": req.pack_size,
        "pack_cost": req.pack_cost,
        "currency": req.currency.value,
        "past_quit_attempts": req.past_quit_attempts,
        "fagerstrom": req.fagerstrom.model_dump(mode="json"),
        "dependence_reflection": reflection.model_dump(mode="json"),
        "onboarding_completed": True,
        "updated_at": now_iso,
    }
    store.put_user_profile(profile_record)

    existing_plan = store.get_quit_plan(user.user_id)
    target_cpd = (
        0
        if req.quit_strategy == QuitStrategy.COLD_TURKEY
        else (req.target_cpd if req.target_cpd is not None else max(1, req.cigarettes_per_day // 2))
    )
    quit_date_iso = req.quit_date.isoformat()

    plan_record = {
        "user_id": user.user_id,
        "quit_strategy": req.quit_strategy.value,
        "quit_date": quit_date_iso,
        "baseline_cpd": req.cigarettes_per_day,
        "pack_size": req.pack_size,
        "pack_cost": req.pack_cost,
        "currency": req.currency.value,
        "target_cpd": target_cpd,
        "primary_triggers": req.primary_triggers,
        "motivations": req.motivations,
        "if_then_rules": (
            existing_plan.get("if_then_rules")
            if existing_plan and existing_plan.get("if_then_rules")
            else _default_rules_for_triggers(req.primary_triggers)
        ),
        "active_streak_started_at": (
            existing_plan.get("active_streak_started_at")
            if existing_plan and existing_plan.get("active_streak_started_at")
            else f"{quit_date_iso}T00:00:00+00:00"
        ),
        "setback_count": existing_plan.get("setback_count", 0) if existing_plan else 0,
        "updated_at": now_iso,
    }
    store.put_quit_plan(plan_record)

    projections = calculate_financial_projection(
        req.cigarettes_per_day, req.pack_size, req.pack_cost
    )

    return json_response(
        200,
        {
            "onboarded": True,
            "profile": profile_record,
            "dependence_reflection": reflection.model_dump(mode="json"),
            "quit_plan": plan_record,
            "projections": projections,
            "notice": NON_CLINICAL_NOTICE,
        },
    )
