"""Recovery Dashboard aggregation Lambda handler."""

from typing import Any

from breakloop.auth import authenticate_event
from breakloop.config import Settings
from breakloop.dashboard_calc import compute_dashboard_summary
from breakloop.repository import BreakLoopRepository, get_repository
from breakloop.responses import error_response, get_http_method, json_response


def lambda_handler(
    event: dict[str, Any],
    context: Any,
    repo: BreakLoopRepository | None = None,
) -> dict[str, Any]:
    """Handle GET /api/v1/dashboard."""
    settings = Settings.from_env()
    user, auth_err = authenticate_event(event, settings)
    if auth_err or not user:
        return auth_err  # type: ignore[return-value]

    method = get_http_method(event)
    if method != "GET":
        return error_response(405, "method_not_allowed", f"Method {method} not allowed.")

    store = repo or get_repository(settings)
    profile = store.get_user_profile(user.user_id)
    quit_plan = store.get_quit_plan(user.user_id)
    checkins = store.list_checkins(user.user_id, limit=200)

    summary = compute_dashboard_summary(
        profile=profile,
        quit_plan=quit_plan,
        checkins=checkins,
    )
    return json_response(200, summary)
