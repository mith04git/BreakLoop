"""Craving Rescue session and idempotent feedback Lambda handler."""

import uuid
from datetime import UTC, datetime
from typing import Any

from breakloop.auth import authenticate_event
from breakloop.config import Settings
from breakloop.health_safety import NON_CLINICAL_NOTICE
from breakloop.integrations import SupportCircleNotifier
from breakloop.interventions import rank_interventions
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
    CravingSessionCreateRequest,
    CravingSessionStatus,
    CravingSessionUpdateRequest,
    DataProvenance,
    InterventionAttemptStatus,
    InterventionFeedbackRequest,
)
from pydantic import ValidationError


def _extract_path(event: dict[str, Any]) -> str:
    return str(
        event.get("rawPath")
        or event.get("path")
        or (event.get("requestContext") or {}).get("http", {}).get("path", "")
    )


def _extract_session_id(event: dict[str, Any]) -> str | None:
    path_params = event.get("pathParameters") or {}
    if path_params.get("session_id"):
        return str(path_params["session_id"])

    parts = [p for p in _extract_path(event).split("/") if p]
    if "craving-sessions" in parts:
        idx = parts.index("craving-sessions")
        if idx + 1 < len(parts):
            return parts[idx + 1]
    return None


def _sync_linked_checkin(
    *,
    store: BreakLoopRepository,
    user_id: str,
    session: dict[str, Any],
    smoked: bool,
) -> str:
    """Create or update the single CheckIn record linked to this craving session."""
    existing_checkin_id = session.get("linked_checkin_id")
    checkin_id = str(existing_checkin_id or uuid.uuid4().hex[:12])
    occurred_iso = str(session["started_at"])
    checkin_key = str(
        session.get("linked_checkin_key") or f"{occurred_iso}#{checkin_id}"
    )

    record = {
        "user_id": user_id,
        "checkin_id": checkin_id,
        "checkin_key": checkin_key,
        "checkin_type": (
            CheckInType.SMOKED.value if smoked else CheckInType.CRAVING_RESISTED.value
        ),
        "intensity": int(session["initial_intensity"]),
        "trigger": str(session["trigger"]),
        "mood": str(session["mood"]),
        "note": str(session.get("notes", "")),
        "occurred_at": occurred_iso,
        "provenance": DataProvenance.MANUAL_ENTRY.value,
        "session_id": session["session_id"],
        "created_at": datetime.now(UTC).isoformat(),
    }
    store.put_checkin(record)
    session["linked_checkin_id"] = checkin_id
    session["linked_checkin_key"] = checkin_key
    return checkin_id


def lambda_handler(
    event: dict[str, Any],
    context: Any,
    repo: BreakLoopRepository | None = None,
) -> dict[str, Any]:
    """Handle /api/v1/craving-sessions endpoints."""
    settings = Settings.from_env()
    user, auth_err = authenticate_event(event, settings)
    if auth_err or not user:
        return auth_err  # type: ignore[return-value]

    store = repo or get_repository(settings)
    method = get_http_method(event)
    path = _extract_path(event)
    session_id = _extract_session_id(event)

    if method == "POST" and session_id and path.endswith("/feedback"):
        return _handle_feedback(event, user.user_id, session_id, store, settings)

    if method == "GET" and not session_id:
        sessions = store.list_craving_sessions(user.user_id, limit=100)
        return json_response(200, {"sessions": sessions, "count": len(sessions)})

    if method == "POST" and not session_id:
        return _handle_create_session(event, user.user_id, store)

    if not session_id:
        return error_response(400, "missing_session_id", "Session ID is required.")

    existing = store.get_craving_session(user.user_id, session_id)
    if not existing:
        return error_response(404, "session_not_found", "Craving session not found.")

    if method == "GET":
        attempts = store.list_intervention_attempts(
            user.user_id, session_id=session_id, limit=50
        )
        return json_response(
            200,
            {
                "session": existing,
                "attempts": attempts,
            },
        )

    if method == "PATCH":
        return _handle_update_session(event, user.user_id, existing, store)

    if method == "DELETE":
        linked_checkin_id = existing.get("linked_checkin_id")
        if linked_checkin_id:
            store.delete_checkin(user.user_id, str(linked_checkin_id))
        store.delete_craving_session(user.user_id, session_id)
        return json_response(200, {"deleted": True, "session_id": session_id})

    return error_response(405, "method_not_allowed", f"Method {method} not allowed.")


def _handle_create_session(
    event: dict[str, Any],
    user_id: str,
    store: BreakLoopRepository,
) -> dict[str, Any]:
    payload, parse_err = parse_json_body(event)
    if parse_err or payload is None:
        return parse_err  # type: ignore[return-value]

    try:
        req = CravingSessionCreateRequest.model_validate(payload)
    except ValidationError as exc:
        return validation_error_response(exc)

    now = datetime.now(UTC)
    occurred = req.occurred_at or now
    if occurred.tzinfo is None:
        occurred = occurred.replace(tzinfo=UTC)
    started_iso = occurred.astimezone(UTC).isoformat()

    session_id = uuid.uuid4().hex[:12]
    session_record = {
        "user_id": user_id,
        "session_id": session_id,
        "session_key": f"{started_iso}#{session_id}",
        "initial_intensity": req.intensity,
        "current_intensity": req.intensity,
        "trigger": req.trigger,
        "mood": req.mood,
        "notes": req.notes.strip(),
        "started_at": started_iso,
        "session_context": req.session_context.model_dump(mode="json"),
        "status": CravingSessionStatus.ACTIVE.value,
        "smoked": None,
        "linked_checkin_id": None,
        "linked_checkin_key": None,
        "updated_at": now.isoformat(),
    }
    store.put_craving_session(session_record)

    quit_plan = store.get_quit_plan(user_id)
    history = store.list_intervention_attempts(user_id, limit=200)
    recs = rank_interventions(
        trigger=req.trigger,
        intensity=req.intensity,
        mood=req.mood,
        preferred_categories=req.session_context.preferred_categories,
        motivations=quit_plan.get("motivations", []) if quit_plan else [],
        history=history,
        session_id=session_id,
        event_context=req.session_context.event_context,
    )

    return json_response(
        201,
        {
            "session": session_record,
            "recommendation_bundle": recs,
            "notice": NON_CLINICAL_NOTICE,
        },
    )


def _handle_update_session(
    event: dict[str, Any],
    user_id: str,
    existing: dict[str, Any],
    store: BreakLoopRepository,
) -> dict[str, Any]:
    payload, parse_err = parse_json_body(event)
    if parse_err or payload is None:
        return parse_err  # type: ignore[return-value]

    try:
        req = CravingSessionUpdateRequest.model_validate(payload)
    except ValidationError as exc:
        return validation_error_response(exc)

    updated = dict(existing)
    if req.intensity is not None:
        updated["initial_intensity"] = req.intensity
    if req.current_intensity is not None:
        updated["current_intensity"] = req.current_intensity
    if req.trigger is not None:
        updated["trigger"] = req.trigger.strip()
    if req.mood is not None:
        updated["mood"] = req.mood.strip()
    if req.notes is not None:
        updated["notes"] = req.notes.strip()
    if req.status is not None:
        updated["status"] = req.status.value
    if req.smoked is not None:
        updated["smoked"] = req.smoked
        _sync_linked_checkin(
            store=store,
            user_id=user_id,
            session=updated,
            smoked=req.smoked,
        )

    updated["updated_at"] = datetime.now(UTC).isoformat()
    store.put_craving_session(updated)
    return json_response(200, {"session": updated})


def _handle_feedback(
    event: dict[str, Any],
    user_id: str,
    session_id: str,
    store: BreakLoopRepository,
    settings: Settings,
) -> dict[str, Any]:
    session = store.get_craving_session(user_id, session_id)
    if not session:
        return error_response(404, "session_not_found", "Craving session not found.")

    payload, parse_err = parse_json_body(event)
    if parse_err or payload is None:
        return parse_err  # type: ignore[return-value]

    try:
        req = InterventionFeedbackRequest.model_validate(payload)
    except ValidationError as exc:
        return validation_error_response(exc)

    attempt = store.get_intervention_attempt(user_id, req.attempt_id)
    if not attempt or attempt.get("session_id") != session_id:
        return error_response(
            404,
            "attempt_not_found",
            "Intervention attempt not found for this craving session.",
        )

    existing_feedback = attempt.get("feedback")
    if isinstance(existing_feedback, dict):
        if existing_feedback.get("idempotency_key") == req.idempotency_key:
            quit_plan = store.get_quit_plan(user_id)
            history = store.list_intervention_attempts(user_id, limit=200)
            recs = rank_interventions(
                trigger=str(session["trigger"]),
                intensity=int(session.get("current_intensity", session["initial_intensity"])),
                mood=str(session["mood"]),
                motivations=quit_plan.get("motivations", []) if quit_plan else [],
                history=history,
                session_id=session_id,
            )
            return json_response(
                200,
                {
                    "idempotent_replay": True,
                    "session": session,
                    "attempt": attempt,
                    "recommendation_bundle": recs,
                    "supportive_message": (
                        "Feedback already recorded for this activity."
                    ),
                },
            )
        return error_response(
            409,
            "feedback_already_submitted",
            "Feedback was already submitted for this attempt.",
        )

    now_iso = datetime.now(UTC).isoformat()
    feedback_record = {
        "idempotency_key": req.idempotency_key,
        "post_intensity": req.post_intensity,
        "helped": req.helped.value,
        "smoked": req.smoked,
        "would_use_again": req.would_use_again,
        "needs_additional_support": req.needs_additional_support,
        "submitted_at": now_iso,
    }

    updated_attempt = dict(attempt)
    updated_attempt["status"] = InterventionAttemptStatus.COMPLETED.value
    if req.duration_seconds > 0:
        updated_attempt["duration_seconds"] = req.duration_seconds
    updated_attempt["feedback"] = feedback_record
    updated_attempt["updated_at"] = now_iso
    store.put_intervention_attempt(updated_attempt)

    updated_session = dict(session)
    updated_session["current_intensity"] = req.post_intensity
    updated_session["smoked"] = req.smoked
    updated_session["status"] = CravingSessionStatus.COMPLETED.value
    _sync_linked_checkin(
        store=store,
        user_id=user_id,
        session=updated_session,
        smoked=req.smoked,
    )
    updated_session["updated_at"] = now_iso
    store.put_craving_session(updated_session)

    quit_plan = store.get_quit_plan(user_id)
    history = store.list_intervention_attempts(user_id, limit=200)
    recs = rank_interventions(
        trigger=str(updated_session["trigger"]),
        intensity=req.post_intensity,
        mood=str(updated_session["mood"]),
        motivations=quit_plan.get("motivations", []) if quit_plan else [],
        history=history,
        session_id=session_id,
    )

    profile = store.get_user_profile(user_id)
    display_name = str((profile or {}).get("display_name") or "BreakLoop user")
    support_handoff = (
        SupportCircleNotifier(repo=store, settings=settings)
        .prepare_support_handoff(
            user_id=user_id,
            session_id=session_id,
            user_name=display_name,
            trigger_summary=str(updated_session.get("trigger", "")),
            user_note=str(updated_session.get("notes", "")),
            idempotency_key=f"craving-fb-{req.idempotency_key}",
        )
        .model_dump(mode="json")
        if req.needs_additional_support
        else None
    )

    supportive_message = (
        "Thank you for checking in honestly. Cravings take practice—you can try another activity anytime or adjust your plan without judgment."
        if req.smoked
        else "Craving session recorded. Taking a pause through an urge builds long-term confidence."
    )

    return json_response(
        200,
        {
            "idempotent_replay": False,
            "session": updated_session,
            "attempt": updated_attempt,
            "recommendation_bundle": recs,
            "support_handoff": support_handoff,
            "supportive_message": supportive_message,
            "notice": NON_CLINICAL_NOTICE,
        },
    )
