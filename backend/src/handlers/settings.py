"""Privacy, consent controls, and recovery history deletion Lambda handler."""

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
from breakloop.schemas import (
    PrivacySettingsUpdateRequest,
    RecoveryHistoryDeleteScope,
)
from breakloop.support_workflow import (
    default_privacy_settings,
    sanitize_contact_for_user,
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
    """Handle /api/v1/settings/* endpoints."""
    settings = Settings.from_env()
    user, auth_err = authenticate_event(event, settings)
    if auth_err or not user:
        return auth_err  # type: ignore[return-value]

    store = repo or get_repository(settings)
    method = get_http_method(event)
    path = _extract_path(event)

    if path.endswith("/privacy"):
        if method == "GET":
            privacy = store.get_privacy_settings(user.user_id) or default_privacy_settings(
                user.user_id
            )
            contacts = [
                sanitize_contact_for_user(c)
                for c in store.list_trusted_contacts(user.user_id)
            ]
            return json_response(200, {"privacy": privacy, "contacts": contacts})

        if method == "PUT":
            payload, parse_err = parse_json_body(event)
            if parse_err or payload is None:
                return parse_err  # type: ignore[return-value]
            try:
                req = PrivacySettingsUpdateRequest.model_validate(payload)
            except ValidationError as exc:
                return validation_error_response(exc)

            doc = {
                "owner_user_id": user.user_id,
                "wearable_sync_enabled": req.wearable_sync_enabled,
                "support_circle_enabled": req.support_circle_enabled,
                "allow_backup_escalation": req.allow_backup_escalation,
                "share_trigger_context_default": req.share_trigger_context_default,
                "share_user_phone_default": req.share_user_phone_default,
                "user_phone": req.user_phone.strip() if req.user_phone else None,
                "support_cooldown_minutes": req.support_cooldown_minutes,
                "request_expiry_minutes": req.request_expiry_minutes,
                "escalation_timeout_minutes": req.escalation_timeout_minutes,
                "updated_at": datetime.now(UTC).isoformat(),
            }
            store.put_privacy_settings(doc)
            return json_response(200, {"privacy": doc})

        return error_response(405, "method_not_allowed", f"Method {method} not allowed.")

    if path.endswith("/recovery-history"):
        if method != "DELETE":
            return error_response(405, "method_not_allowed", f"Method {method} not allowed.")
        query_params = event.get("queryStringParameters") or {}
        scope_raw = str(query_params.get("scope", "")).strip()
        try:
            scope = RecoveryHistoryDeleteScope(scope_raw)
        except ValueError:
            return error_response(
                422,
                "invalid_scope",
                "Valid deletion scope is required (sensor_records, craving_sessions, vulnerability_history, support_history, festive_events, all_recovery_data).",
            )
        counts = store.delete_recovery_scope(user.user_id, scope.value)
        return json_response(
            200,
            {
                "deleted": True,
                "scope": scope.value,
                "deleted_counts": counts,
            },
        )

    return error_response(404, "not_found", "Unknown settings endpoint.")
