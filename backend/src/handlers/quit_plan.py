"""Personalized Quit Plan and compassionate setback-reset Lambda handler."""

import uuid
from datetime import UTC, datetime
from typing import Any

from breakloop.assessment import calculate_financial_projection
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
from breakloop.schemas import (
    CheckInType,
    DataProvenance,
    QuitPlanUpdateRequest,
    SetbackResetRequest,
)
from pydantic import ValidationError


def _extract_path(event: dict[str, Any]) -> str:
    return str(
        event.get("rawPath")
        or event.get("path")
        or (event.get("requestContext") or {}).get("http", {}).get("path", "")
    )


def lambda_handler(
    event: dict[str, Any],
    context: Any,
    repo: BreakLoopRepository | None = None,
) -> dict[str, Any]:
    """Handle GET/PUT /api/v1/quit-plan and POST /api/v1/quit-plan/setback-reset."""
    settings = Settings.from_env()
    user, auth_err = authenticate_event(event, settings)
    if auth_err or not user:
        return auth_err  # type: ignore[return-value]

    store = repo or get_repository(settings)
    method = get_http_method(event)
    path = _extract_path(event)

    if method == "POST" and path.endswith("/setback-reset"):
        return _handle_setback_reset(event, user.user_id, store)

    if method == "GET":
        plan = store.get_quit_plan(user.user_id)
        if not plan:
            return error_response(
                404,
                "quit_plan_not_found",
                "Complete onboarding first to initialize your quit plan.",
            )
        projections = calculate_financial_projection(
            int(plan["baseline_cpd"]),
            int(plan["pack_size"]),
            float(plan["pack_cost"]),
        )
        return json_response(
            200,
            {
                "quit_plan": plan,
                "projections": projections,
                "notice": NON_CLINICAL_NOTICE,
            },
        )

    if method == "PUT":
        payload, parse_err = parse_json_body(event)
        if parse_err or payload is None:
            return parse_err  # type: ignore[return-value]

        try:
            req = QuitPlanUpdateRequest.model_validate(payload)
        except ValidationError as exc:
            return validation_error_response(exc)

        existing = store.get_quit_plan(user.user_id)
        now_iso = datetime.now(UTC).isoformat()
        quit_date_iso = req.quit_date.isoformat()

        plan_record = {
            "user_id": user.user_id,
            "quit_strategy": req.quit_strategy.value,
            "quit_date": quit_date_iso,
            "baseline_cpd": req.baseline_cpd,
            "pack_size": req.pack_size,
            "pack_cost": req.pack_cost,
            "currency": req.currency.value,
            "target_cpd": req.target_cpd,
            "primary_triggers": req.primary_triggers,
            "motivations": req.motivations,
            "if_then_rules": [rule.model_dump(mode="json") for rule in req.if_then_rules],
            "active_streak_started_at": (
                existing.get("active_streak_started_at")
                if existing and existing.get("active_streak_started_at")
                else f"{quit_date_iso}T00:00:00+00:00"
            ),
            "setback_count": existing.get("setback_count", 0) if existing else 0,
            "updated_at": now_iso,
        }
        store.put_quit_plan(plan_record)
        projections = calculate_financial_projection(
            req.baseline_cpd, req.pack_size, req.pack_cost
        )
        return json_response(
            200,
            {
                "quit_plan": plan_record,
                "projections": projections,
                "notice": NON_CLINICAL_NOTICE,
            },
        )

    return error_response(405, "method_not_allowed", f"Method {method} not allowed.")


def _handle_setback_reset(
    event: dict[str, Any],
    user_id: str,
    store: BreakLoopRepository,
) -> dict[str, Any]:
    plan = store.get_quit_plan(user_id)
    if not plan:
        return error_response(
            404,
            "quit_plan_not_found",
            "Complete onboarding first before logging a plan reset.",
        )

    payload, parse_err = parse_json_body(event)
    if parse_err or payload is None:
        return parse_err  # type: ignore[return-value]

    try:
        req = SetbackResetRequest.model_validate(payload)
    except ValidationError as exc:
        return validation_error_response(exc)

    now = datetime.now(UTC)
    occurred = req.occurred_at or now
    if occurred.tzinfo is None:
        occurred = occurred.replace(tzinfo=UTC)
    occurred_iso = occurred.astimezone(UTC).isoformat()

    checkin_id = uuid.uuid4().hex[:12]
    slip_record = {
        "user_id": user_id,
        "checkin_id": checkin_id,
        "checkin_key": f"{occurred_iso}#{checkin_id}",
        "checkin_type": CheckInType.SMOKED.value,
        "intensity": 7,
        "trigger": req.trigger.strip(),
        "mood": "reflecting",
        "note": req.reflection_note.strip(),
        "occurred_at": occurred_iso,
        "provenance": DataProvenance.MANUAL_ENTRY.value,
        "created_at": now.isoformat(),
    }
    store.put_checkin(slip_record)

    updated_plan = dict(plan)
    updated_plan["setback_count"] = int(plan.get("setback_count", 0)) + 1
    if req.reset_streak_timer:
        updated_plan["active_streak_started_at"] = now.isoformat()
    if req.adjusted_target_cpd is not None:
        updated_plan["target_cpd"] = req.adjusted_target_cpd
    updated_plan["updated_at"] = now.isoformat()
    store.put_quit_plan(updated_plan)

    return json_response(
        200,
        {
            "quit_plan": updated_plan,
            "logged_checkin": slip_record,
            "supportive_message": (
                "Thank you for checking in honestly. A slip is information about "
                "what needed extra support—not failure. Your next smoke-free hour "
                "starts right now."
            ),
            "notice": NON_CLINICAL_NOTICE,
        },
    )
