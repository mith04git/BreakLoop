"""Intervention attempt tracking Lambda handler."""

import uuid
from datetime import UTC, datetime
from typing import Any

from breakloop.auth import authenticate_event
from breakloop.config import Settings
from breakloop.interventions import CATALOG_BY_ID
from breakloop.repository import BreakLoopRepository, get_repository
from breakloop.responses import (
    error_response,
    get_http_method,
    json_response,
    parse_json_body,
    validation_error_response,
)
from breakloop.schemas import (
    InterventionAttemptCreateRequest,
    InterventionAttemptUpdateRequest,
)
from pydantic import ValidationError


def _extract_attempt_id(event: dict[str, Any]) -> str | None:
    path_params = event.get("pathParameters") or {}
    if path_params.get("attempt_id"):
        return str(path_params["attempt_id"])
    raw_path = str(
        event.get("rawPath")
        or event.get("path")
        or (event.get("requestContext") or {}).get("http", {}).get("path", "")
    )
    parts = [p for p in raw_path.split("/") if p]
    if "attempts" in parts:
        idx = parts.index("attempts")
        if idx + 1 < len(parts):
            return parts[idx + 1]
    return None


def lambda_handler(
    event: dict[str, Any],
    context: Any,
    repo: BreakLoopRepository | None = None,
) -> dict[str, Any]:
    """Handle GET/POST /api/v1/interventions/attempts and PATCH /attempts/{attempt_id}."""
    settings = Settings.from_env()
    user, auth_err = authenticate_event(event, settings)
    if auth_err or not user:
        return auth_err  # type: ignore[return-value]

    store = repo or get_repository(settings)
    method = get_http_method(event)
    attempt_id = _extract_attempt_id(event)

    if method == "GET" and not attempt_id:
        query_params = event.get("queryStringParameters") or {}
        session_id = query_params.get("session_id")
        items = store.list_intervention_attempts(
            user.user_id,
            session_id=str(session_id) if session_id else None,
            limit=200,
        )
        return json_response(200, {"attempts": items, "count": len(items)})

    if method == "POST" and not attempt_id:
        payload, parse_err = parse_json_body(event)
        if parse_err or payload is None:
            return parse_err  # type: ignore[return-value]

        try:
            req = InterventionAttemptCreateRequest.model_validate(payload)
        except ValidationError as exc:
            return validation_error_response(exc)

        session = store.get_craving_session(user.user_id, req.session_id)
        if not session:
            return error_response(
                404, "session_not_found", "Craving session not found."
            )

        if req.intervention_id not in CATALOG_BY_ID:
            return error_response(
                422,
                "invalid_intervention_id",
                f"Unknown intervention '{req.intervention_id}'.",
            )

        now_iso = datetime.now(UTC).isoformat()
        new_attempt_id = uuid.uuid4().hex[:12]
        definition = CATALOG_BY_ID[req.intervention_id]
        record = {
            "user_id": user.user_id,
            "attempt_id": new_attempt_id,
            "attempt_key": f"{now_iso}#{new_attempt_id}",
            "session_id": req.session_id,
            "intervention_id": req.intervention_id,
            "category": definition.category,
            "title": definition.title,
            "status": req.status.value,
            "duration_seconds": req.duration_seconds,
            "pre_intensity": int(
                session.get("current_intensity", session["initial_intensity"])
            ),
            "trigger": str(session["trigger"]),
            "started_at": now_iso,
            "updated_at": now_iso,
            "feedback": None,
        }
        store.put_intervention_attempt(record)
        return json_response(201, {"attempt": record})

    if method == "PATCH" and attempt_id:
        existing = store.get_intervention_attempt(user.user_id, attempt_id)
        if not existing:
            return error_response(
                404, "attempt_not_found", "Intervention attempt not found."
            )

        payload, parse_err = parse_json_body(event)
        if parse_err or payload is None:
            return parse_err  # type: ignore[return-value]

        try:
            req = InterventionAttemptUpdateRequest.model_validate(payload)
        except ValidationError as exc:
            return validation_error_response(exc)

        updated = dict(existing)
        updated["status"] = req.status.value
        updated["duration_seconds"] = req.duration_seconds
        updated["updated_at"] = datetime.now(UTC).isoformat()
        store.put_intervention_attempt(updated)
        return json_response(200, {"attempt": updated})

    return error_response(405, "method_not_allowed", f"Method {method} not allowed.")
