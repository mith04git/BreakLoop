"""Phase 4 tests: physiological baseline, vulnerability engine, simulator, benchmark, and API security."""

import json
from datetime import UTC, datetime, timedelta
from typing import Any

import boto3
import pytest
from breakloop.baseline import compute_physiological_baseline
from breakloop.config import Settings
from breakloop.repository import DynamoDBRepository
from breakloop.schemas import (
    DataProvenance,
    SignalQualityStatus,
    SimulationScenarioId,
)
from breakloop.vulnerability import assess_vulnerability
from breakloop.vulnerability_benchmark import (
    run_simulation_scenario,
    run_synthetic_benchmark,
)
from handlers.vulnerability import lambda_handler as vulnerability_handler
from handlers.wearables import lambda_handler as wearables_handler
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


def _create_phase4_tables() -> None:
    client = boto3.client("dynamodb", region_name="ap-south-1")
    for name, pk, sk in (
        ("breakloop-test-users", "user_id", None),
        ("breakloop-test-quit-plans", "user_id", None),
        ("breakloop-test-checkins", "user_id", "checkin_key"),
        ("breakloop-test-craving-sessions", "user_id", "session_key"),
        ("breakloop-test-intervention-history", "user_id", "attempt_key"),
        ("breakloop-test-wearable-signals", "user_id", "signal_key"),
        ("breakloop-test-wearable-preferences", "user_id", None),
        ("breakloop-test-vulnerability-history", "user_id", "assessment_key"),
        ("breakloop-test-trusted-contacts", "user_id", "contact_id"),
        ("breakloop-test-support-requests", "user_id", "request_id"),
        ("breakloop-test-support-events", "user_id", "event_key"),
        ("breakloop-test-festive-events", "user_id", "event_id"),
    ):
        attrs = [{"AttributeName": pk, "AttributeType": "S"}]
        keys = [{"AttributeName": pk, "KeyType": "HASH"}]
        if sk:
            attrs.append({"AttributeName": sk, "AttributeType": "S"})
            keys.append({"AttributeName": sk, "KeyType": "RANGE"})
        client.create_table(
            TableName=name,
            BillingMode="PAY_PER_REQUEST",
            AttributeDefinitions=attrs,
            KeySchema=keys,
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
        "DYNAMODB_WEARABLE_SIGNALS_TABLE", "breakloop-test-wearable-signals"
    )
    monkeypatch.setenv(
        "DYNAMODB_WEARABLE_PREFERENCES_TABLE", "breakloop-test-wearable-preferences"
    )
    monkeypatch.setenv(
        "DYNAMODB_VULNERABILITY_HISTORY_TABLE", "breakloop-test-vulnerability-history"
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
    monkeypatch.setenv(
        "DYNAMODB_FESTIVE_EVENTS_TABLE", "breakloop-test-festive-events"
    )
    monkeypatch.setenv("USE_LOCAL_JSON_STORE", "false")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "testing")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "testing")

    with mock_aws():
        _create_phase4_tables()
        yield DynamoDBRepository(Settings.from_env())


def test_baseline_cold_start_and_missing_data() -> None:
    now = datetime.now(UTC)
    empty_res = compute_physiological_baseline([], now=now)
    assert empty_res["baseline_ready"] is False
    assert empty_res["cold_start"] is True
    assert empty_res["signal_quality"] == SignalQualityStatus.MISSING.value

    few_records = [
        {
            "recorded_at": (now - timedelta(minutes=10 * i)).isoformat(),
            "heart_rate_bpm": 70 + i,
            "in_exercise": False,
            "provenance": DataProvenance.REAL_HEALTH_CONNECT.value,
        }
        for i in range(3)
    ]
    partial_res = compute_physiological_baseline(few_records, now=now)
    assert partial_res["baseline_ready"] is False
    assert partial_res["resting_sample_count"] == 3


def test_baseline_robust_mad_anomaly_and_zero_mad() -> None:
    now = datetime.now(UTC)
    # Zero MAD case: all prior resting readings identical (70 bpm), then spike to 88
    zero_mad_records = [
        {
            "recorded_at": (now - timedelta(hours=i + 1)).isoformat(),
            "heart_rate_bpm": 70,
            "in_exercise": False,
            "provenance": DataProvenance.MANUAL_ENTRY.value,
        }
        for i in range(6)
    ] + [
        {
            "recorded_at": (now - timedelta(minutes=5)).isoformat(),
            "heart_rate_bpm": 88,
            "in_exercise": False,
            "provenance": DataProvenance.MANUAL_ENTRY.value,
        }
    ]
    zero_mad_res = compute_physiological_baseline(zero_mad_records, now=now)
    assert zero_mad_res["baseline_ready"] is True
    assert zero_mad_res["zero_mad_fallback"] is True
    assert zero_mad_res["effective_scale_bpm"] == 2.0
    assert zero_mad_res["robust_z_score"] > 2.5
    assert zero_mad_res["is_physiological_anomaly"] is True

    # Realistic MAD spread with outlier robustness
    spread_records = [
        {
            "recorded_at": (now - timedelta(hours=i + 1)).isoformat(),
            "heart_rate_bpm": hr,
            "in_exercise": False,
            "provenance": DataProvenance.REAL_HEALTH_CONNECT.value,
        }
        for i, hr in enumerate([68, 70, 71, 72, 74, 70, 69])
    ] + [
        {
            "recorded_at": (now - timedelta(minutes=5)).isoformat(),
            "heart_rate_bpm": 91,
            "in_exercise": False,
            "provenance": DataProvenance.REAL_HEALTH_CONNECT.value,
        }
    ]
    res = compute_physiological_baseline(spread_records, now=now)
    assert res["baseline_ready"] is True
    assert res["zero_mad_fallback"] is False
    assert res["is_physiological_anomaly"] is True


def test_exercise_filtering_stale_detection_and_simulated_isolation() -> None:
    now = datetime.now(UTC)
    records = [
        {
            "recorded_at": (now - timedelta(hours=i + 1)).isoformat(),
            "heart_rate_bpm": 70 + (i % 3),
            "in_exercise": False,
            "provenance": DataProvenance.REAL_HEALTH_CONNECT.value,
        }
        for i in range(6)
    ]
    # Add simulated outlier that MUST be excluded from real baseline
    records.append(
        {
            "recorded_at": (now - timedelta(minutes=12)).isoformat(),
            "heart_rate_bpm": 150,
            "in_exercise": False,
            "provenance": DataProvenance.SIMULATED_DEV.value,
        }
    )
    # Add current exercise HR reading
    records.append(
        {
            "recorded_at": (now - timedelta(minutes=3)).isoformat(),
            "heart_rate_bpm": 142,
            "in_exercise": True,
            "provenance": DataProvenance.REAL_HEALTH_CONNECT.value,
        }
    )

    baseline = compute_physiological_baseline(records, now=now)
    assert baseline["simulated_excluded_count"] == 1
    assert baseline["exercise_hr_excluded_count"] == 1
    assert baseline["signal_quality"] == SignalQualityStatus.EXERCISE_CONFOUNDED.value
    assert baseline["is_physiological_anomaly"] is False

    vuln = assess_vulnerability(sensor_records=records, now=now)
    assert vuln["can_diagnose_craving"] is False
    assert vuln["is_clinical_relapse_prediction"] is False
    assert vuln["auto_contact_triggered"] is False
    assert vuln["suggest_checkin"] is False
    assert any("exercise" in item.lower() for item in vuln["excluded_factors"])

    # Stale reading check
    stale_only = [
        {
            "recorded_at": (now - timedelta(hours=6)).isoformat(),
            "heart_rate_bpm": 98,
            "in_exercise": False,
            "provenance": DataProvenance.MANUAL_ENTRY.value,
        }
    ]
    stale_base = compute_physiological_baseline(stale_only, now=now)
    assert stale_base["signal_quality"] == SignalQualityStatus.STALE.value


def test_wearable_ingestion_dedup_deletion_and_access_control(
    dynamo_repo: DynamoDBRepository,
) -> None:
    now = datetime.now(UTC)

    # Unauthenticated access rejected
    unauth = wearables_handler(
        {"rawPath": "/api/v1/wearables/records", "requestContext": {"http": {"method": "GET"}}},
        None,
        repo=dynamo_repo,
    )
    assert unauth["statusCode"] == 401

    batch = [
        {
            "source_record_id": f"hc-{i}",
            "recorded_at": (now - timedelta(minutes=(7 - i) * 15)).isoformat(),
            "heart_rate_bpm": 70 + (i % 3),
            "steps": 450,
            "in_exercise": False,
            "source_app": "com.example.boatcrest",
            "provenance": "real_health_connect",
        }
        for i in range(6)
    ]
    ingest_resp = wearables_handler(
        _jwt_event(
            "POST",
            "/api/v1/wearables/ingest",
            user_id="user-a",
            body={"provenance": "real_health_connect", "records": batch},
        ),
        None,
        repo=dynamo_repo,
    )
    assert ingest_resp["statusCode"] == 201
    ingest_body = json.loads(ingest_resp["body"])
    assert ingest_body["ingested_count"] == 6
    assert ingest_body["baseline"]["baseline_ready"] is True

    # Re-ingesting identical batch deduplicates cleanly
    dup_resp = wearables_handler(
        _jwt_event(
            "POST",
            "/api/v1/wearables/ingest",
            user_id="user-a",
            body={"provenance": "real_health_connect", "records": batch},
        ),
        None,
        repo=dynamo_repo,
    )
    assert dup_resp["statusCode"] == 200
    assert json.loads(dup_resp["body"])["deduplicated_count"] == 6

    # User B cannot see or delete User A's records
    b_list = json.loads(
        wearables_handler(
            _jwt_event("GET", "/api/v1/wearables/records", user_id="user-b"),
            None,
            repo=dynamo_repo,
        )["body"]
    )
    assert b_list["count"] == 0

    a_list = json.loads(
        wearables_handler(
            _jwt_event("GET", "/api/v1/wearables/records", user_id="user-a"),
            None,
            repo=dynamo_repo,
        )["body"]
    )
    first_id = a_list["records"][0]["record_id"]

    b_del = wearables_handler(
        _jwt_event("DELETE", f"/api/v1/wearables/records/{first_id}", user_id="user-b"),
        None,
        repo=dynamo_repo,
    )
    assert b_del["statusCode"] == 404

    # User A deletes single record
    a_del = wearables_handler(
        _jwt_event("DELETE", f"/api/v1/wearables/records/{first_id}", user_id="user-a"),
        None,
        repo=dynamo_repo,
    )
    assert a_del["statusCode"] == 200


def test_vulnerability_assessment_cooldown_and_craving_rescue_integration(
    dynamo_repo: DynamoDBRepository,
) -> None:
    now = datetime.now(UTC)
    records = [
        {
            "source_record_id": f"r-{i}",
            "recorded_at": (now - timedelta(hours=6 - i)).isoformat(),
            "heart_rate_bpm": 69 + (i % 2),
            "in_exercise": False,
            "provenance": "real_health_connect",
        }
        for i in range(6)
    ] + [
        {
            "source_record_id": "r-now",
            "recorded_at": (now - timedelta(minutes=5)).isoformat(),
            "heart_rate_bpm": 91,
            "sleep_minutes": 300,
            "in_exercise": False,
            "provenance": "real_health_connect",
        }
    ]
    wearables_handler(
        _jwt_event(
            "POST",
            "/api/v1/wearables/ingest",
            user_id="user-a",
            body={"provenance": "real_health_connect", "records": records},
        ),
        None,
        repo=dynamo_repo,
    )

    # First assessment elevates and suggests a check-in
    assess_resp = vulnerability_handler(
        _jwt_event(
            "POST",
            "/api/v1/vulnerability/assess",
            user_id="user-a",
            body={
                "mood": "stressed",
                "stress_level": 8,
                "current_trigger": "Work stress",
                "event_context": "winter_party",
            },
        ),
        None,
        repo=dynamo_repo,
    )
    assert assess_resp["statusCode"] == 200
    assess_body = json.loads(assess_resp["body"])
    assessment_id = assess_body["assessment_id"]
    assert assess_body["assessment"]["suggest_checkin"] is True
    assert assess_body["assessment"]["is_clinical_relapse_prediction"] is False

    # User dismisses check-in -> cooldown activates
    dismiss_resp = vulnerability_handler(
        _jwt_event(
            "POST",
            "/api/v1/vulnerability/checkin-feedback",
            user_id="user-a",
            body={
                "assessment_id": assessment_id,
                "outcome": "dismissed",
                "dismiss_reason": "Busy right now",
            },
        ),
        None,
        repo=dynamo_repo,
    )
    assert dismiss_resp["statusCode"] == 200
    assert json.loads(dismiss_resp["body"])["open_craving_rescue"] is False

    # Subsequent assessment respects cooldown
    second_assess = json.loads(
        vulnerability_handler(
            _jwt_event(
                "POST",
                "/api/v1/vulnerability/assess",
                user_id="user-a",
                body={
                    "mood": "stressed",
                    "stress_level": 8,
                    "current_trigger": "Work stress",
                },
            ),
            None,
            repo=dynamo_repo,
        )["body"]
    )
    assert second_assess["assessment"]["cooldown"]["in_cooldown"] is True
    assert second_assess["assessment"]["suggest_checkin"] is False

    # Confirming an assessment returns Craving Rescue prefill + ranked recommendations
    confirm_resp = vulnerability_handler(
        _jwt_event(
            "POST",
            "/api/v1/vulnerability/checkin-feedback",
            user_id="user-a",
            body={
                "assessment_id": second_assess["assessment_id"],
                "outcome": "confirmed",
            },
        ),
        None,
        repo=dynamo_repo,
    )
    assert confirm_resp["statusCode"] == 200
    confirm_body = json.loads(confirm_resp["body"])
    assert confirm_body["open_craving_rescue"] is True
    assert confirm_body["prefill"]["trigger"] == "Work stress"
    assert len(confirm_body["recommendation_bundle"]["recommendations"]) == 8


def test_simulation_scenarios_and_synthetic_benchmark(
    dynamo_repo: DynamoDBRepository,
) -> None:
    for scenario in SimulationScenarioId:
        out = run_simulation_scenario(scenario)
        assert out["is_simulation"] is True
        assert out["contaminated_real_baseline"] is False

    # Simulator endpoint must not contaminate user's real wearable records
    sim_resp = vulnerability_handler(
        _jwt_event(
            "POST",
            "/api/v1/vulnerability/simulate",
            user_id="user-a",
            body={"scenario_id": "exercise_elevation"},
        ),
        None,
        repo=dynamo_repo,
    )
    assert sim_resp["statusCode"] == 200
    assert dynamo_repo.list_sensor_records("user-a") == []

    benchmark = run_synthetic_benchmark()
    assert benchmark["is_clinical_validation"] is False
    assert (
        benchmark["breakloop_explainable_engine"]["accuracy"]
        > benchmark["naive_threshold_hr_gt_95"]["accuracy"]
    )
    assert (
        benchmark["breakloop_explainable_engine"]["false_positives"]
        < benchmark["naive_threshold_hr_gt_95"]["false_positives"]
    )


def test_real_time_stream_assessment_and_isolation(
    dynamo_repo: DynamoDBRepository,
) -> None:
    now = datetime.now(UTC)
    warmup = [
        {
            "source_record_id": f"sim-w-{i}",
            "recorded_at": (now - timedelta(minutes=20 - i * 2)).isoformat(),
            "heart_rate_bpm": 70 + (i % 3),
            "in_exercise": False,
            "source_app": "breakloop_synthetic_stream",
            "provenance": "simulated_dev",
        }
        for i in range(6)
    ]

    # 1. Exercise stream suppresses HR spike via real baseline/vulnerability engine
    ex_stream = warmup + [
        {
            "source_record_id": "sim-ex-now",
            "recorded_at": now.isoformat(),
            "heart_rate_bpm": 138,
            "in_exercise": True,
            "exercise_label": "Brisk run",
            "source_app": "breakloop_synthetic_stream",
            "provenance": "simulated_dev",
        }
    ]
    ex_resp = json.loads(
        vulnerability_handler(
            _jwt_event(
                "POST",
                "/api/v1/vulnerability/assess-stream",
                user_id="user-a",
                body={
                    "records": ex_stream,
                    "mood": "steady",
                    "stress_level": 2,
                },
            ),
            None,
            repo=dynamo_repo,
        )["body"]
    )
    assert ex_resp["is_simulation"] is True
    assert ex_resp["is_physical_smartwatch"] is False
    assert ex_resp["contaminated_real_records"] is False
    assert ex_resp["assessment"]["signal_freshness"] == SignalQualityStatus.EXERCISE_CONFOUNDED.value
    assert ex_resp["assessment"]["suggest_checkin"] is False

    # 2. Stressful stream crosses threshold, suggests check-in, and handles confirmation + Support Circle handoff
    stress_stream = warmup + [
        {
            "source_record_id": "sim-stress-now",
            "recorded_at": now.isoformat(),
            "heart_rate_bpm": 93,
            "sleep_minutes": 310,
            "in_exercise": False,
            "source_app": "breakloop_synthetic_stream",
            "provenance": "simulated_dev",
        }
    ]
    stress_resp = json.loads(
        vulnerability_handler(
            _jwt_event(
                "POST",
                "/api/v1/vulnerability/assess-stream",
                user_id="user-a",
                body={
                    "records": stress_stream,
                    "mood": "stressed",
                    "stress_level": 8,
                    "current_trigger": "Work stress",
                    "confirm_craving": True,
                    "authorize_support_circle": True,
                },
            ),
            None,
            repo=dynamo_repo,
        )["body"]
    )
    assert stress_resp["assessment"]["suggest_checkin"] is True
    assert stress_resp["craving_rescue"]["open_craving_rescue"] is True
    assert len(stress_resp["craving_rescue"]["recommendation_bundle"]["recommendations"]) == 8
    assert stress_resp["support_handoff"]["delivered"] is False

    # 3. Dismissed prompt enforces cooldown on subsequent stream ticks
    cooldown_resp = json.loads(
        vulnerability_handler(
            _jwt_event(
                "POST",
                "/api/v1/vulnerability/assess-stream",
                user_id="user-a",
                body={
                    "records": stress_stream,
                    "mood": "stressed",
                    "stress_level": 8,
                    "current_trigger": "Work stress",
                    "prompt_history": [
                        {
                            "prompt_outcome": "dismissed",
                            "prompt_feedback_at": (now - timedelta(minutes=5)).isoformat(),
                        }
                    ],
                },
            ),
            None,
            repo=dynamo_repo,
        )["body"]
    )
    assert cooldown_resp["assessment"]["cooldown"]["in_cooldown"] is True
    assert cooldown_resp["assessment"]["suggest_checkin"] is False

    # 4. Real user sensor records & vulnerability history remain completely uncontaminated
    assert dynamo_repo.list_sensor_records("user-a") == []
    assert dynamo_repo.list_vulnerability_history("user-a") == []
