"""Dedicated EventBridge scheduler Lambda handler (unauthenticated AWS-internal trigger)."""

from datetime import UTC, datetime
from typing import Any

from breakloop.config import Settings
from breakloop.festive_shield import process_due_festive_checkins
from breakloop.notifications import get_notification_provider
from breakloop.repository import BreakLoopRepository, get_repository
from breakloop.responses import json_response
from breakloop.support_workflow import evaluate_request_timeouts_and_escalation


def lambda_handler(
    event: dict[str, Any],
    context: Any,
    repo: BreakLoopRepository | None = None,
) -> dict[str, Any]:
    """
    Sweep active Support Requests (escalations/expiries) and due Festive Shield check-ins.

    Triggered by Amazon EventBridge on a schedule; deliberately separate from HTTP
    API handlers so HTTP handlers never drop JWT authorization.
    """
    settings = Settings.from_env()
    store = repo or get_repository(settings)
    notifier = get_notification_provider(settings, store)
    now = datetime.now(UTC)

    active_requests = store.list_all_active_support_requests(limit=200)
    support_transitions: list[dict[str, Any]] = []
    for req in active_requests:
        try:
            updated_req = evaluate_request_timeouts_and_escalation(
                repo=store,
                settings=settings,
                user_id=str(req["user_id"]),
                request_id=str(req["request_id"]),
                notifier=notifier,
                now=now,
            )
            if updated_req:
                support_transitions.append(
                    {
                        "request_id": req["request_id"],
                        "status": updated_req.get("status"),
                    }
                )
        except Exception as exc:  # noqa: BLE001 - isolate individual sweep failures cleanly
            support_transitions.append(
                {"request_id": req.get("request_id"), "error": str(exc)}
            )

    active_festive = store.list_all_active_festive_events(limit=200)
    festive_summaries: list[dict[str, Any]] = []
    for ev in active_festive:
        try:
            user_profile = store.get_user_profile(str(ev["user_id"])) or {}
            _, summary = process_due_festive_checkins(
                repo=store,
                event_doc=ev,
                user_email=user_profile.get("email"),
                notifier=notifier,
                now=now,
            )
            festive_summaries.append(summary)
        except Exception as exc:  # noqa: BLE001
            festive_summaries.append({"event_id": ev.get("event_id"), "error": str(exc)})

    return json_response(
        200,
        {
            "swept_at": now.isoformat(),
            "support_requests_checked": len(active_requests),
            "support_transitions": support_transitions,
            "festive_events_checked": len(active_festive),
            "festive_summaries": festive_summaries,
        },
    )
