"""AWS Lambda handler for /api/v1/festive-shield/* endpoints."""

from datetime import UTC, datetime
from typing import Any

from breakloop.auth import authenticate_event
from breakloop.config import Settings
from breakloop.festive_shield import (
    acknowledge_festive_checkin,
    build_event_preparation_plan,
    cancel_festive_event_doc,
    compute_event_runtime_phase,
    create_or_update_festive_event,
    process_due_festive_checkins,
    run_nye_hackathon_demo,
    submit_festive_reflection,
)
from breakloop.notifications import get_notification_provider
from breakloop.repository import BreakLoopRepository, get_repository
from breakloop.responses import (
    error_response,
    get_http_method,
    json_response,
    parse_json_body,
    validation_error_response,
)
from breakloop.schemas import (
    ContactInvitationStatus,
    FestiveCheckInAckRequest,
    FestiveEventCreateRequest,
    FestiveEventUpdateRequest,
    FestiveReflectionRequest,
)
from breakloop.vulnerability import assess_vulnerability
from pydantic import ValidationError


def _extract_path(event: dict[str, Any]) -> str:
    return str(
        event.get("rawPath")
        or event.get("path")
        or (event.get("requestContext") or {}).get("http", {}).get("path", "")
    )


def _enrich_event(
    event_doc: dict[str, Any],
    *,
    quit_plan: dict[str, Any] | None,
    craving_sessions: list[dict[str, Any]],
    attempts: list[dict[str, Any]],
    contacts: list[dict[str, Any]],
    past_events: list[dict[str, Any]],
) -> dict[str, Any]:
    copy = dict(event_doc)
    copy["runtime_phase"] = compute_event_runtime_phase(event_doc)
    copy["preparation_plan"] = build_event_preparation_plan(
        event_doc=event_doc,
        quit_plan=quit_plan,
        craving_sessions=craving_sessions,
        intervention_attempts=attempts,
        trusted_contacts=contacts,
        past_festive_events=past_events,
    )
    return copy


def lambda_handler(
    event: dict[str, Any],
    context: Any,
    repo: BreakLoopRepository | None = None,
) -> dict[str, Any]:
    """Handle /api/v1/festive-shield/* API Gateway requests."""
    settings = Settings.from_env()
    user, auth_err = authenticate_event(event, settings)
    if auth_err or not user:
        return auth_err  # type: ignore[return-value]

    store = repo or get_repository(settings)
    method = get_http_method(event)
    path = _extract_path(event).rstrip("/")

    # 1. Isolated Hackathon NYE Walkthrough
    if path.endswith("/festive-shield/demo-nye"):
        if method != "POST":
            return error_response(405, "method_not_allowed", f"Method {method} not allowed.")
        raw_body = event.get("body")
        event_title = "New Year's Eve Terrace Countdown (Demo)"
        tz_name = "Asia/Kolkata"
        if raw_body not in (None, ""):
            payload, parse_err = parse_json_body(event)
            if parse_err or payload is None:
                return parse_err  # type: ignore[return-value]
            if isinstance(payload.get("title"), str) and payload["title"].strip():
                event_title = payload["title"].strip()[:120]
            if isinstance(payload.get("timezone"), str) and payload["timezone"].strip():
                from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

                candidate_tz = payload["timezone"].strip()
                try:
                    ZoneInfo(candidate_tz)
                    tz_name = candidate_tz
                except (ZoneInfoNotFoundError, KeyError, ValueError):
                    return error_response(
                        422,
                        "validation_error",
                        f"Unsupported IANA timezone '{candidate_tz}'.",
                    )
        demo_result = run_nye_hackathon_demo(
            viewer_user_id=user.user_id,
            event_title=event_title,
            timezone_name=tz_name,
        )
        return json_response(200, demo_result)

    # 2. Collection route: /api/v1/festive-shield/events
    if path.endswith("/festive-shield/events"):
        if method == "GET":
            events = store.list_festive_events(user.user_id, limit=50)
            quit_plan = store.get_quit_plan(user.user_id)
            cravings = store.list_craving_sessions(user.user_id, limit=150)
            attempts = store.list_intervention_attempts(user.user_id, limit=150)
            contacts = store.list_trusted_contacts(user.user_id)
            accepted_contacts = [
                {
                    "contact_id": c["contact_id"],
                    "name": c["name"],
                    "relationship": c.get("relationship", "Support Partner"),
                    "role": c.get("role", "primary"),
                }
                for c in contacts
                if c.get("invitation_status") == ContactInvitationStatus.ACCEPTED.value
            ]
            enriched = [
                _enrich_event(
                    ev,
                    quit_plan=quit_plan,
                    craving_sessions=cravings,
                    attempts=attempts,
                    contacts=contacts,
                    past_events=[other for other in events if other.get("event_id") != ev.get("event_id")],
                )
                for ev in events
            ]
            return json_response(
                200,
                {
                    "events": enriched,
                    "count": len(enriched),
                    "accepted_contacts": accepted_contacts,
                },
            )

        if method == "POST":
            payload, parse_err = parse_json_body(event)
            if parse_err or payload is None:
                return parse_err  # type: ignore[return-value]
            try:
                req = FestiveEventCreateRequest.model_validate(payload)
            except ValidationError as exc:
                return validation_error_response(exc)

            contacts = store.list_trusted_contacts(user.user_id)
            doc, err_msg = create_or_update_festive_event(
                user_id=user.user_id,
                req=req,
                trusted_contacts=contacts,
            )
            if err_msg:
                return error_response(422, "invalid_support_partner", err_msg)

            store.put_festive_event(doc)
            quit_plan = store.get_quit_plan(user.user_id)
            cravings = store.list_craving_sessions(user.user_id, limit=150)
            attempts = store.list_intervention_attempts(user.user_id, limit=150)
            past_events = store.list_festive_events(user.user_id, limit=25)
            enriched = _enrich_event(
                doc,
                quit_plan=quit_plan,
                craving_sessions=cravings,
                attempts=attempts,
                contacts=contacts,
                past_events=[p for p in past_events if p.get("event_id") != doc["event_id"]],
            )
            return json_response(201, {"event": enriched})

        return error_response(405, "method_not_allowed", f"Method {method} not allowed.")

    # 3. Item routes: /api/v1/festive-shield/events/{event_id}[/action]
    marker = "/festive-shield/events/"
    if marker not in path:
        return error_response(404, "not_found", "Festive Shield endpoint not found.")

    suffix = path.split(marker, 1)[1]
    parts = [p for p in suffix.split("/") if p]
    if not parts:
        return error_response(404, "not_found", "Missing Festive Shield event identifier.")

    event_id = parts[0]
    action = parts[1] if len(parts) > 1 else None
    existing = store.get_festive_event(user.user_id, event_id)
    if not existing:
        return error_response(404, "event_not_found", "Festive Shield event not found.")

    if action is None:
        if method == "GET":
            quit_plan = store.get_quit_plan(user.user_id)
            cravings = store.list_craving_sessions(user.user_id, limit=150)
            attempts = store.list_intervention_attempts(user.user_id, limit=150)
            contacts = store.list_trusted_contacts(user.user_id)
            past_events = [
                p
                for p in store.list_festive_events(user.user_id, limit=25)
                if p.get("event_id") != event_id
            ]
            enriched = _enrich_event(
                existing,
                quit_plan=quit_plan,
                craving_sessions=cravings,
                attempts=attempts,
                contacts=contacts,
                past_events=past_events,
            )
            event_ctx = dict(existing)
            event_ctx["runtime_phase"] = enriched["runtime_phase"]
            assessment = assess_vulnerability(
                sensor_records=store.list_sensor_records(user.user_id, limit=300),
                quit_plan=quit_plan,
                craving_sessions=cravings,
                intervention_attempts=attempts,
                vulnerability_history=store.list_vulnerability_history(user.user_id, limit=50),
                mood="social",
                current_trigger=(existing.get("expected_triggers") or [None])[0],
                active_festive_event=event_ctx,
            )
            return json_response(200, {"event": enriched, "context_assessment": assessment})

        if method == "PUT":
            payload, parse_err = parse_json_body(event)
            if parse_err or payload is None:
                return parse_err  # type: ignore[return-value]
            try:
                req = FestiveEventUpdateRequest.model_validate(payload)
            except ValidationError as exc:
                return validation_error_response(exc)
            contacts = store.list_trusted_contacts(user.user_id)
            doc, err_msg = create_or_update_festive_event(
                user_id=user.user_id,
                req=req,
                trusted_contacts=contacts,
                existing_event=existing,
            )
            if err_msg:
                return error_response(422, "invalid_support_partner", err_msg)
            store.put_festive_event(doc)
            quit_plan = store.get_quit_plan(user.user_id)
            cravings = store.list_craving_sessions(user.user_id, limit=150)
            attempts = store.list_intervention_attempts(user.user_id, limit=150)
            past_events = [
                p
                for p in store.list_festive_events(user.user_id, limit=25)
                if p.get("event_id") != event_id
            ]
            return json_response(
                200,
                {
                    "event": _enrich_event(
                        doc,
                        quit_plan=quit_plan,
                        craving_sessions=cravings,
                        attempts=attempts,
                        contacts=contacts,
                        past_events=past_events,
                    )
                },
            )

        if method == "DELETE":
            deleted = store.delete_festive_event(user.user_id, event_id)
            if not deleted:
                return error_response(404, "event_not_found", "Festive Shield event not found.")
            return json_response(200, {"deleted": True, "event_id": event_id})

        return error_response(405, "method_not_allowed", f"Method {method} not allowed.")

    if method != "POST":
        return error_response(405, "method_not_allowed", f"Method {method} not allowed.")

    if action == "cancel":
        cancelled = cancel_festive_event_doc(existing)
        store.put_festive_event(cancelled)
        return json_response(200, {"event": cancelled})

    if action == "process-checkins":
        sim_now: datetime | None = None
        raw_body = event.get("body")
        if raw_body not in (None, ""):
            payload, parse_err = parse_json_body(event)
            if parse_err or payload is None:
                return parse_err  # type: ignore[return-value]
            if isinstance(payload.get("simulated_now"), str) and payload["simulated_now"].strip():
                try:
                    parsed_now = datetime.fromisoformat(payload["simulated_now"].strip())
                    sim_now = parsed_now.replace(tzinfo=UTC) if parsed_now.tzinfo is None else parsed_now.astimezone(UTC)
                except ValueError:
                    return error_response(422, "validation_error", "Invalid simulated_now timestamp.")
        notifier = get_notification_provider(settings, store)
        updated, summary = process_due_festive_checkins(
            repo=store,
            event_doc=existing,
            user_email=user.email,
            notifier=notifier,
            now=sim_now,
        )
        return json_response(200, {"event": updated, "scheduler_summary": summary})

    if action == "checkin-ack":
        payload, parse_err = parse_json_body(event)
        if parse_err or payload is None:
            return parse_err  # type: ignore[return-value]
        try:
            ack_req = FestiveCheckInAckRequest.model_validate(payload)
        except ValidationError as exc:
            return validation_error_response(exc)
        updated, ack_outcome, err_msg = acknowledge_festive_checkin(
            repo=store,
            event_doc=existing,
            checkin_id=ack_req.checkin_id,
            experiencing_craving=ack_req.experiencing_craving,
            mood=ack_req.mood,
            stress_level=ack_req.stress_level,
            note=ack_req.note,
        )
        if err_msg:
            return error_response(404, "checkin_not_found", err_msg)
        return json_response(200, {"event": updated, "checkin_outcome": ack_outcome})

    if action == "reflection":
        payload, parse_err = parse_json_body(event)
        if parse_err or payload is None:
            return parse_err  # type: ignore[return-value]
        try:
            refl_req = FestiveReflectionRequest.model_validate(payload)
        except ValidationError as exc:
            return validation_error_response(exc)
        result = submit_festive_reflection(repo=store, event_doc=existing, req=refl_req)
        return json_response(200, result)

    return error_response(404, "not_found", "Unknown Festive Shield action.")
