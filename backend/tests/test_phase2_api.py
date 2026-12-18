"""Phase 2 API, validation, assessment, and DynamoDB (moto) integration tests."""

import json
from datetime import UTC, datetime, timedelta
from typing import Any

import boto3
import pytest
from breakloop.assessment import (
    calculate_dependence_reflection,
    calculate_financial_projection,
)
from breakloop.config import Settings
from breakloop.dashboard_calc import compute_dashboard_summary
from breakloop.repository import DynamoDBRepository
from breakloop.schemas import (
    DependenceBand,
    FagerstromResponses,
    MostDifficultCigarette,
    TimeToFirstCigarette,
)
from handlers.checkins import lambda_handler as checkins_handler
from handlers.dashboard import lambda_handler as dashboard_handler
from handlers.onboarding import lambda_handler as onboarding_handler
from handlers.quit_plan import lambda_handler as quit_plan_handler
from moto import mock_aws


def _jwt_event(
    method: str,
    path: str,
    body: Any = None,
    user_id: str = "cognito-sub-123",
    email: str = "alex@example.com",
) -> dict[str, Any]:
    return {
        "rawPath": path,
        "requestContext": {
            "http": {"method": method, "path": path},
            "authorizer": {
                "jwt": {
                    "claims": {
                        "sub": user_id,
                        "email": email,
                    }
                }
            },
        },
        "body": json.dumps(body) if isinstance(body, (dict, list)) else body,
    }


def _create_phase2_tables() -> None:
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


@pytest.fixture
def dynamo_repo(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("ENVIRONMENT", "dev")
    monkeypatch.setenv("AWS_REGION", "ap-south-1")
    monkeypatch.setenv("DYNAMODB_USERS_TABLE", "breakloop-test-users")
    monkeypatch.setenv("DYNAMODB_QUIT_PLANS_TABLE", "breakloop-test-quit-plans")
    monkeypatch.setenv("DYNAMODB_CHECKINS_TABLE", "breakloop-test-checkins")
    monkeypatch.setenv("USE_LOCAL_JSON_STORE", "false")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "testing")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "testing")

    with mock_aws():
        _create_phase2_tables()
        settings = Settings.from_env()
        yield DynamoDBRepository(settings)


def test_dependence_reflection_non_diagnostic_scoring() -> None:
    high_responses = FagerstromResponses(
        time_to_first_cigarette=TimeToFirstCigarette.WITHIN_5,
        difficult_in_forbidden_places=True,
        most_difficult_cigarette=MostDifficultCigarette.FIRST_MORNING,
        more_in_first_hours=True,
        smoke_when_ill_in_bed=True,
    )
    result = calculate_dependence_reflection(high_responses, cigarettes_per_day=25)
    assert result.is_clinical_diagnosis is False
    assert result.score == 9
    assert result.band == DependenceBand.HIGH
    assert "does not diagnose" in result.notice.lower()


def test_financial_projection_math() -> None:
    proj = calculate_financial_projection(baseline_cpd=10, pack_size=20, pack_cost=300.0)
    assert proj["cost_per_cigarette"] == 15.0
    assert proj["daily_cost"] == 150.0
    assert proj["weekly_cost"] == 1050.0
    assert proj["monthly_cost"] == 4500.0


def test_unauthenticated_requests_are_rejected(dynamo_repo: DynamoDBRepository) -> None:
    event = {"rawPath": "/api/v1/dashboard", "requestContext": {"http": {"method": "GET"}}}
    resp = dashboard_handler(event, None, repo=dynamo_repo)
    assert resp["statusCode"] == 401
    body = json.loads(resp["body"])
    assert body["error"]["code"] == "unauthorized"


def test_onboarding_validation_rejects_malformed_payload(
    dynamo_repo: DynamoDBRepository,
) -> None:
    bad_event = _jwt_event(
        "PUT",
        "/api/v1/onboarding",
        body={
            "display_name": "   ",
            "years_smoked": -1,
            "cigarettes_per_day": 0,
            "pack_cost": -10,
        },
    )
    resp = onboarding_handler(bad_event, None, repo=dynamo_repo)
    assert resp["statusCode"] == 422
    body = json.loads(resp["body"])
    assert body["error"]["code"] == "validation_error"
    assert len(body["error"]["details"]) >= 1


def test_end_to_end_onboarding_quit_plan_checkins_and_dashboard(
    dynamo_repo: DynamoDBRepository,
) -> None:
    quit_date = (datetime.now(UTC) - timedelta(days=5)).date().isoformat()
    onboarding_payload = {
        "display_name": "Aarav",
        "years_smoked": 6,
        "cigarettes_per_day": 12,
        "pack_size": 20,
        "pack_cost": 340,
        "currency": "INR",
        "past_quit_attempts": 2,
        "fagerstrom": {
            "time_to_first_cigarette": "6_to_30",
            "difficult_in_forbidden_places": False,
            "most_difficult_cigarette": "first_morning",
            "more_in_first_hours": True,
            "smoke_when_ill_in_bed": False,
        },
        "primary_triggers": ["Morning coffee", "Work stress"],
        "motivations": ["Breathing easier", "Saving for travel"],
        "quit_strategy": "cold_turkey",
        "quit_date": quit_date,
        "target_cpd": 0,
    }

    onboard_resp = onboarding_handler(
        _jwt_event("PUT", "/api/v1/onboarding", body=onboarding_payload),
        None,
        repo=dynamo_repo,
    )
    assert onboard_resp["statusCode"] == 200
    onboard_body = json.loads(onboard_resp["body"])
    assert onboard_body["onboarded"] is True
    assert onboard_body["dependence_reflection"]["score"] == 5
    assert onboard_body["quit_plan"]["baseline_cpd"] == 12

    # Log a resisted craving check-in
    checkin_resp = checkins_handler(
        _jwt_event(
            "POST",
            "/api/v1/check-ins",
            body={
                "checkin_type": "craving_resisted",
                "intensity": 6,
                "trigger": "Work stress",
                "mood": "focused",
                "note": "Used 2 minutes of paced breathing.",
            },
        ),
        None,
        repo=dynamo_repo,
    )
    assert checkin_resp["statusCode"] == 201
    checkin_id = json.loads(checkin_resp["body"])["checkin"]["checkin_id"]

    # Reject manual check-in spoofing real_health_connect provenance
    spoof_resp = checkins_handler(
        _jwt_event(
            "POST",
            "/api/v1/check-ins",
            body={
                "checkin_type": "craving_resisted",
                "intensity": 4,
                "trigger": "Coffee",
                "provenance": "real_health_connect",
            },
        ),
        None,
        repo=dynamo_repo,
    )
    assert spoof_resp["statusCode"] == 422

    # Dashboard aggregates real plan + check-in
    dash_resp = dashboard_handler(
        _jwt_event("GET", "/api/v1/dashboard"),
        None,
        repo=dynamo_repo,
    )
    assert dash_resp["statusCode"] == 200
    dash = json.loads(dash_resp["body"])
    assert dash["has_quit_plan"] is True
    assert dash["streak_days"] >= 5
    assert dash["total_resisted"] == 1
    assert dash["cigarettes_avoided"] >= 60
    assert dash["money_saved"] > 0

    # Compassionate setback reset logs a slip and gently restarts streak
    reset_resp = quit_plan_handler(
        _jwt_event(
            "POST",
            "/api/v1/quit-plan/setback-reset",
            body={
                "trigger": "Social gatherings",
                "reflection_note": "Stepped outside with friends; adjusting plan.",
                "reset_streak_timer": True,
                "adjusted_target_cpd": 2,
            },
        ),
        None,
        repo=dynamo_repo,
    )
    assert reset_resp["statusCode"] == 200
    reset_body = json.loads(reset_resp["body"])
    assert reset_body["quit_plan"]["setback_count"] == 1
    assert "not failure" in reset_body["supportive_message"].lower()

    # Delete check-in cleanup
    del_resp = checkins_handler(
        _jwt_event("DELETE", f"/api/v1/check-ins/{checkin_id}"),
        None,
        repo=dynamo_repo,
    )
    assert del_resp["statusCode"] == 200


def test_dashboard_summary_empty_state() -> None:
    summary = compute_dashboard_summary(profile=None, quit_plan=None, checkins=[])
    assert summary["has_quit_plan"] is False
    assert summary["streak_days"] == 0
    assert summary["cigarettes_avoided"] == 0
    assert len(summary["daily_series"]) == 14
