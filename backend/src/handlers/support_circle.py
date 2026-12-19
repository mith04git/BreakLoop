"""Trusted Support Circle contacts, consent-gated requests, escalation, and feedback handler."""

from datetime import UTC, datetime
from typing import Any

from breakloop.auth import authenticate_event
from breakloop.config import Settings
from breakloop.health_safety import NON_CLINICAL_NOTICE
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
    SupportInteractionFeedbackRequest,
    SupportRequestCreateRequest,
    TrustedContactCreateRequest,
    TrustedContactUpdateRequest,
)
from breakloop.support_workflow import (
    cancel_support_request,
    create_support_request,
    evaluate_request_timeouts_and_escalation,
    invite_trusted_contact,
    retry_failed_request,
    revoke_trusted_contact,
    sanitize_contact_for_user,
    sanitize_request_for_user,
    update_trusted_contact,
)
from pydantic import ValidationError


def _extract_path(event: dict[str, Any]) -> str:
    return str(
        event.get("rawPath")
        or event.get("path")
        or (event.get("requestContext") or {}).get("http", {}).get("path", "")
    )


def _extract_segment_after(path: str, marker: str) -> str | None:
    parts = [p for p in path.split("/") if p]
    if marker in parts:
        idx = parts.index(marker)
        if idx + 1 < len(parts):
            return parts[idx + 1]
    return None


def _user_display_name(store: BreakLoopRepository, user_id: str, fallback_email: str) -> str:
    profile = store.get_user_profile(user_id)
    if profile and profile.get("display_name"):
        return str(profile["display_name"])
    return fallback_email.split("@")[0] if fallback_email else "BreakLoop user"


def lambda_handler(
    event: dict[str, Any],
    context: Any,
    repo: BreakLoopRepository | None = None,
    notifier: NotificationProvider | None = None,
) -> dict[str, Any]:
    """Handle /api/v1/support-circle/* endpoints."""
    settings = Settings.from_env()
    user, auth_err = authenticate_event(event, settings)
    if auth_err or not user:
        return auth_err  # type: ignore[return-value]

    store = repo or get_repository(settings)
    method = get_http_method(event)
    path = _extract_path(event)

    # --- Contacts ---
    if "/contacts" in path:
        contact_id = _extract_segment_after(path, "contacts")
        if method == "GET" and not contact_id:
            contacts = [
                sanitize_contact_for_user(c)
                for c in store.list_trusted_contacts(user.user_id)
            ]
            outbox = store.list_outbox_emails(user.user_id, limit=25)
            return json_response(
                200,
                {
                    "contacts": contacts,
                    "count": len(contacts),
                    "simulated_outbox": outbox,
                    "notice": NON_CLINICAL_NOTICE,
                },
            )

        if method == "POST" and not contact_id:
            payload, parse_err = parse_json_body(event)
            if parse_err or payload is None:
                return parse_err  # type: ignore[return-value]
            try:
                req = TrustedContactCreateRequest.model_validate(payload)
            except ValidationError as exc:
                return validation_error_response(exc)

            user_name = _user_display_name(store, user.user_id, user.email)
            result = invite_trusted_contact(
                repo=store,
                settings=settings,
                user_id=user.user_id,
                user_name=user_name,
                req=req,
                notifier=notifier,
            )
            return json_response(201, result)

        if not contact_id:
            return error_response(400, "missing_contact_id", "Contact ID is required.")

        if method == "POST" and path.endswith("/revoke"):
            revoked = revoke_trusted_contact(
                repo=store, user_id=user.user_id, contact_id=contact_id
            )
            if not revoked:
                return error_response(404, "contact_not_found", "Trusted contact not found.")
            return json_response(200, {"contact": revoked})

        if method == "PATCH":
            payload, parse_err = parse_json_body(event)
            if parse_err or payload is None:
                return parse_err  # type: ignore[return-value]
            try:
                req_upd = TrustedContactUpdateRequest.model_validate(payload)
            except ValidationError as exc:
                return validation_error_response(exc)
            updated = update_trusted_contact(
                repo=store, user_id=user.user_id, contact_id=contact_id, req=req_upd
            )
            if not updated:
                return error_response(404, "contact_not_found", "Trusted contact not found.")
            return json_response(200, {"contact": updated})

        if method == "DELETE":
            deleted = store.delete_trusted_contact(user.user_id, contact_id)
            if not deleted:
                return error_response(404, "contact_not_found", "Trusted contact not found.")
            return json_response(200, {"deleted": True, "contact_id": contact_id})

        return error_response(405, "method_not_allowed", f"Method {method} not allowed.")

    # --- Support Requests ---
    if "/requests" in path:
        request_id = _extract_segment_after(path, "requests")
        if method == "GET" and not request_id:
            raw_requests = store.list_support_requests(user.user_id, limit=50)
            evaluated = [
                evaluate_request_timeouts_and_escalation(
                    repo=store,
                    settings=settings,
                    user_id=user.user_id,
                    request_id=str(item["request_id"]),
                    notifier=notifier,
                )
                or sanitize_request_for_user(item)
                for item in raw_requests
            ]
            events = store.list_support_events(user.user_id, limit=50)
            outbox = store.list_outbox_emails(user.user_id, limit=25)
            return json_response(
                200,
                {
                    "requests": evaluated,
                    "events": events,
                    "simulated_outbox": outbox,
                },
            )

        if method == "POST" and not request_id:
            payload, parse_err = parse_json_body(event)
            if parse_err or payload is None:
                return parse_err  # type: ignore[return-value]
            try:
                req_create = SupportRequestCreateRequest.model_validate(payload)
            except ValidationError as exc:
                return validation_error_response(exc)

            user_name = _user_display_name(store, user.user_id, user.email)
            result = create_support_request(
                repo=store,
                settings=settings,
                user_id=user.user_id,
                user_name=user_name,
                req=req_create,
                notifier=notifier,
            )
            if not result.get("created") and result.get("blocked_reason"):
                return json_response(409, result)
            return json_response(201 if result.get("created") else 200, result)

        if not request_id:
            return error_response(400, "missing_request_id", "Request ID is required.")

        if method == "POST" and path.endswith("/cancel"):
            cancelled, err, code = cancel_support_request(
                repo=store,
                settings=settings,
                user_id=user.user_id,
                request_id=request_id,
                notifier=notifier,
            )
            if err or not cancelled:
                return error_response(code, "cancel_failed", err or "Could not cancel request.")
            return json_response(200, {"request": cancelled})

        if method == "POST" and path.endswith("/retry"):
            retried, err, code = retry_failed_request(
                repo=store,
                settings=settings,
                user_id=user.user_id,
                request_id=request_id,
                notifier=notifier,
            )
            if err or not retried:
                return error_response(code, "retry_failed", err or "Could not retry request.")
            return json_response(200, {"request": retried})

        if method == "POST" and path.endswith("/escalate"):
            updated = evaluate_request_timeouts_and_escalation(
                repo=store,
                settings=settings,
                user_id=user.user_id,
                request_id=request_id,
                notifier=notifier,
            )
            if not updated:
                return error_response(404, "request_not_found", "Support request not found.")
            return json_response(200, {"request": updated})

        if method == "POST" and path.endswith("/feedback"):
            req_doc = store.get_support_request(user.user_id, request_id)
            if not req_doc:
                return error_response(404, "request_not_found", "Support request not found.")
            payload, parse_err = parse_json_body(event)
            if parse_err or payload is None:
                return parse_err  # type: ignore[return-value]
            try:
                fb_req = SupportInteractionFeedbackRequest.model_validate(payload)
            except ValidationError as exc:
                return validation_error_response(exc)
            now_iso = datetime.now(UTC).isoformat()
            updated = dict(req_doc)
            updated["interaction_feedback"] = {
                "helped": fb_req.helped,
                "conversation_quality": fb_req.conversation_quality,
                "note": fb_req.note.strip(),
                "submitted_at": now_iso,
            }
            updated["updated_at"] = now_iso
            store.put_support_request(updated)
            return json_response(200, {"request": sanitize_request_for_user(updated)})

        return error_response(405, "method_not_allowed", f"Method {method} not allowed.")

    return error_response(404, "not_found", "Unknown Support Circle endpoint.")
