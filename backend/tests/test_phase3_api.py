"""Phase 3 tests: adaptive recommendation engine, craving sessions, idempotency, analytics, and access control."""

import json
from datetime import UTC, datetime, timedelta
from typing import Any

import boto3
import pytest
from breakloop.config import Settings
from breakloop.craving_analytics import compute_craving_analytics
from breakloop.integrations import (
    SupportCircleNotifier,
    VulnerabilityInterventionRequest,
    recommend_for_vulnerability_context,
)
from breakloop.interventions import rank_interventions
from breakloop.repository import DynamoDBRepository
from handlers.craving_analytics import lambda_handler as craving_analytics_handler
from handlers.craving_sessions import lambda_handler as craving_sessions_handler
from handlers.dashboard import lambda_handler as dashboard_handler
from handlers.intervention_attempts import (
    lambda_handler as intervention_attempts_handler,
)
from handlers.onboarding import lambda_handler as onboarding_handler
from handlers.recommendations import lambda_handler as recommendations_handler
from moto import mock_aws


def _jwt_event(
    method: str,
    path: str,
    body: Any = None,
    user_id: str = "user-a",
    query_params: dict[str, str] | None = None,
) -> dict[str, Any]:
    return {
        "rawPath": path,
        "queryStringParameters": query_params or {},
        "requestContext": {
            "http": {"method": method, "path": path},
            "authorizer": {
                "jwt": {
                    "claims": {
                        "sub": user_id,
                        "email": f"{user_id}@example.com",
                    }
                }
            },
        },
        "body": json.dumps(body) if isinstance(body, (dict, list)) else body,
    }


def _create_all_tables() -> None:
    client = boto3.client("dynamodb", region_name="ap-south-1")
    client.create_table(
        TableName="breakloop-test-users",
        BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[{"AttributeName": "user_id", "AttributeType": "S"}],
        KeySchema=[{"AttributeName": "user_id", "KeyType": "HASH"}],
    )
    client.create_table(
        TableName="breakloop-test-quit-plans",
        BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[{"AttributeName": "user_id", "AttributeType": "S"}],
        KeySchema=[{"AttributeName": "user_id", "KeyType": "HASH"}],
    )
    client.create_table(
        TableName="breakloop-test-checkins",
        BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[
            {"AttributeName": "user_id", "AttributeType": "S"},
            {"AttributeName": "checkin_key", "AttributeType": "S"},
        ],
        KeySchema=[
            {"AttributeName": "user_id", "KeyType": "HASH"},
            {"AttributeName": "checkin_key", "KeyType": "RANGE"},
        ],
    )
    client.create_table(
        TableName="breakloop-test-craving-sessions",
        BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[
            {"AttributeName": "user_id", "AttributeType": "S"},
            {"AttributeName": "session_key", "AttributeType": "S"},
        ],
        KeySchema=[
            {"AttributeName": "user_id", "KeyType": "HASH"},
            {"AttributeName": "session_key", "KeyType": "RANGE"},
        ],
    )
    client.create_table(
        TableName="breakloop-test-intervention-history",
        BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[
            {"AttributeName": "user_id", "AttributeType": "S"},
            {"AttributeName": "attempt_key", "AttributeType": "S"},
        ],
        KeySchema=[
            {"AttributeName": "user_id", "KeyType": "HASH"},
            {"AttributeName": "attempt_key", "KeyType": "RANGE"},
        ],
    )
    client.create_table(
        TableName="breakloop-test-wearable-preferences",
        BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[{"AttributeName": "user_id", "AttributeType": "S"}],
        KeySchema=[{"AttributeName": "user_id", "KeyType": "HASH"}],
    )
    client.create_table(
        TableName="breakloop-test-trusted-contacts",
        BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[
            {"AttributeName": "user_id", "AttributeType": "S"},
            {"AttributeName": "contact_id", "AttributeType": "S"},
        ],
        KeySchema=[
            {"AttributeName": "user_id", "KeyType": "HASH"},
            {"AttributeName": "contact_id", "KeyType": "RANGE"},
        ],
    )
    client.create_table(
        TableName="breakloop-test-support-requests",
        BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[
            {"AttributeName": "user_id", "AttributeType": "S"},
            {"AttributeName": "request_id", "AttributeType": "S"},
        ],
        KeySchema=[
            {"AttributeName": "user_id", "KeyType": "HASH"},
            {"AttributeName": "request_id", "KeyType": "RANGE"},
        ],
    )
    client.create_table(
        TableName="breakloop-test-support-events",
        BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[
            {"AttributeName": "user_id", "AttributeType": "S"},
            {"AttributeName": "event_key", "AttributeType": "S"},
        ],
        KeySchema=[
            {"AttributeName": "user_id", "KeyType": "HASH"},
            {"AttributeName": "event_key", "KeyType": "RANGE"},
        ],
    )


@pytest.fixture
def dynamo_repo(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("ENVIRONMENT", "dev")
    monkeypatch.setenv("AWS_REGION", "ap-south-1")
    monkeypatch.setenv("DYNAMODB_USERS_TABLE", "breakloop-test-users")
    monkeypatch.setenv("DYNAMODB_QUIT_PLANS_TABLE", "breakloop-test-quit-plans")
    monkeypatch.setenv("DYNAMODB_CHECKINS_TABLE", "breakloop-test-checkins")
    monkeypatch.setenv(
        "DYNAMODB_CRAVING_SESSIONS_TABLE", "breakloop-test-craving-sessions"
    )
    monkeypatch.setenv(
        "DYNAMODB_INTERVENTION_HISTORY_TABLE", "breakloop-test-intervention-history"
    )
    monkeypatch.setenv(
        "DYNAMODB_WEARABLE_PREFERENCES_TABLE", "breakloop-test-wearable-preferences"
    )
    monkeypatch.setenv(
        "DYNAMODB_TRUSTED_CONTACTS_TABLE", "breakloop-test-trusted-contacts"
    )
    monkeypatch.setenv(
        "DYNAMODB_SUPPORT_REQUESTS_TABLE", "breakloop-test-support-requests"
    )
    monkeypatch.setenv(
        "DYNAMODB_SUPPORT_EVENTS_TABLE", "breakloop-test-support-events"
    )
    monkeypatch.setenv("USE_LOCAL_JSON_STORE", "false")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "testing")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "testing")

    with mock_aws():
        _create_all_tables()
        yield DynamoDBRepository(Settings.from_env())


def test_cold_start_and_trigger_based_recommendations() -> None:
    stress_bundle = rank_interventions(
        trigger="Work stress",
        intensity=8,
        mood="stressed",
        history=[],
    )
    assert stress_bundle["cold_start"] is True
    assert stress_bundle["is_clinically_validated"] is False
    assert "not clinically validated" in stress_bundle["notice"].lower()
    top_stress = stress_bundle["recommendations"][0]
    assert top_stress["intervention_id"] in ("paced_breathing", "grounding_54321")
    assert any("Work stress" in reason for reason in top_stress["reasons"])

    coffee_bundle = rank_interventions(
        trigger="Morning coffee",
        intensity=4,
        mood="steady",
        preferred_categories=["replacement"],
        history=[],
    )
    top_coffee = coffee_bundle["recommendations"][0]
    assert top_coffee["intervention_id"] == "habit_replacement"


def test_feedback_personalization_and_recency() -> None:
    old_time = (datetime.now(UTC) - timedelta(days=2)).isoformat()
    history = [
        {
            "intervention_id": "quick_distraction",
            "session_id": "s-1",
            "pre_intensity": 8,
            "started_at": old_time,
            "feedback": {
                "helped": "helped",
                "post_intensity": 3,
                "would_use_again": True,
            },
        },
        {
            "intervention_id": "quick_distraction",
            "session_id": "s-2",
            "pre_intensity": 7,
            "started_at": old_time,
            "feedback": {
                "helped": "helped",
                "post_intensity": 2,
                "would_use_again": True,
            },
        },
        {
            "intervention_id": "paced_breathing",
            "session_id": "s-3",
            "pre_intensity": 7,
            "started_at": old_time,
            "feedback": {
                "helped": "did_not_help",
                "post_intensity": 8,
                "would_use_again": False,
            },
        },
    ]

    ranked = rank_interventions(
        trigger="Work stress",
        intensity=6,
        mood="stressed",
        history=history,
    )
    by_id = {r["intervention_id"]: r for r in ranked["recommendations"]}
    assert (
        by_id["quick_distraction"]["score_breakdown"]["feedback_helpfulness"]
        > by_id["paced_breathing"]["score_breakdown"]["feedback_helpfulness"]
    )
    assert (
        by_id["quick_distraction"]["score_breakdown"]["intensity_reduction"] > 0
    )

    # In-session recency penalty applies if quick_distraction was already tried in current session
    history.append(
        {
            "intervention_id": "quick_distraction",
            "session_id": "s-current",
            "pre_intensity": 6,
            "started_at": datetime.now(UTC).isoformat(),
            "feedback": None,
        }
    )
    in_session = rank_interventions(
        trigger="Work stress",
        intensity=6,
        mood="stressed",
        history=history,
        session_id="s-current",
    )
    in_session_by_id = {r["intervention_id"]: r for r in in_session["recommendations"]}
    assert (
        in_session_by_id["quick_distraction"]["score_breakdown"]["recency_adjustment"]
        == -0.25
    )


def test_missing_historical_data_analytics() -> None:
    empty = compute_craving_analytics(sessions=[], attempts=[])
    assert empty["total_sessions"] == 0
    assert empty["intervention_completion_rate"] is None
    assert empty["data_sufficiency"]["has_sufficient_sessions"] is False
    assert "no craving rescue sessions" in empty["data_sufficiency"]["message"].lower()


def test_invalid_craving_intensity_rejected(dynamo_repo: DynamoDBRepository) -> None:
    for invalid in (0, 11):
        resp = craving_sessions_handler(
            _jwt_event(
                "POST",
                "/api/v1/craving-sessions",
                body={
                    "intensity": invalid,
                    "trigger": "Work stress",
                    "mood": "stressed",
                },
            ),
            None,
            repo=dynamo_repo,
        )
        assert resp["statusCode"] == 422


def test_session_lifecycle_idempotent_feedback_access_control_and_dashboard_sync(
    dynamo_repo: DynamoDBRepository,
) -> None:
    # Seed user-a onboarding so Phase 2 dashboard calculations are active
    quit_date = (datetime.now(UTC) - timedelta(days=3)).date().isoformat()
    onb_resp = onboarding_handler(
        _jwt_event(
            "PUT",
            "/api/v1/onboarding",
            user_id="user-a",
            body={
                "display_name": "Maya",
                "years_smoked": 4,
                "cigarettes_per_day": 10,
                "pack_size": 20,
                "pack_cost": 300,
                "currency": "INR",
                "past_quit_attempts": 1,
                "fagerstrom": {
                    "time_to_first_cigarette": "31_to_60",
                    "difficult_in_forbidden_places": False,
                    "most_difficult_cigarette": "any_other",
                    "more_in_first_hours": False,
                    "smoke_when_ill_in_bed": False,
                },
                "primary_triggers": ["Work stress", "Morning coffee"],
                "motivations": ["Breathing easier"],
                "quit_strategy": "cold_turkey",
                "quit_date": quit_date,
                "target_cpd": 0,
            },
        ),
        None,
        repo=dynamo_repo,
    )
    assert onb_resp["statusCode"] == 200

    # 1. Start a craving session
    create_resp = craving_sessions_handler(
        _jwt_event(
            "POST",
            "/api/v1/craving-sessions",
            user_id="user-a",
            body={
                "intensity": 8,
                "trigger": "Work stress",
                "mood": "stressed",
                "notes": "Deadline afternoon",
            },
        ),
        None,
        repo=dynamo_repo,
    )
    assert create_resp["statusCode"] == 201
    create_body = json.loads(create_resp["body"])
    session_id = create_body["session"]["session_id"]
    assert len(create_body["recommendation_bundle"]["recommendations"]) == 8

    # 2. Access control: user-b cannot read, patch, or delete user-a's session
    for method in ("GET", "PATCH", "DELETE"):
        forbidden_resp = craving_sessions_handler(
            _jwt_event(
                method,
                f"/api/v1/craving-sessions/{session_id}",
                user_id="user-b",
                body={"notes": "tamper"} if method == "PATCH" else None,
            ),
            None,
            repo=dynamo_repo,
        )
        assert forbidden_resp["statusCode"] == 404

    # 3. Record a cancelled attempt, then a completed attempt
    cancel_attempt_resp = intervention_attempts_handler(
        _jwt_event(
            "POST",
            "/api/v1/interventions/attempts",
            user_id="user-a",
            body={
                "session_id": session_id,
                "intervention_id": "delay_countdown",
                "status": "started",
                "duration_seconds": 0,
            },
        ),
        None,
        repo=dynamo_repo,
    )
    assert cancel_attempt_resp["statusCode"] == 201
    cancel_attempt_id = json.loads(cancel_attempt_resp["body"])["attempt"]["attempt_id"]

    patch_cancel = intervention_attempts_handler(
        _jwt_event(
            "PATCH",
            f"/api/v1/interventions/attempts/{cancel_attempt_id}",
            user_id="user-a",
            body={"status": "cancelled", "duration_seconds": 25},
        ),
        None,
        repo=dynamo_repo,
    )
    assert patch_cancel["statusCode"] == 200
    assert json.loads(patch_cancel["body"])["attempt"]["status"] == "cancelled"

    attempt_resp = intervention_attempts_handler(
        _jwt_event(
            "POST",
            "/api/v1/interventions/attempts",
            user_id="user-a",
            body={
                "session_id": session_id,
                "intervention_id": "paced_breathing",
                "status": "started",
                "duration_seconds": 0,
            },
        ),
        None,
        repo=dynamo_repo,
    )
    assert attempt_resp["statusCode"] == 201
    attempt_id = json.loads(attempt_resp["body"])["attempt"]["attempt_id"]

    # 4. Submit feedback with idempotency_key and request additional support (stub must NOT claim sent)
    feedback_payload = {
        "attempt_id": attempt_id,
        "idempotency_key": "idem-key-001",
        "post_intensity": 3,
        "helped": "helped",
        "smoked": False,
        "would_use_again": True,
        "needs_additional_support": True,
        "duration_seconds": 120,
    }
    fb_resp = craving_sessions_handler(
        _jwt_event(
            "POST",
            f"/api/v1/craving-sessions/{session_id}/feedback",
            user_id="user-a",
            body=feedback_payload,
        ),
        None,
        repo=dynamo_repo,
    )
    assert fb_resp["statusCode"] == 200
    fb_body = json.loads(fb_resp["body"])
    assert fb_body["idempotent_replay"] is False
    assert fb_body["support_handoff"]["delivered"] is False
    assert fb_body["support_handoff"]["backend_implemented"] is True
    assert fb_body["support_handoff"]["status"] == "no_accepted_contacts"

    # 5. Duplicate submission with same idempotency_key replays safely without duplicate check-ins
    replay_resp = craving_sessions_handler(
        _jwt_event(
            "POST",
            f"/api/v1/craving-sessions/{session_id}/feedback",
            user_id="user-a",
            body=feedback_payload,
        ),
        None,
        repo=dynamo_repo,
    )
    assert replay_resp["statusCode"] == 200
    assert json.loads(replay_resp["body"])["idempotent_replay"] is True

    # Different idempotency key for same attempt returns 409 conflict
    conflict_resp = craving_sessions_handler(
        _jwt_event(
            "POST",
            f"/api/v1/craving-sessions/{session_id}/feedback",
            user_id="user-a",
            body={**feedback_payload, "idempotency_key": "idem-key-other"},
        ),
        None,
        repo=dynamo_repo,
    )
    assert conflict_resp["statusCode"] == 409

    # 6. Existing Phase 2 dashboard reflects exactly ONE synced resisted craving (no double count)
    dash_resp = dashboard_handler(
        _jwt_event("GET", "/api/v1/dashboard", user_id="user-a"),
        None,
        repo=dynamo_repo,
    )
    assert dash_resp["statusCode"] == 200
    dash = json.loads(dash_resp["body"])
    assert dash["total_resisted"] == 1
    assert dash["total_slips"] == 0
    assert dash["streak_days"] >= 3

    # 7. Analytics accuracy check
    analytics_resp = craving_analytics_handler(
        _jwt_event("GET", "/api/v1/craving-analytics", user_id="user-a"),
        None,
        repo=dynamo_repo,
    )
    assert analytics_resp["statusCode"] == 200
    analytics = json.loads(analytics_resp["body"])
    assert analytics["total_sessions"] == 1
    assert analytics["cravings_managed_without_smoking"] == 1
    assert analytics["total_attempts"] == 2
    assert analytics["completed_attempts"] == 1
    assert analytics["intervention_completion_rate"] == 50.0
    assert analytics["before_after_intensity"]["avg_before"] == 8.0
    assert analytics["before_after_intensity"]["avg_after"] == 3.0
    assert analytics["before_after_intensity"]["avg_delta"] == 5.0
    assert analytics["top_triggers"][0]["trigger"] == "Work stress"

    # 8. Recommendations endpoint works directly
    rec_resp = recommendations_handler(
        _jwt_event(
            "POST",
            "/api/v1/interventions/recommend",
            user_id="user-a",
            body={"intensity": 6, "trigger": "Work stress", "mood": "stressed"},
        ),
        None,
        repo=dynamo_repo,
    )
    assert rec_resp["statusCode"] == 200

    # 9. Deleting the craving session cleans up linked check-in
    del_resp = craving_sessions_handler(
        _jwt_event("DELETE", f"/api/v1/craving-sessions/{session_id}", user_id="user-a"),
        None,
        repo=dynamo_repo,
    )
    assert del_resp["statusCode"] == 200
    dash_after_del = json.loads(
        dashboard_handler(
            _jwt_event("GET", "/api/v1/dashboard", user_id="user-a"),
            None,
            repo=dynamo_repo,
        )["body"]
    )
    assert dash_after_del["total_resisted"] == 0


def test_future_integration_contracts(dynamo_repo: DynamoDBRepository) -> None:
    vuln_req = VulnerabilityInterventionRequest(
        user_id="user-x",
        trigger="Social gatherings",
        estimated_intensity=7,
        mood="social",
        event_context="festive_new_year",
    )
    bundle = recommend_for_vulnerability_context(vuln_req)
    assert len(bundle["recommendations"]) == 8

    handoff = SupportCircleNotifier(
        repo=dynamo_repo, settings=Settings.from_env()
    ).prepare_support_handoff("user-x", "sess-1")
    assert handoff.delivered is False
    assert handoff.backend_implemented is True
    assert handoff.status == "no_accepted_contacts"
