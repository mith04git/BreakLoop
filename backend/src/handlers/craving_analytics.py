"""Craving intelligence analytics Lambda handler."""

from typing import Any

from breakloop.auth import authenticate_event
from breakloop.config import Settings
from breakloop.craving_analytics import compute_craving_analytics
from breakloop.repository import BreakLoopRepository, get_repository
from breakloop.responses import error_response, get_http_method, json_response


def lambda_handler(
    event: dict[str, Any],
    context: Any,
    repo: BreakLoopRepository | None = None,
) -> dict[str, Any]:
    """Handle GET /api/v1/craving-analytics."""
    settings = Settings.from_env()
    user, auth_err = authenticate_event(event, settings)
    if auth_err or not user:
        return auth_err  # type: ignore[return-value]

    method = get_http_method(event)
    if method != "GET":
        return error_response(405, "method_not_allowed", f"Method {method} not allowed.")

    store = repo or get_repository(settings)
    sessions = store.list_craving_sessions(user.user_id, limit=500)
    attempts = store.list_intervention_attempts(user.user_id, limit=500)
    analytics = compute_craving_analytics(sessions=sessions, attempts=attempts)
    return json_response(200, analytics)
