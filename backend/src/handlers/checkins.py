"""Craving and slip check-in Lambda handler."""

import uuid
from datetime import UTC, datetime
from typing import Any

from breakloop.auth import authenticate_event
from breakloop.config import Settings
from breakloop.repository import BreakLoopRepository, get_repository
from breakloop.responses import (
    error_response,
    get_http_method,
    json_response,
    parse_json_body,
    validation_error_response,
)
from breakloop.schemas import CheckInCreateRequest, CheckInType
from pydantic import ValidationError


def _extract_checkin_id(event: dict[str, Any]) -> str | None:
    path_params = event.get("pathParameters") or {}
    if path_params.get("checkin_id"):
        return str(path_params["checkin_id"])

    raw_path = str(
        event.get("rawPath")
        or event.get("path")
        or (event.get("requestContext") or {}).get("http", {}).get("path", "")
    )
    parts = [p for p in raw_path.split("/") if p]
    if len(parts) >= 4 and parts[-2] == "check-ins":
        return parts[-1]
    return None


def lambda_handler(
    event: dict[str, Any],
    context: Any,
    repo: BreakLoopRepository | None = None,
) -> dict[str, Any]:
    """Handle GET, POST, and DELETE /api/v1/check-ins."""
    settings = Settings.from_env()
    user, auth_err = authenticate_event(event, settings)
    if auth_err or not user:
        return auth_err  # type: ignore[return-value]

    store = repo or get_repository(settings)
    method = get_http_method(event)

    if method == "GET":
        items = store.list_checkins(user.user_id, limit=100)
        return json_response(200, {"checkins": items, "count": len(items)})

    if method == "POST":
        payload, parse_err = parse_json_body(event)
        if parse_err or payload is None:
            return parse_err  # type: ignore[return-value]

        try:
            req = CheckInCreateRequest.model_validate(payload)
        except ValidationError as exc:
            return validation_error_response(exc)

        now = datetime.now(UTC)
        occurred = req.occurred_at or now
        if occurred.tzinfo is None:
            occurred = occurred.replace(tzinfo=UTC)
        occurred_iso = occurred.astimezone(UTC).isoformat()

        checkin_id = uuid.uuid4().hex[:12]
        record = {
            "user_id": user.user_id,
            "checkin_id": checkin_id,
            "checkin_key": f"{occurred_iso}#{checkin_id}",
            "checkin_type": req.checkin_type.value,
            "intensity": req.intensity,
            "trigger": req.trigger.strip(),
            "mood": req.mood.strip(),
            "note": req.note.strip(),
            "occurred_at": occurred_iso,
            "provenance": req.provenance.value,
            "created_at": now.isoformat(),
        }
        store.put_checkin(record)

        encouragement = (
            "Craving logged and ridden out. Every urge you pause through weakens the habit loop."
            if req.checkin_type == CheckInType.CRAVING_RESISTED
            else "Logged without judgment. Notice what triggered this moment so your plan can adapt."
        )
        return json_response(
            201,
            {
                "checkin": record,
                "encouragement": encouragement,
            },
        )

    if method == "DELETE":
        checkin_id = _extract_checkin_id(event)
        if not checkin_id:
            return error_response(400, "missing_checkin_id", "Check-in ID is required.")
        deleted = store.delete_checkin(user.user_id, checkin_id)
        if not deleted:
            return error_response(404, "checkin_not_found", "Check-in record was not found.")
        return json_response(200, {"deleted": True, "checkin_id": checkin_id})

    return error_response(405, "method_not_allowed", f"Method {method} not allowed.")
