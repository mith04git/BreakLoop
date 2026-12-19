"""Phase 6: Festive Shield — Social event protection, timezone scheduling, and NYE demo."""

import tempfile
import uuid
from collections import Counter
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse
from zoneinfo import ZoneInfo

from breakloop.config import Settings
from breakloop.interventions import INTERVENTION_CATALOG, rank_interventions
from breakloop.notifications import (
    LocalOutboxNotificationProvider,
    NotificationProvider,
)
from breakloop.repository import BreakLoopRepository, LocalJsonRepository
from breakloop.schemas import (
    ContactInvitationStatus,
    FestiveCheckInPhase,
    FestiveCheckInStatus,
    FestiveEventCreateRequest,
    FestiveEventStatus,
    FestiveEventType,
    FestiveReflectionRequest,
    PartnerRequestActionType,
    SupportRequestCreateRequest,
)
from breakloop.support_workflow import (
    create_support_request,
    handle_partner_support_action,
)
from breakloop.vulnerability import assess_vulnerability

EVENT_ARCHETYPE_SCRIPTS: dict[str, dict[str, Any]] = {
    FestiveEventType.CHRISTMAS_PARTY.value: {
        "label": "Christmas Party",
        "social_scripts": [
            "Keep a spiced mocktail or sparkling water in hand so no one offers a smoke break fill-in.",
            "If people step outside to smoke, say: 'Staying warm inside — catch you in five minutes.'",
            "Use a quick gift-table or kitchen check-in as a natural reset when social energy peaks.",
        ],
        "default_cues": ["Alcohol / toasts", "Friends smoking outside", "End-of-year stress"],
    },
    FestiveEventType.NEW_YEAR_CELEBRATION.value: {
        "label": "New Year Celebration",
        "social_scripts": [
            "Plan your midnight ritual beforehand (holding a celebratory drink, filming the countdown, or texting a loved one).",
            "During outdoor balcony or terrace moments, stand upwind and keep your hands occupied with your phone or warm drink.",
            "Set a 3-minute countdown pause before stepping out during post-midnight lulls.",
        ],
        "default_cues": ["Social gathering", "Alcohol / toasts", "Late-night fatigue"],
    },
    FestiveEventType.WINTER_WEDDING.value: {
        "label": "Winter Wedding",
        "social_scripts": [
            "Long ceremonies have waiting gaps — queue a 4-minute audio/grounding reset between reception transitions.",
            "Stay near family or smoke-free table groups during cocktail hour.",
            "If old friends invite you for a cigarette catch-up, counter with grabbing chai/coffee or photos instead.",
        ],
        "default_cues": ["Social gathering", "Old smoking routines", "Long waiting gaps"],
    },
    FestiveEventType.CUSTOM.value: {
        "label": "Custom Social Event",
        "social_scripts": [
            "Decide your two-minute exit or reset excuse before arriving so you do not negotiate under stress.",
            "Pair each anticipated social cue with a physical replacement (mint, cold water, or brief walk).",
            "Remember: one intense wave usually peaks and softens within 3–5 minutes.",
        ],
        "default_cues": ["Social gathering", "Stressful conversation", "Evening routine"],
    },
}


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _format_local(dt_utc: datetime, tz_name: str) -> str:
    tz = ZoneInfo(tz_name)
    return dt_utc.astimezone(tz).isoformat()


def generate_event_checkins(
    *,
    starts_at_utc: datetime,
    ends_at_utc: datetime,
    tz_name: str,
    pre_event_lead_minutes: int,
    checkin_frequency_minutes: int,
    post_event_delay_minutes: int,
    existing_checkins: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Build deterministic pre-event, during-event, and post-event check-ins across DST/midnight."""
    existing_by_slot = {
        str(item.get("slot_key")): item for item in (existing_checkins or []) if item.get("slot_key")
    }
    slots: list[tuple[str, str, datetime, str]] = []

    pre_time = starts_at_utc - timedelta(minutes=pre_event_lead_minutes)
    slots.append(
        (
            "pre_event#0",
            FestiveCheckInPhase.PRE_EVENT.value,
            pre_time,
            "Pre-event readiness check: review your if-then plan and hydration before arriving.",
        )
    )

    cursor = starts_at_utc + timedelta(minutes=checkin_frequency_minutes)
    during_idx = 0
    while cursor < ends_at_utc and during_idx < 12:
        slots.append(
            (
                f"during_event#{during_idx}",
                FestiveCheckInPhase.DURING_EVENT.value,
                cursor,
                "Quick pulse check during the event: how are stress, mood, and cues feeling?",
            )
        )
        during_idx += 1
        cursor += timedelta(minutes=checkin_frequency_minutes)

    if during_idx == 0:
        midpoint = starts_at_utc + (ends_at_utc - starts_at_utc) / 2
        slots.append(
            (
                "during_event#0",
                FestiveCheckInPhase.DURING_EVENT.value,
                midpoint,
                "Mid-event check-in: take 30 seconds to notice your surroundings and steady your pace.",
            )
        )

    post_time = ends_at_utc + timedelta(minutes=post_event_delay_minutes)
    slots.append(
        (
            "post_event#0",
            FestiveCheckInPhase.POST_EVENT.value,
            post_time,
            "Post-event wind-down: capture how the gathering went without judgment.",
        )
    )

    generated: list[dict[str, Any]] = []
    for slot_key, phase, sched_utc, prompt_text in slots:
        prev = existing_by_slot.get(slot_key)
        if prev and prev.get("status") in (
            FestiveCheckInStatus.ACKNOWLEDGED.value,
            FestiveCheckInStatus.SUGGESTED.value,
            FestiveCheckInStatus.MISSED.value,
        ):
            updated = dict(prev)
            updated["scheduled_for_utc"] = sched_utc.isoformat()
            updated["scheduled_for_local"] = _format_local(sched_utc, tz_name)
            generated.append(updated)
            continue

        generated.append(
            {
                "checkin_id": (prev or {}).get("checkin_id") or f"fchk_{uuid.uuid4().hex[:10]}",
                "slot_key": slot_key,
                "phase": phase,
                "scheduled_for_utc": sched_utc.isoformat(),
                "scheduled_for_local": _format_local(sched_utc, tz_name),
                "prompt": prompt_text,
                "status": FestiveCheckInStatus.PENDING.value,
                "processed_at": None,
                "acknowledged_at": None,
                "mood": None,
                "stress_level": None,
                "experiencing_craving": None,
                "notification_status": None,
            }
        )
    return generated


def compute_event_runtime_phase(
    event_doc: dict[str, Any], *, now: datetime | None = None
) -> str:
    """Return whether an event is upcoming, pre_event, during_event, post_event, or completed."""
    current = _ensure_utc(now or datetime.now(UTC))
    if event_doc.get("status") == FestiveEventStatus.CANCELLED.value:
        return "cancelled"
    starts_at = _ensure_utc(datetime.fromisoformat(str(event_doc["starts_at"])))
    ends_at = _ensure_utc(datetime.fromisoformat(str(event_doc["ends_at"])))
    pre_lead = int(event_doc.get("pre_event_lead_minutes", 60))
    post_delay = int(event_doc.get("post_event_delay_minutes", 60))

    if current < starts_at - timedelta(minutes=pre_lead):
        return "upcoming"
    if current < starts_at:
        return FestiveCheckInPhase.PRE_EVENT.value
    if current <= ends_at:
        return FestiveCheckInPhase.DURING_EVENT.value
    if current <= ends_at + timedelta(minutes=post_delay):
        return FestiveCheckInPhase.POST_EVENT.value
    return "completed"


def find_active_festive_event(
    events: list[dict[str, Any]], *, now: datetime | None = None
) -> dict[str, Any] | None:
    """Pick the most relevant active or pre-event Festive Shield event for vulnerability scoring."""
    current = _ensure_utc(now or datetime.now(UTC))
    candidates: list[tuple[int, dict[str, Any]]] = []
    for ev in events:
        if ev.get("status") == FestiveEventStatus.CANCELLED.value:
            continue
        phase = compute_event_runtime_phase(ev, now=current)
        if phase in (
            FestiveCheckInPhase.DURING_EVENT.value,
            FestiveCheckInPhase.PRE_EVENT.value,
            FestiveCheckInPhase.POST_EVENT.value,
        ):
            priority = 0 if phase == FestiveCheckInPhase.DURING_EVENT.value else 1
            enriched = dict(ev)
            enriched["runtime_phase"] = phase
            candidates.append((priority, enriched))
    if not candidates:
        return None
    candidates.sort(key=lambda pair: (pair[0], str(pair[1].get("starts_at", ""))))
    return candidates[0][1]


def build_event_preparation_plan(
    *,
    event_doc: dict[str, Any],
    quit_plan: dict[str, Any] | None,
    craving_sessions: list[dict[str, Any]],
    intervention_attempts: list[dict[str, Any]],
    trusted_contacts: list[dict[str, Any]],
    past_festive_events: list[dict[str, Any]] | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Build a personalized preparation plan grounded strictly in real user history."""
    current = _ensure_utc(now or datetime.now(UTC))
    event_type = str(event_doc.get("event_type", FestiveEventType.CUSTOM.value))
    archetype = EVENT_ARCHETYPE_SCRIPTS.get(
        event_type, EVENT_ARCHETYPE_SCRIPTS[FestiveEventType.CUSTOM.value]
    )

    expected_triggers = [str(t) for t in event_doc.get("expected_triggers", []) if str(t).strip()]
    trigger_counts = Counter(
        str(s.get("trigger", "")).strip()
        for s in craving_sessions
        if str(s.get("trigger", "")).strip()
    )
    for past_ev in past_festive_events or []:
        refl = past_ev.get("reflection") or {}
        for new_t in refl.get("newly_identified_triggers", []):
            clean_t = str(new_t).strip()
            if clean_t:
                trigger_counts[clean_t] += 1

    past_helpful_ids: list[str] = []
    for past_ev in past_festive_events or []:
        refl = past_ev.get("reflection") or {}
        for hid in refl.get("helpful_interventions", []):
            if str(hid).strip():
                past_helpful_ids.append(str(hid).strip())

    historical_triggers = [
        {"trigger": trig, "occurrences": count}
        for trig, count in trigger_counts.most_common(5)
    ]

    motivations = [str(m) for m in (quit_plan or {}).get("motivations", []) if str(m).strip()]
    if_then_strategies: list[dict[str, str]] = []
    for rule in (quit_plan or {}).get("if_then_rules", []):
        if rule.get("if_trigger") and rule.get("then_action"):
            if_then_strategies.append(
                {
                    "source": "quit_plan",
                    "if_trigger": str(rule["if_trigger"]),
                    "then_action": str(rule["then_action"]),
                }
            )
    existing_ifs = {item["if_trigger"].lower() for item in if_then_strategies}
    for trig in expected_triggers:
        if trig.lower() not in existing_ifs:
            if_then_strategies.append(
                {
                    "source": "event_plan",
                    "if_trigger": f"I encounter '{trig}' at {event_doc.get('title', 'this event')}",
                    "then_action": "Pause for a 90-second breath cycle, sip water, and open Craving Rescue before deciding anything.",
                }
            )

    primary_trigger = expected_triggers[0] if expected_triggers else archetype["default_cues"][0]
    ranking = rank_interventions(
        trigger=primary_trigger,
        intensity=6,
        mood="social",
        preferred_categories=[str(c) for c in event_doc.get("preferred_categories", [])],
        motivations=motivations,
        history=intervention_attempts,
        event_context=str(event_doc.get("title", "")),
        now=current,
    )
    recommended = ranking["recommendations"][:3]
    for rec in recommended:
        if rec["intervention_id"] in past_helpful_ids:
            rec["reasons"] = [
                "Also marked helpful in your previous Festive Shield reflection.",
                *rec.get("reasons", []),
            ]

    support_contact_id = event_doc.get("support_contact_id")
    accepted_contacts = [
        c
        for c in trusted_contacts
        if c.get("invitation_status") == ContactInvitationStatus.ACCEPTED.value
    ]
    selected_partner = next(
        (c for c in accepted_contacts if c.get("contact_id") == support_contact_id),
        None,
    )

    has_history = len(craving_sessions) > 0 or len(intervention_attempts) > 0
    if has_history:
        history_note = (
            f"Personalized using {len(craving_sessions)} logged craving session(s), "
            f"{len(intervention_attempts)} coping attempt(s), and your Quit Plan."
        )
    else:
        history_note = (
            "Limited craving history so far: recommendations currently blend your Quit Plan "
            "and evidence-informed defaults, and will personalize further as you log feedback."
        )

    return {
        "has_sufficient_history": has_history,
        "history_summary": history_note,
        "historical_triggers": historical_triggers,
        "reasons_for_quitting": motivations,
        "has_quit_plan": quit_plan is not None,
        "if_then_strategies": if_then_strategies[:6],
        "social_pressure_scripts": archetype["social_scripts"],
        "recommended_activities": recommended,
        "ranking_notice": ranking.get("notice"),
        "support_partner_prep": {
            "partner_configured": selected_partner is not None,
            "contact_id": selected_partner["contact_id"] if selected_partner else None,
            "contact_name": selected_partner["name"] if selected_partner else None,
            "relationship": selected_partner.get("relationship") if selected_partner else None,
            "accepted_contacts_available": len(accepted_contacts),
            "guidance": (
                f"{selected_partner['name']} has accepted your invitation and is linked if you explicitly choose to reach out."
                if selected_partner
                else "No accepted support partner is pre-linked yet. You can still use every self-guided tool or invite a partner on Support Circle."
            ),
            "consent_rule": "BreakLoop never notifies your support partner automatically—you always confirm any outreach.",
        },
    }


def create_or_update_festive_event(
    *,
    user_id: str,
    req: FestiveEventCreateRequest,
    trusted_contacts: list[dict[str, Any]],
    existing_event: dict[str, Any] | None = None,
    now: datetime | None = None,
) -> tuple[dict[str, Any], str | None]:
    """Validate optional partner consent and build a persisted Festive Shield event document."""
    current = _ensure_utc(now or datetime.now(UTC))
    starts_utc = _ensure_utc(req.starts_at)
    ends_utc = _ensure_utc(req.ends_at)

    if req.support_contact_id:
        partner = next(
            (c for c in trusted_contacts if c.get("contact_id") == req.support_contact_id),
            None,
        )
        if not partner:
            return {}, "Selected support contact was not found in your Support Circle."
        if partner.get("invitation_status") != ContactInvitationStatus.ACCEPTED.value:
            return {}, "Selected support contact must accept their invitation before being linked to an event."

    checkins = generate_event_checkins(
        starts_at_utc=starts_utc,
        ends_at_utc=ends_utc,
        tz_name=req.timezone,
        pre_event_lead_minutes=req.pre_event_lead_minutes,
        checkin_frequency_minutes=req.checkin_frequency_minutes,
        post_event_delay_minutes=req.post_event_delay_minutes,
        existing_checkins=(existing_event or {}).get("checkins"),
    )

    event_id = (existing_event or {}).get("event_id") or f"fsv_{uuid.uuid4().hex[:10]}"
    base_doc: dict[str, Any] = {
        "user_id": user_id,
        "event_id": event_id,
        "title": req.title,
        "event_type": req.event_type.value,
        "timezone": req.timezone,
        "starts_at": starts_utc.isoformat(),
        "ends_at": ends_utc.isoformat(),
        "starts_at_local": _format_local(starts_utc, req.timezone),
        "ends_at_local": _format_local(ends_utc, req.timezone),
        "location_label": req.location_label.strip(),
        "expected_triggers": req.expected_triggers,
        "preferred_categories": req.preferred_categories,
        "support_contact_id": req.support_contact_id,
        "checkin_frequency_minutes": req.checkin_frequency_minutes,
        "pre_event_lead_minutes": req.pre_event_lead_minutes,
        "post_event_delay_minutes": req.post_event_delay_minutes,
        "notify_via_email": req.notify_via_email,
        "notes": req.notes.strip(),
        "status": FestiveEventStatus.SCHEDULED.value,
        "checkins": checkins,
        "processed_slot_keys": list((existing_event or {}).get("processed_slot_keys", [])),
        "last_notification_at": (existing_event or {}).get("last_notification_at"),
        "reflection": (existing_event or {}).get("reflection"),
        "created_at": (existing_event or {}).get("created_at") or current.isoformat(),
        "updated_at": current.isoformat(),
        "cancelled_at": None,
    }
    phase = compute_event_runtime_phase(base_doc, now=current)
    if phase in (
        FestiveCheckInPhase.PRE_EVENT.value,
        FestiveCheckInPhase.DURING_EVENT.value,
        FestiveCheckInPhase.POST_EVENT.value,
    ):
        base_doc["status"] = FestiveEventStatus.ACTIVE.value
    elif phase == "completed":
        base_doc["status"] = FestiveEventStatus.COMPLETED.value

    return base_doc, None


def cancel_festive_event_doc(
    event_doc: dict[str, Any], *, now: datetime | None = None
) -> dict[str, Any]:
    """Cancel a scheduled/active Festive Shield event and mark pending slots cancelled."""
    current = _ensure_utc(now or datetime.now(UTC))
    updated = dict(event_doc)
    updated["status"] = FestiveEventStatus.CANCELLED.value
    updated["cancelled_at"] = current.isoformat()
    updated["updated_at"] = current.isoformat()
    new_checkins = []
    for slot in updated.get("checkins", []):
        s_copy = dict(slot)
        if s_copy.get("status") in (
            FestiveCheckInStatus.PENDING.value,
            FestiveCheckInStatus.SUGGESTED.value,
        ):
            s_copy["status"] = FestiveCheckInStatus.CANCELLED.value
        new_checkins.append(s_copy)
    updated["checkins"] = new_checkins
    return updated


def process_due_festive_checkins(
    *,
    repo: BreakLoopRepository,
    event_doc: dict[str, Any],
    user_email: str | None = None,
    notifier: NotificationProvider | None = None,
    now: datetime | None = None,
    cooldown_minutes: int = 45,
    missed_grace_minutes: int = 90,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """
    Process due Festive Shield check-ins idempotently.

    Respects cancellation, missed-event grace windows, duplicate-slot idempotency,
    and notification cooldowns. Never auto-notifies trusted contacts.
    """
    current = _ensure_utc(now or datetime.now(UTC))
    if event_doc.get("status") == FestiveEventStatus.CANCELLED.value:
        return event_doc, {
            "event_id": event_doc["event_id"],
            "skipped_reason": "event_cancelled",
            "processed_slots": [],
            "missed_slots": [],
            "cooldown_skipped_slots": [],
        }

    user_id = str(event_doc["user_id"])
    sensor_records = repo.list_sensor_records(user_id, limit=300)
    quit_plan = repo.get_quit_plan(user_id)
    craving_sessions = repo.list_craving_sessions(user_id, limit=150)
    attempts = repo.list_intervention_attempts(user_id, limit=150)
    vuln_history = repo.list_vulnerability_history(user_id, limit=50)

    processed_keys = {str(k) for k in event_doc.get("processed_slot_keys", [])}
    last_notif_raw = event_doc.get("last_notification_at")
    last_notif_dt = _ensure_utc(datetime.fromisoformat(str(last_notif_raw))) if last_notif_raw else None

    updated = dict(event_doc)
    new_checkins: list[dict[str, Any]] = []
    processed_slots: list[dict[str, Any]] = []
    missed_slots: list[str] = []
    cooldown_skipped: list[str] = []

    for slot in event_doc.get("checkins", []):
        s_copy = dict(slot)
        slot_key = str(s_copy["slot_key"])
        idempotency_key = f"{event_doc['event_id']}:{slot_key}"
        sched_utc = _ensure_utc(datetime.fromisoformat(str(s_copy["scheduled_for_utc"])))

        if s_copy.get("status") != FestiveCheckInStatus.PENDING.value or idempotency_key in processed_keys:
            new_checkins.append(s_copy)
            continue

        if current < sched_utc:
            new_checkins.append(s_copy)
            continue

        if (current - sched_utc) > timedelta(minutes=missed_grace_minutes):
            s_copy["status"] = FestiveCheckInStatus.MISSED.value
            s_copy["processed_at"] = current.isoformat()
            processed_keys.add(idempotency_key)
            missed_slots.append(slot_key)
            new_checkins.append(s_copy)
            continue

        if last_notif_dt and (current - last_notif_dt) < timedelta(minutes=cooldown_minutes):
            s_copy["status"] = FestiveCheckInStatus.SKIPPED_COOLDOWN.value
            s_copy["processed_at"] = current.isoformat()
            processed_keys.add(idempotency_key)
            cooldown_skipped.append(slot_key)
            new_checkins.append(s_copy)
            continue

        event_with_phase = dict(event_doc)
        event_with_phase["runtime_phase"] = s_copy["phase"]
        assessment = assess_vulnerability(
            sensor_records=sensor_records,
            quit_plan=quit_plan,
            craving_sessions=craving_sessions,
            intervention_attempts=attempts,
            vulnerability_history=vuln_history,
            mood="social",
            current_trigger=(event_doc.get("expected_triggers") or [None])[0],
            active_festive_event=event_with_phase,
            now=current,
        )

        delivery_status = "in_app_pending"
        if event_doc.get("notify_via_email") and notifier and user_email:
            delivery = notifier.send_email(
                user_id=user_id,
                recipient_email=user_email,
                recipient_name="BreakLoop member",
                subject=f"BreakLoop Festive Shield check-in · {event_doc['title']}",
                body_text=(
                    f"Gentle {s_copy['phase'].replace('_', ' ')} check-in for {event_doc['title']}.\n"
                    f"Status summary: {assessment['human_explanation']}\n"
                    "Open BreakLoop Festive Shield or Craving Rescue whenever helpful."
                ),
                category="festive_shield_checkin",
                metadata={"event_id": event_doc["event_id"], "slot_key": slot_key},
            )
            delivery_status = delivery.delivery_status

        s_copy["status"] = FestiveCheckInStatus.SUGGESTED.value
        s_copy["processed_at"] = current.isoformat()
        s_copy["notification_status"] = delivery_status
        s_copy["vulnerability_score"] = assessment["experimental_score"]
        s_copy["vulnerability_explanation"] = assessment["human_explanation"]
        s_copy["idempotency_key"] = idempotency_key
        processed_keys.add(idempotency_key)
        last_notif_dt = current
        processed_slots.append(
            {
                "checkin_id": s_copy["checkin_id"],
                "slot_key": slot_key,
                "phase": s_copy["phase"],
                "vulnerability_score": assessment["experimental_score"],
                "notification_status": delivery_status,
                "auto_contact_triggered": False,
            }
        )
        new_checkins.append(s_copy)

    updated["checkins"] = new_checkins
    updated["processed_slot_keys"] = sorted(processed_keys)
    if last_notif_dt:
        updated["last_notification_at"] = last_notif_dt.isoformat()

    phase_now = compute_event_runtime_phase(updated, now=current)
    if phase_now == "completed":
        updated["status"] = FestiveEventStatus.COMPLETED.value
    elif phase_now in (
        FestiveCheckInPhase.PRE_EVENT.value,
        FestiveCheckInPhase.DURING_EVENT.value,
        FestiveCheckInPhase.POST_EVENT.value,
    ):
        updated["status"] = FestiveEventStatus.ACTIVE.value
    updated["updated_at"] = current.isoformat()
    repo.put_festive_event(updated)

    return updated, {
        "event_id": event_doc["event_id"],
        "evaluated_at": current.isoformat(),
        "processed_slots": processed_slots,
        "missed_slots": missed_slots,
        "cooldown_skipped_slots": cooldown_skipped,
    }


def acknowledge_festive_checkin(
    *,
    repo: BreakLoopRepository,
    event_doc: dict[str, Any],
    checkin_id: str,
    experiencing_craving: bool,
    mood: str,
    stress_level: int | None,
    note: str = "",
    now: datetime | None = None,
) -> tuple[dict[str, Any], dict[str, Any] | None, str | None]:
    """Record a user check-in response and return context-aware recommendations."""
    current = _ensure_utc(now or datetime.now(UTC))
    target = next(
        (c for c in event_doc.get("checkins", []) if c.get("checkin_id") == checkin_id),
        None,
    )
    if not target:
        return event_doc, None, "Scheduled check-in was not found for this event."

    user_id = str(event_doc["user_id"])
    sensor_records = repo.list_sensor_records(user_id, limit=300)
    quit_plan = repo.get_quit_plan(user_id)
    craving_sessions = repo.list_craving_sessions(user_id, limit=150)
    attempts = repo.list_intervention_attempts(user_id, limit=150)
    vuln_history = repo.list_vulnerability_history(user_id, limit=50)

    event_with_phase = dict(event_doc)
    event_with_phase["runtime_phase"] = target["phase"]
    trigger = (event_doc.get("expected_triggers") or ["Social gathering"])[0]
    assessment = assess_vulnerability(
        sensor_records=sensor_records,
        quit_plan=quit_plan,
        craving_sessions=craving_sessions,
        intervention_attempts=attempts,
        vulnerability_history=vuln_history,
        mood=mood,
        stress_level=stress_level,
        current_trigger=trigger,
        active_festive_event=event_with_phase,
        now=current,
    )

    intensity_estimate = max(3, min(10, round(assessment["experimental_score"] / 10)))
    ranking = rank_interventions(
        trigger=trigger,
        intensity=intensity_estimate if experiencing_craving else max(4, intensity_estimate - 1),
        mood=mood,
        preferred_categories=[str(c) for c in event_doc.get("preferred_categories", [])],
        motivations=[str(m) for m in (quit_plan or {}).get("motivations", [])],
        history=attempts,
        event_context=str(event_doc.get("title", "")),
        now=current,
    )

    new_checkins = []
    for slot in event_doc.get("checkins", []):
        s_copy = dict(slot)
        if s_copy.get("checkin_id") == checkin_id:
            s_copy["status"] = FestiveCheckInStatus.ACKNOWLEDGED.value
            s_copy["acknowledged_at"] = current.isoformat()
            s_copy["mood"] = mood
            s_copy["stress_level"] = stress_level
            s_copy["experiencing_craving"] = experiencing_craving
            s_copy["note"] = note.strip()
            s_copy["vulnerability_score"] = assessment["experimental_score"]
        new_checkins.append(s_copy)

    updated = dict(event_doc)
    updated["checkins"] = new_checkins
    updated["updated_at"] = current.isoformat()
    repo.put_festive_event(updated)

    return (
        updated,
        {
            "checkin_id": checkin_id,
            "experiencing_craving": experiencing_craving,
            "assessment": assessment,
            "top_recommendation": ranking["recommendations"][0] if ranking["recommendations"] else None,
            "craving_rescue_prefill": {
                "trigger": trigger,
                "mood": mood,
                "intensity": intensity_estimate,
                "event_context": f"{event_doc['title']} ({target['phase'].replace('_', ' ')})",
            },
        },
        None,
    )


def submit_festive_reflection(
    *,
    repo: BreakLoopRepository,
    event_doc: dict[str, Any],
    req: FestiveReflectionRequest,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Save post-event reflection and incorporate newly discovered triggers into Quit Plan."""
    current = _ensure_utc(now or datetime.now(UTC))
    user_id = str(event_doc["user_id"])

    clean_new_triggers = [
        t.strip() for t in req.newly_identified_triggers if t.strip()
    ]
    clean_helpful = [
        h.strip() for h in req.helpful_interventions if h.strip()
    ]

    updated_plan_triggers: list[str] = []
    quit_plan_updated = False
    if req.incorporate_triggers_into_plan and clean_new_triggers:
        plan = repo.get_quit_plan(user_id)
        if plan:
            existing_triggers = [str(t) for t in plan.get("primary_triggers", [])]
            merged = list(dict.fromkeys([*existing_triggers, *clean_new_triggers]))[:10]
            if merged != existing_triggers:
                plan_copy = dict(plan)
                plan_copy["primary_triggers"] = merged
                plan_copy["updated_at"] = current.isoformat()
                repo.put_quit_plan(plan_copy)
                quit_plan_updated = True
            updated_plan_triggers = merged

    reflection_doc = {
        "submitted_at": current.isoformat(),
        "cravings_experienced_count": req.cravings_experienced_count,
        "smoked_during_event": req.smoked_during_event,
        "cigarettes_smoked": req.cigarettes_smoked if req.smoked_during_event else 0,
        "helpful_interventions": clean_helpful,
        "support_partner_helped": req.support_partner_helped,
        "newly_identified_triggers": clean_new_triggers,
        "incorporate_triggers_into_plan": req.incorporate_triggers_into_plan,
        "reflection_notes": req.reflection_notes.strip(),
        "quit_plan_updated": quit_plan_updated,
        "compassionate_summary": (
            "You stayed smoke-free through a high-cue social event — noticing what worked locks in confidence for future gatherings."
            if not req.smoked_during_event
            else "Thank you for logging honestly. Social gatherings carry strong cues, and every trigger you named strengthens your next plan."
        ),
    }

    updated = dict(event_doc)
    updated["reflection"] = reflection_doc
    updated["status"] = FestiveEventStatus.COMPLETED.value
    updated["updated_at"] = current.isoformat()
    repo.put_festive_event(updated)

    return {
        "event": updated,
        "reflection": reflection_doc,
        "quit_plan_updated": quit_plan_updated,
        "updated_plan_triggers": updated_plan_triggers,
    }


def run_nye_hackathon_demo(
    *,
    viewer_user_id: str,
    event_title: str = "New Year's Eve Terrace Countdown (Demo)",
    timezone_name: str = "Asia/Kolkata",
) -> dict[str, Any]:
    """
    Execute an isolated, reproducible 9-step NYE demonstration through real backend engines.

    Zero synthetic records or demo support actions ever write to the signed-in user's real data.
    """
    demo_now = datetime(2026, 12, 31, 17, 45, tzinfo=UTC)  # 23:15 IST on Dec 31
    event_start = datetime(2026, 12, 31, 15, 30, tzinfo=UTC)  # 21:00 IST Dec 31
    event_end = datetime(2026, 12, 31, 20, 0, tzinfo=UTC)  # 01:30 IST Jan 1

    with tempfile.TemporaryDirectory() as tmpdir:
        sandbox_store_path = str(Path(tmpdir) / "nye_demo_store.json")
        demo_repo = LocalJsonRepository(sandbox_store_path)
        demo_settings = replace(
            Settings.from_env(),
            environment="dev",
            local_dev_auth_enabled=True,
            notification_provider="local_outbox",
            support_link_base_url="http://localhost:3000/support-partner",
        )
        demo_notifier = LocalOutboxNotificationProvider(demo_repo)
        demo_user_id = f"demo-nye-{uuid.uuid4().hex[:8]}"

        demo_quit_plan = {
            "user_id": demo_user_id,
            "motivations": [
                "Wake up clear-headed on January 1",
                "Protect stamina for morning runs",
            ],
            "primary_triggers": ["Social gathering", "Alcohol / toasts", "Late-night fatigue"],
            "if_then_rules": [
                {
                    "if_trigger": "Friends head to the terrace during countdown",
                    "then_action": "Hold sparkling lime water and start a 3-minute delay timer",
                }
            ],
        }
        demo_repo.put_quit_plan(demo_quit_plan)

        # Accepted trusted partner in isolated sandbox
        partner_id = "demo_partner_ananya"
        demo_repo.put_trusted_contact(
            {
                "user_id": demo_user_id,
                "contact_id": partner_id,
                "name": "Ananya Verma (Demo Partner)",
                "relationship": "Close friend",
                "email": "ananya.demo@breakloop.local",
                "role": "primary",
                "invitation_status": ContactInvitationStatus.ACCEPTED.value,
                "notify_on_explicit_request": True,
                "share_trigger_context": True,
                "created_at": (demo_now - timedelta(days=5)).isoformat(),
            }
        )

        # Step 1: Activate Festive Shield event spanning midnight NYE
        event_req = FestiveEventCreateRequest(
            title=event_title,
            event_type=FestiveEventType.NEW_YEAR_CELEBRATION,
            timezone=timezone_name,
            starts_at=event_start,
            ends_at=event_end,
            location_label="Rooftop countdown gathering",
            expected_triggers=["Social gathering", "Alcohol / toasts"],
            preferred_categories=["breathing", "delay_timer", "grounding"],
            support_contact_id=partner_id,
            checkin_frequency_minutes=90,
            pre_event_lead_minutes=60,
            post_event_delay_minutes=60,
        )
        festive_doc, _ = create_or_update_festive_event(
            user_id=demo_user_id,
            req=event_req,
            trusted_contacts=demo_repo.list_trusted_contacts(demo_user_id),
            now=demo_now,
        )
        festive_doc["runtime_phase"] = FestiveCheckInPhase.DURING_EVENT.value
        demo_repo.put_festive_event(festive_doc)

        # Step 2: Synthetic heart rate history (baseline around 69 bpm, rising near 86 bpm at party)
        synthetic_records: list[dict[str, Any]] = []
        for idx in range(12):
            rec_time = demo_now - timedelta(hours=12 - idx)
            synthetic_records.append(
                {
                    "user_id": demo_user_id,
                    "record_id": f"sim_hr_base_{idx}",
                    "signal_key": f"{rec_time.isoformat()}#base_{idx}",
                    "heart_rate_bpm": 68 + (idx % 4),
                    "steps": 220,
                    "sleep_minutes": 395 if idx == 0 else None,
                    "in_exercise": False,
                    "provenance": "simulated_dev",
                    "recorded_at": rec_time.isoformat(),
                    "source_app": "Synthetic NYE Stream (simulated_dev)",
                }
            )
        stream_points = [71, 74, 78, 82, 86]
        for idx, bpm in enumerate(stream_points):
            rec_time = demo_now - timedelta(minutes=(len(stream_points) - 1 - idx) * 2)
            synthetic_records.append(
                {
                    "user_id": demo_user_id,
                    "record_id": f"sim_hr_live_{idx}",
                    "signal_key": f"{rec_time.isoformat()}#live_{idx}",
                    "heart_rate_bpm": bpm,
                    "steps": 140,
                    "in_exercise": False,
                    "provenance": "simulated_dev",
                    "recorded_at": rec_time.isoformat(),
                    "source_app": "Synthetic NYE Stream (simulated_dev)",
                }
            )

        # Step 3 & 4: Context-aware vulnerability assessment & explainable check-in suggestion
        assessment = assess_vulnerability(
            sensor_records=synthetic_records,
            quit_plan=demo_quit_plan,
            craving_sessions=[
                {
                    "session_id": "demo_past_1",
                    "trigger": "Social gathering",
                    "intensity": 6,
                    "created_at": (demo_now - timedelta(days=3)).isoformat(),
                }
            ],
            mood="restless",
            stress_level=7,
            current_trigger="Social gathering",
            active_festive_event=festive_doc,
            allow_simulated_sandbox=True,
            now=demo_now,
        )

        # Step 5 & 6: User confirms craving -> personalized Craving Rescue intervention ranking
        confirmed_craving = {
            "session_id": f"demo_crav_{uuid.uuid4().hex[:8]}",
            "intensity_before": max(7, assessment["checkin_prefill"]["estimated_intensity"]),
            "trigger": "Social gathering",
            "mood": "restless",
            "event_context": festive_doc["title"],
            "confirmed_by_user": True,
        }
        ranking = rank_interventions(
            trigger=confirmed_craving["trigger"],
            intensity=confirmed_craving["intensity_before"],
            mood=confirmed_craving["mood"],
            preferred_categories=["breathing", "delay_timer"],
            motivations=demo_quit_plan["motivations"],
            event_context=festive_doc["title"],
            now=demo_now,
        )
        chosen_intervention = ranking["recommendations"][0]

        # Step 7: User explicitly authorizes human support request -> real workflow state transitions
        support_result = create_support_request(
            repo=demo_repo,
            settings=demo_settings,
            user_id=demo_user_id,
            user_name="Alex (Demo User)",
            req=SupportRequestCreateRequest(
                craving_session_id=confirmed_craving["session_id"],
                trigger_summary="New Year's Eve rooftop social cues",
                user_note="Checking in for two minutes while folks step onto the terrace.",
                share_contact_phone=False,
                idempotency_key=f"demo-nye-{uuid.uuid4().hex[:8]}",
            ),
            notifier=demo_notifier,
            now=demo_now,
        )

        # Step 8: Trusted partner acknowledges via real single-use token verification
        outbox_emails = demo_repo.list_outbox_emails(demo_user_id, limit=5)
        action_url = str(outbox_emails[0]["action_url"])
        raw_partner_token = parse_qs(urlparse(action_url).query)["token"][0]
        ack_result, ack_err, _ = handle_partner_support_action(
            repo=demo_repo,
            settings=demo_settings,
            raw_token=raw_partner_token,
            action=PartnerRequestActionType.ACKNOWLEDGE_AVAILABLE,
            note="Right here! Grabbing warm water too — call me if you step out.",
            notifier=demo_notifier,
            now=demo_now + timedelta(minutes=2),
        )
        if ack_err:
            raise RuntimeError(f"Demo partner acknowledgment failed: {ack_err}")

        # Step 9: Post-intervention feedback updates intervention outcome cleanly
        intensity_after = 3
        feedback_delta = confirmed_craving["intensity_before"] - intensity_after
        reflection = {
            "cravings_experienced_count": 1,
            "smoked_during_event": False,
            "helped": True,
            "would_use_again": True,
            "intensity_before": confirmed_craving["intensity_before"],
            "intensity_after": intensity_after,
            "intensity_drop": feedback_delta,
            "helpful_intervention_id": chosen_intervention["intervention_id"],
            "helpful_intervention_title": chosen_intervention["title"],
            "support_partner_helped": True,
            "summary": (
                f"Craving dropped from {confirmed_craving['intensity_before']}/10 to {intensity_after}/10 "
                f"after '{chosen_intervention['title']}' and Ananya's acknowledgment — zero cigarettes smoked."
            ),
        }

        audit_events = demo_repo.list_support_events(
            demo_user_id, support_result["request"]["request_id"]
        )

        return {
            "demo_mode": True,
            "isolated_from_user_id": viewer_user_id,
            "synthetic_sensor_notice": (
                "All wearable heart-rate values in this New Year's Eve walkthrough are clearly labelled "
                "simulated_dev records running through real BreakLoop backend engines inside an isolated ephemeral store."
            ),
            "steps": [
                {
                    "step": 1,
                    "title": "Activate Festive Shield",
                    "status": "completed",
                    "detail": {
                        "event_id": festive_doc["event_id"],
                        "title": festive_doc["title"],
                        "timezone": festive_doc["timezone"],
                        "starts_at_local": festive_doc["starts_at_local"],
                        "ends_at_local": festive_doc["ends_at_local"],
                        "checkin_slots": len(festive_doc["checkins"]),
                    },
                },
                {
                    "step": 2,
                    "title": "Simulated Live Heart Rate Stream",
                    "status": "completed",
                    "detail": {
                        "provenance": "simulated_dev",
                        "stream_bpm": stream_points,
                        "rolling_median_bpm": assessment["baseline_summary"]["rolling_median_hr"],
                        "robust_z_score": assessment["baseline_summary"]["robust_z_score"],
                    },
                },
                {
                    "step": 3,
                    "title": "Context-Aware Vulnerability Assessment",
                    "status": "completed",
                    "detail": {
                        "experimental_score": assessment["experimental_score"],
                        "level": assessment["level"],
                        "auto_contact_triggered": assessment["auto_contact_triggered"],
                        "contributing_factors": assessment["contributing_factors"],
                        "excluded_factors": assessment["excluded_factors"],
                    },
                },
                {
                    "step": 4,
                    "title": "Explainable Check-In Suggestion",
                    "status": "completed",
                    "detail": {
                        "suggest_checkin": assessment["suggest_checkin"],
                        "human_explanation": assessment["human_explanation"],
                        "suggested_next_action_text": assessment["suggested_next_action_text"],
                    },
                },
                {
                    "step": 5,
                    "title": "User-Confirmed Craving",
                    "status": "completed",
                    "detail": confirmed_craving,
                },
                {
                    "step": 6,
                    "title": "Personalized Intervention Selection",
                    "status": "completed",
                    "detail": {
                        "selected_id": chosen_intervention["intervention_id"],
                        "selected_title": chosen_intervention["title"],
                        "score": chosen_intervention["score"],
                        "reasons": chosen_intervention["reasons"],
                        "all_top_3": [r["title"] for r in ranking["recommendations"][:3]],
                    },
                },
                {
                    "step": 7,
                    "title": "User-Authorized Support Request",
                    "status": "completed",
                    "detail": {
                        "request_id": support_result["request"]["request_id"],
                        "state_after_dispatch": support_result["request"]["status"],
                        "recipient_name": support_result["request"].get("active_contact_name"),
                        "delivery_status": (
                            support_result["request"].get("last_delivery", {}).get("delivery_status")
                        ),
                        "is_simulated_outbox": True,
                    },
                },
                {
                    "step": 8,
                    "title": "Trusted Contact Acknowledgment",
                    "status": "completed",
                    "detail": {
                        "final_request_status": (ack_result or {}).get("status"),
                        "acknowledged_by": support_result["request"].get("active_contact_name"),
                        "partner_note": "Right here! Grabbing warm water too — call me if you step out.",
                        "audit_events_count": len(audit_events),
                    },
                },
                {
                    "step": 9,
                    "title": "Post-Intervention Feedback",
                    "status": "completed",
                    "detail": reflection,
                },
            ],
            "catalog_count": len(INTERVENTION_CATALOG),
        }
