"""Token-authenticated Support Partner invitation and response Lambda handler."""

from typing import Any

from breakloop.config import Settings
from breakloop.notifications import NotificationProvider
from breakloop.repository import BreakLoopRepository, get_repository
from breakloop.responses import (
    error_response,
    get_http_method,
    json_response,
    parse_json_body,
    validation_error_response,
)
from breakloop.schemas import (
    PartnerInviteDecisionRequest,
    PartnerSupportActionRequest,
)
from breakloop.support_workflow import (
    decide_invitation,
    handle_partner_support_action,
    inspect_invitation_token,
    inspect_partner_request_token,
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
    notifier: NotificationProvider | None = None,
) -> dict[str, Any]:
    """Handle /api/v1/support-partner/* endpoints authenticated via short-lived single-use tokens."""
    settings = Settings.from_env()
    store = repo or get_repository(settings)
    method = get_http_method(event)
    path = _extract_path(event)
    query_params = event.get("queryStringParameters") or {}

    if path.endswith("/invite"):
        if method == "GET":
            raw_token = str(query_params.get("token", "")).strip()
            if not raw_token:
                return error_response(400, "missing_token", "Invitation token is required.")
            invite_view, err = inspect_invitation_token(repo=store, raw_token=raw_token)
            if err or not invite_view:
                return error_response(404, "invalid_invitation", err or "Invalid invitation.")
            return json_response(200, {"invitation": invite_view})

        if method == "POST":
            payload, parse_err = parse_json_body(event)
            if parse_err or payload is None:
                return parse_err  # type: ignore[return-value]
            try:
                req = PartnerInviteDecisionRequest.model_validate(payload)
            except ValidationError as exc:
                return validation_error_response(exc)
            result, err, code = decide_invitation(
                repo=store, raw_token=req.token, decision=req.decision
            )
            if err or not result:
                return error_response(code, "invitation_error", err or "Invitation error.")
            return json_response(200, result)

        return error_response(405, "method_not_allowed", f"Method {method} not allowed.")

    if path.endswith("/request"):
        if method != "GET":
            return error_response(405, "method_not_allowed", f"Method {method} not allowed.")
        raw_token = str(query_params.get("token", "")).strip()
        if not raw_token:
            return error_response(400, "missing_token", "Support token is required.")
        view, err, code = inspect_partner_request_token(repo=store, raw_token=raw_token)
        if err or not view:
            return error_response(code, "invalid_support_token", err or "Invalid support link.")
        return json_response(200, {"support_request": view})

    if path.endswith("/respond"):
        if method != "POST":
            return error_response(405, "method_not_allowed", f"Method {method} not allowed.")
        payload, parse_err = parse_json_body(event)
        if parse_err or payload is None:
            return parse_err  # type: ignore[return-value]
        try:
            req_action = PartnerSupportActionRequest.model_validate(payload)
        except ValidationError as exc:
            return validation_error_response(exc)

        res, err, code = handle_partner_support_action(
            repo=store,
            settings=settings,
            raw_token=req_action.token,
            action=req_action.action,
            note=req_action.note,
            notifier=notifier,
        )
        if err or not res:
            return error_response(code, "partner_action_error", err or "Action failed.")
        return json_response(200, res)

    return error_response(404, "not_found", "Unknown Support Partner endpoint.")
