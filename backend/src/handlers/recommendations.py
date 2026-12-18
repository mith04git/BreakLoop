"""Intervention catalog and adaptive recommendation Lambda handler."""

from typing import Any

from breakloop.auth import authenticate_event
from breakloop.config import Settings
from breakloop.interventions import get_intervention_catalog, rank_interventions
from breakloop.repository import BreakLoopRepository, get_repository
from breakloop.responses import (
    error_response,
    get_http_method,
    json_response,
    parse_json_body,
    validation_error_response,
)
from breakloop.schemas import RecommendationQueryRequest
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
    """Handle GET /api/v1/interventions/catalog and POST /api/v1/interventions/recommend."""
    settings = Settings.from_env()
    user, auth_err = authenticate_event(event, settings)
    if auth_err or not user:
        return auth_err  # type: ignore[return-value]

    method = get_http_method(event)
    path = _extract_path(event)

    if method == "GET" and path.endswith("/catalog"):
        return json_response(200, {"catalog": get_intervention_catalog()})

    if method == "POST" and path.endswith("/recommend"):
        payload, parse_err = parse_json_body(event)
        if parse_err or payload is None:
            return parse_err  # type: ignore[return-value]

        try:
            req = RecommendationQueryRequest.model_validate(payload)
        except ValidationError as exc:
            return validation_error_response(exc)

        store = repo or get_repository(settings)
        quit_plan = store.get_quit_plan(user.user_id)
        history = store.list_intervention_attempts(user.user_id, limit=200)
        bundle = rank_interventions(
            trigger=req.trigger,
            intensity=req.intensity,
            mood=req.mood,
            preferred_categories=req.preferred_categories,
            motivations=quit_plan.get("motivations", []) if quit_plan else [],
            history=history,
            session_id=req.session_id,
            event_context=req.event_context,
        )
        return json_response(200, bundle)

    return error_response(405, "method_not_allowed", f"Method {method} not allowed.")
