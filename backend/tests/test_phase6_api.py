"""Phase 6 tests: Festive Shield, timezone scheduling, EventBridge sweep, and NYE demo isolation."""

import json
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import parse_qs, urlparse

from breakloop.config import Settings
from breakloop.festive_shield import compute_event_runtime_phase
from breakloop.repository import LocalJsonRepository
from handlers.craving_sessions import lambda_handler as craving_sessions_handler
from handlers.festive_shield import lambda_handler as festive_shield_handler
from handlers.scheduler_sweep import lambda_handler as scheduler_sweep_handler
from handlers.support_circle import lambda_handler as support_circle_handler
from handlers.support_partner import lambda_handler as support_partner_handler
from handlers.vulnerability import lambda_handler as vulnerability_handler


def _jwt_event(
    method: str,
    path: str,
    body: Any = None,
    user_id: str = "user-a",
    email: str = "usera@breakloop.local",
) -> dict[str, Any]:
    return {
        "rawPath": path,
        "queryStringParameters": {},
        "requestContext": {
            "http": {"method": method, "path": path},
            "authorizer": {
                "jwt": {
                    "claims": {
                        "sub": user_id,
                        "email": email,
                        "name": "User A",
                    }
                }
            },
        },
        "body": json.dumps(body) if body is not None else None,
    }


def _setup_repo(tmp_path: Any) -> LocalJsonRepository:
    return LocalJsonRepository(str(tmp_path / "phase6_store.json"))


def _create_accepted_partner(repo: LocalJsonRepository, user_id: str = "user-a") -> str:
    invite_resp = support_circle_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-circle/contacts",
            {
                "name": "Priya Nair",
                "relationship": "Sister",
                "email": "priya@breakloop.local",
                "role": "primary",
            },
            user_id=user_id,
        ),
        None,
        repo=repo,
    )
    assert invite_resp["statusCode"] == 201
    invite_body = json.loads(invite_resp["body"])
    contact_id = str(invite_body["contact"]["contact_id"])
    outbox = repo.list_outbox_emails(user_id, limit=5)
    action_url = str(outbox[0]["action_url"])
    raw_token = parse_qs(urlparse(action_url).query)["invite"][0]

    accept_resp = support_partner_handler(
        {
            "rawPath": "/api/v1/support-partner/invite",
            "queryStringParameters": {},
            "requestContext": {"http": {"method": "POST", "path": "/api/v1/support-partner/invite"}},
            "body": json.dumps({"token": raw_token, "decision": "accept"}),
        },
        None,
        repo=repo,
    )
    assert accept_resp["statusCode"] == 200
    return contact_id


def test_event_creation_modification_and_partner_consent_guard(tmp_path: Any) -> None:
    repo = _setup_repo(tmp_path)
    # Create an unaccepted pending contact -> linking must fail
    pending_resp = support_circle_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-circle/contacts",
            {
                "name": "Unaccepted Contact",
                "relationship": "Colleague",
                "email": "pending@breakloop.local",
                "role": "backup",
            },
        ),
        None,
        repo=repo,
    )
    pending_id = json.loads(pending_resp["body"])["contact"]["contact_id"]

    blocked = festive_shield_handler(
        _jwt_event(
            "POST",
            "/api/v1/festive-shield/events",
            {
                "title": "Office Christmas Party",
                "event_type": "christmas_party",
                "timezone": "Asia/Kolkata",
                "starts_at": "2026-12-24T19:00:00+05:30",
                "ends_at": "2026-12-24T23:00:00+05:30",
                "expected_triggers": ["Alcohol / toasts"],
                "support_contact_id": pending_id,
            },
        ),
        None,
        repo=repo,
    )
    assert blocked["statusCode"] == 422

    accepted_id = _create_accepted_partner(repo)
    created = festive_shield_handler(
        _jwt_event(
            "POST",
            "/api/v1/festive-shield/events",
            {
                "title": "Office Christmas Party",
                "event_type": "christmas_party",
                "timezone": "Asia/Kolkata",
                "starts_at": "2026-12-24T19:00:00+05:30",
                "ends_at": "2026-12-24T23:00:00+05:30",
                "expected_triggers": ["Alcohol / toasts", "Friends smoking outside"],
                "preferred_categories": ["breathing"],
                "support_contact_id": accepted_id,
                "checkin_frequency_minutes": 90,
            },
        ),
        None,
        repo=repo,
    )
    assert created["statusCode"] == 201
    event_data = json.loads(created["body"])["event"]
    event_id = event_data["event_id"]
    assert event_data["preparation_plan"]["has_sufficient_history"] is False
    assert event_data["preparation_plan"]["support_partner_prep"]["partner_configured"] is True

    # Modify title & frequency
    updated = festive_shield_handler(
        _jwt_event(
            "PUT",
            f"/api/v1/festive-shield/events/{event_id}",
            {
                "title": "Office Christmas Dinner (Updated)",
                "event_type": "christmas_party",
                "timezone": "Asia/Kolkata",
                "starts_at": "2026-12-24T19:00:00+05:30",
                "ends_at": "2026-12-24T23:30:00+05:30",
                "expected_triggers": ["Alcohol / toasts"],
                "support_contact_id": accepted_id,
                "checkin_frequency_minutes": 60,
            },
        ),
        None,
        repo=repo,
    )
    assert updated["statusCode"] == 200
    assert json.loads(updated["body"])["event"]["title"] == "Office Christmas Dinner (Updated)"


def test_timezone_boundaries_and_overnight_events(tmp_path: Any) -> None:
    repo = _setup_repo(tmp_path)
    resp = festive_shield_handler(
        _jwt_event(
            "POST",
            "/api/v1/festive-shield/events",
            {
                "title": "NYE Midnight Rooftop",
                "event_type": "new_year_celebration",
                "timezone": "America/New_York",
                # Dec 31 21:00 EST -> Jan 1 02:30 EST (overnight across year & midnight)
                "starts_at": "2026-12-31T21:00:00-05:00",
                "ends_at": "2027-01-01T02:30:00-05:00",
                "expected_triggers": ["Social gathering"],
                "checkin_frequency_minutes": 90,
                "pre_event_lead_minutes": 60,
                "post_event_delay_minutes": 60,
            },
        ),
        None,
        repo=repo,
    )
    assert resp["statusCode"] == 201
    ev = json.loads(resp["body"])["event"]
    # UTC start is 2027-01-01T02:00:00+00:00, local stays 2026-12-31T21:00:00-05:00
    assert ev["starts_at"].startswith("2027-01-01T02:00:00")
    assert ev["starts_at_local"].startswith("2026-12-31T21:00:00-05:00")
    assert ev["ends_at_local"].startswith("2027-01-01T02:30:00-05:00")
    phases = [slot["phase"] for slot in ev["checkins"]]
    assert phases[0] == "pre_event"
    assert "during_event" in phases
    assert phases[-1] == "post_event"
    assert (
        compute_event_runtime_phase(ev, now=datetime(2027, 1, 1, 4, 0, tzinfo=UTC))
        == "during_event"
    )


def test_trigger_personalization_and_reflection_feedback(tmp_path: Any) -> None:
    repo = _setup_repo(tmp_path)
    repo.put_quit_plan(
        {
            "user_id": "user-a",
            "quit_strategy": "cold_turkey",
            "quit_date": "2026-12-01",
            "baseline_cpd": 10,
            "pack_size": 20,
            "pack_cost": 300,
            "currency": "INR",
            "target_cpd": 0,
            "primary_triggers": ["Morning coffee"],
            "motivations": ["Breathing easier"],
            "if_then_rules": [
                {
                    "if_trigger": "I step near smokers",
                    "then_action": "Sip cold water and switch rooms",
                }
            ],
        }
    )
    # Add real craving history
    craving_sessions_handler(
        _jwt_event(
            "POST",
            "/api/v1/craving-sessions",
            {
                "intensity": 8,
                "trigger": "Winter wedding reception",
                "mood": "stressed",
                "notes": "Waiting between ceremonies",
            },
        ),
        None,
        repo=repo,
    )

    created = festive_shield_handler(
        _jwt_event(
            "POST",
            "/api/v1/festive-shield/events",
            {
                "title": "Cousin Winter Wedding",
                "event_type": "winter_wedding",
                "timezone": "Asia/Kolkata",
                "starts_at": "2026-12-20T18:00:00+05:30",
                "ends_at": "2026-12-20T23:00:00+05:30",
                "expected_triggers": ["Winter wedding reception"],
            },
        ),
        None,
        repo=repo,
    )
    ev = json.loads(created["body"])["event"]
    assert ev["preparation_plan"]["has_sufficient_history"] is True
    assert ev["preparation_plan"]["historical_triggers"][0]["trigger"] == "Winter wedding reception"
    assert len(ev["preparation_plan"]["recommended_activities"]) == 3

    refl_resp = festive_shield_handler(
        _jwt_event(
            "POST",
            f"/api/v1/festive-shield/events/{ev['event_id']}/reflection",
            {
                "cravings_experienced_count": 2,
                "smoked_during_event": False,
                "helpful_interventions": ["box_breathing"],
                "newly_identified_triggers": ["Champagne toast"],
                "incorporate_triggers_into_plan": True,
                "reflection_notes": "Stepped out onto the lawn for breathing.",
            },
        ),
        None,
        repo=repo,
    )
    assert refl_resp["statusCode"] == 200
    refl_data = json.loads(refl_resp["body"])
    assert refl_data["quit_plan_updated"] is True
    assert "Champagne toast" in repo.get_quit_plan("user-a")["primary_triggers"]


def test_scheduled_checkins_idempotency_cooldown_and_cancellation(tmp_path: Any) -> None:
    repo = _setup_repo(tmp_path)
    repo.put_user_profile({"user_id": "user-a", "email": "usera@breakloop.local"})
    start = datetime(2026, 12, 25, 18, 0, tzinfo=UTC)
    end = datetime(2026, 12, 25, 22, 0, tzinfo=UTC)
    created = festive_shield_handler(
        _jwt_event(
            "POST",
            "/api/v1/festive-shield/events",
            {
                "title": "Christmas Eve Gala",
                "event_type": "christmas_party",
                "timezone": "UTC",
                "starts_at": start.isoformat(),
                "ends_at": end.isoformat(),
                "expected_triggers": ["Alcohol / toasts"],
                "pre_event_lead_minutes": 60,
                "checkin_frequency_minutes": 30,
                "notify_via_email": True,
            },
        ),
        None,
        repo=repo,
    )
    ev = json.loads(created["body"])["event"]
    event_id = ev["event_id"]

    # Fire at pre-event time -> processes pre_event#0 cleanly (simulated_outbox)
    pre_fire = festive_shield_handler(
        _jwt_event(
            "POST",
            f"/api/v1/festive-shield/events/{event_id}/process-checkins",
            {"simulated_now": (start - timedelta(minutes=55)).isoformat()},
        ),
        None,
        repo=repo,
    )
    assert pre_fire["statusCode"] == 200
    pre_body = json.loads(pre_fire["body"])
    assert len(pre_body["scheduler_summary"]["processed_slots"]) == 1
    assert pre_body["scheduler_summary"]["processed_slots"][0]["notification_status"] == "simulated_outbox"
    assert pre_body["scheduler_summary"]["processed_slots"][0]["auto_contact_triggered"] is False

    # Duplicate run at same timestamp -> zero duplicate notifications
    dup_fire = festive_shield_handler(
        _jwt_event(
            "POST",
            f"/api/v1/festive-shield/events/{event_id}/process-checkins",
            {"simulated_now": (start - timedelta(minutes=55)).isoformat()},
        ),
        None,
        repo=repo,
    )
    assert json.loads(dup_fire["body"])["scheduler_summary"]["processed_slots"] == []

    # Fire during_event#0 cleanly (past initial 45m cooldown from start-55)
    festive_shield_handler(
        _jwt_event(
            "POST",
            f"/api/v1/festive-shield/events/{event_id}/process-checkins",
            {"simulated_now": (start + timedelta(minutes=35)).isoformat()},
        ),
        None,
        repo=repo,
    )
    # Schedule start+30 was missed? No, start+30 vs start+35 is 5 min late, cooldown from start-55 is 90m (>45m)
    # Check during_event#1 at start+60 fired 25m later -> hits cooldown!
    cool2 = festive_shield_handler(
        _jwt_event(
            "POST",
            f"/api/v1/festive-shield/events/{event_id}/process-checkins",
            {"simulated_now": (start + timedelta(minutes=62)).isoformat()},
        ),
        None,
        repo=repo,
    )
    assert "during_event#1" in json.loads(cool2["body"])["scheduler_summary"]["cooldown_skipped_slots"]

    # Cancel event -> stops further scheduled executions
    cancel_resp = festive_shield_handler(
        _jwt_event("POST", f"/api/v1/festive-shield/events/{event_id}/cancel"),
        None,
        repo=repo,
    )
    assert cancel_resp["statusCode"] == 200
    assert json.loads(cancel_resp["body"])["event"]["status"] == "cancelled"

    post_cancel = festive_shield_handler(
        _jwt_event(
            "POST",
            f"/api/v1/festive-shield/events/{event_id}/process-checkins",
            {"simulated_now": (end + timedelta(minutes=65)).isoformat()},
        ),
        None,
        repo=repo,
    )
    assert json.loads(post_cancel["body"])["scheduler_summary"]["skipped_reason"] == "event_cancelled"


def test_vulnerability_craving_rescue_and_support_integration_without_wearable(tmp_path: Any) -> None:
    repo = _setup_repo(tmp_path)
    accepted_id = _create_accepted_partner(repo)
    now = datetime.now(UTC)
    created = festive_shield_handler(
        _jwt_event(
            "POST",
            "/api/v1/festive-shield/events",
            {
                "title": "Active Holiday Mixer",
                "event_type": "christmas_party",
                "timezone": "UTC",
                "starts_at": (now - timedelta(minutes=30)).isoformat(),
                "ends_at": (now + timedelta(hours=3)).isoformat(),
                "expected_triggers": ["Social gathering"],
                "support_contact_id": accepted_id,
            },
        ),
        None,
        repo=repo,
    )
    ev = json.loads(created["body"])["event"]
    # Zero wearable records -> vulnerability assessment still integrates active Festive Shield context
    assert len(repo.list_sensor_records("user-a")) == 0
    vuln_resp = vulnerability_handler(
        _jwt_event(
            "POST",
            "/api/v1/vulnerability/assess",
            {"mood": "anxious", "stress_level": 8, "current_trigger": "Social gathering"},
        ),
        None,
        repo=repo,
    )
    assert vuln_resp["statusCode"] == 200
    vuln_data = json.loads(vuln_resp["body"])["assessment"]
    assert vuln_data["auto_contact_triggered"] is False
    assert vuln_data["festive_event"]["event_id"] == ev["event_id"]

    # User acknowledges scheduled check-in & receives tailored Craving Rescue handoff
    checkin_id = ev["checkins"][0]["checkin_id"]
    ack_resp = festive_shield_handler(
        _jwt_event(
            "POST",
            f"/api/v1/festive-shield/events/{ev['event_id']}/checkin-ack",
            {
                "checkin_id": checkin_id,
                "experiencing_craving": True,
                "mood": "anxious",
                "stress_level": 8,
            },
        ),
        None,
        repo=repo,
    )
    assert ack_resp["statusCode"] == 200
    outcome = json.loads(ack_resp["body"])["checkin_outcome"]
    assert outcome["top_recommendation"]["intervention_id"]
    assert "Active Holiday Mixer" in outcome["craving_rescue_prefill"]["event_context"]

    # Explicit user-authorized support request works with event context
    req_resp = support_circle_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-circle/requests",
            {
                "trigger_summary": "Social gathering at Active Holiday Mixer",
                "user_note": "Checking in from the mixer.",
                "idempotency_key": "festive-test-req-1",
            },
        ),
        None,
        repo=repo,
    )
    assert req_resp["statusCode"] == 201
    assert json.loads(req_resp["body"])["request"]["active_contact_id"] == accepted_id

    # Dedicated EventBridge sweep runs without HTTP auth error
    sweep_resp = scheduler_sweep_handler({"source": "aws.events"}, None, repo=repo)
    assert sweep_resp["statusCode"] == 200


def test_ownership_isolation_and_nye_demo_isolation(tmp_path: Any, monkeypatch: Any) -> None:
    repo = _setup_repo(tmp_path)
    monkeypatch.setenv("ENVIRONMENT", "dev")
    created = festive_shield_handler(
        _jwt_event(
            "POST",
            "/api/v1/festive-shield/events",
            {
                "title": "Private Family Dinner",
                "event_type": "custom",
                "timezone": "UTC",
                "starts_at": "2026-12-28T18:00:00+00:00",
                "ends_at": "2026-12-28T21:00:00+00:00",
                "expected_triggers": ["Family stress"],
            },
            user_id="user-a",
        ),
        None,
        repo=repo,
    )
    event_id = json.loads(created["body"])["event"]["event_id"]

    # Cross-user access must return 404
    cross = festive_shield_handler(
        _jwt_event("GET", f"/api/v1/festive-shield/events/{event_id}", user_id="user-b"),
        None,
        repo=repo,
    )
    assert cross["statusCode"] == 404

    # Unauthenticated access must fail with 401
    unauth = festive_shield_handler(
        {
            "rawPath": "/api/v1/festive-shield/events",
            "requestContext": {"http": {"method": "GET", "path": "/api/v1/festive-shield/events"}},
        },
        None,
        repo=repo,
    )
    assert unauth["statusCode"] == 401

    # Isolated NYE Hackathon demo runs all 9 steps and leaves user-a untouched
    demo_resp = festive_shield_handler(
        _jwt_event("POST", "/api/v1/festive-shield/demo-nye", {"timezone": "Asia/Kolkata"}),
        None,
        repo=repo,
    )
    assert demo_resp["statusCode"] == 200
    demo_body = json.loads(demo_resp["body"])
    assert demo_body["demo_mode"] is True
    assert len(demo_body["steps"]) == 9
    assert demo_body["steps"][2]["detail"]["auto_contact_triggered"] is False
    assert demo_body["steps"][7]["detail"]["final_request_status"] == "acknowledged"
    assert demo_body["steps"][8]["detail"]["smoked_during_event"] is False
    # Verify real user data untouched
    assert len(repo.list_festive_events("user-a")) == 1
    assert len(repo.list_sensor_records("user-a")) == 0
    assert len(repo.list_support_requests("user-a")) == 0
    assert Settings.from_env().festive_events_table == "breakloop-dev-festive-events"
