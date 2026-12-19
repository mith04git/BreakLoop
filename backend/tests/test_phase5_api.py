"""Phase 5 tests: Support Circle, SES/outbox reliability, conditional concurrency, Partner portal, and Settings."""

import json
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import parse_qs, urlparse

import boto3
import pytest
from botocore.exceptions import ClientError
from breakloop.config import Settings
from breakloop.notifications import (
    AwsSesNotificationProvider,
    NotificationDeliveryResult,
)
from breakloop.repository import ConcurrentStateConflictError, DynamoDBRepository
from breakloop.support_workflow import (
    evaluate_request_timeouts_and_escalation,
    inspect_invitation_token,
)
from handlers.craving_sessions import lambda_handler as craving_sessions_handler
from handlers.intervention_attempts import (
    lambda_handler as intervention_attempts_handler,
)
from handlers.settings import lambda_handler as settings_handler
from handlers.support_circle import lambda_handler as support_circle_handler
from handlers.support_partner import lambda_handler as support_partner_handler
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


def _create_phase5_tables() -> None:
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
        ("breakloop-test-support-events", "user_id", "event_key"),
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

    client.create_table(
        TableName="breakloop-test-trusted-contacts",
        BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[
            {"AttributeName": "user_id", "AttributeType": "S"},
            {"AttributeName": "contact_id", "AttributeType": "S"},
            {"AttributeName": "invite_token_hash", "AttributeType": "S"},
        ],
        KeySchema=[
            {"AttributeName": "user_id", "KeyType": "HASH"},
            {"AttributeName": "contact_id", "KeyType": "RANGE"},
        ],
        GlobalSecondaryIndexes=[
            {
                "IndexName": "invite_token_hash-index",
                "KeySchema": [{"AttributeName": "invite_token_hash", "KeyType": "HASH"}],
                "Projection": {"ProjectionType": "ALL"},
            }
        ],
    )

    client.create_table(
        TableName="breakloop-test-support-requests",
        BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[
            {"AttributeName": "user_id", "AttributeType": "S"},
            {"AttributeName": "request_id", "AttributeType": "S"},
            {"AttributeName": "active_token_hash", "AttributeType": "S"},
        ],
        KeySchema=[
            {"AttributeName": "user_id", "KeyType": "HASH"},
            {"AttributeName": "request_id", "KeyType": "RANGE"},
        ],
        GlobalSecondaryIndexes=[
            {
                "IndexName": "active_token_hash-index",
                "KeySchema": [{"AttributeName": "active_token_hash", "KeyType": "HASH"}],
                "Projection": {"ProjectionType": "ALL"},
            }
        ],
    )


class CaptureNotifier:
    """In-memory test notifier recording dispatched emails and action tokens."""

    def __init__(self, *, fail_mode: str | None = None) -> None:
        self.sent: list[dict[str, Any]] = []
        self.fail_mode = fail_mode

    def send_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        subject: str,
        body_text: str,
        category: str,
        action_url: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> NotificationDeliveryResult:
        now_iso = datetime.now(UTC).isoformat()
        if self.fail_mode == "hard":
            return NotificationDeliveryResult(
                provider="aws_ses",
                delivery_status="failed",
                is_simulated=False,
                message_id=None,
                error_message="SES MessageRejected",
                sent_at=now_iso,
                ambiguous_failure=False,
            )
        if self.fail_mode == "ambiguous":
            return NotificationDeliveryResult(
                provider="aws_ses",
                delivery_status="failed",
                is_simulated=False,
                message_id=None,
                error_message="SES ServiceUnavailable",
                sent_at=now_iso,
                ambiguous_failure=True,
            )

        self.sent.append(
            {
                "recipient_email": recipient_email,
                "subject": subject,
                "body_text": body_text,
                "category": category,
                "action_url": action_url,
                "metadata": metadata or {},
            }
        )
        return NotificationDeliveryResult(
            provider="local_outbox_simulated",
            delivery_status="simulated_outbox",
            is_simulated=True,
            message_id=f"msg-{len(self.sent)}",
            error_message=None,
            sent_at=now_iso,
            ambiguous_failure=False,
        )


def _extract_query_param(url: str, key: str) -> str:
    return parse_qs(urlparse(url).query)[key][0]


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
    monkeypatch.setenv("USE_LOCAL_JSON_STORE", "false")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "testing")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "testing")

    with mock_aws():
        _create_phase5_tables()
        yield DynamoDBRepository(Settings.from_env())


def _invite_and_accept(
    dynamo_repo: DynamoDBRepository,
    notifier: CaptureNotifier,
    *,
    user_id: str = "user-a",
    name: str,
    email: str,
    role: str,
) -> tuple[str, str]:
    resp = support_circle_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-circle/contacts",
            user_id=user_id,
            body={
                "name": name,
                "relationship": "Friend",
                "email": email,
                "role": role,
                "share_trigger_context": False,
                "share_user_phone": True,
                "user_phone": "+91-90000-00000",
            },
        ),
        None,
        repo=dynamo_repo,
        notifier=notifier,
    )
    assert resp["statusCode"] == 201
    contact_id = json.loads(resp["body"])["contact"]["contact_id"]
    invite_token = _extract_query_param(notifier.sent[-1]["action_url"], "invite")

    accept_resp = support_partner_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-partner/invite",
            body={"token": invite_token, "decision": "accept"},
        ),
        None,
        repo=dynamo_repo,
        notifier=notifier,
    )
    assert accept_resp["statusCode"] == 200
    return contact_id, invite_token


def test_contact_invitation_acceptance_expiry_reuse_and_revocation(
    dynamo_repo: DynamoDBRepository,
) -> None:
    notifier = CaptureNotifier()
    contact_id, used_token = _invite_and_accept(
        dynamo_repo, notifier, name="Riya", email="riya@example.com", role="primary"
    )

    # Reusing the single-use invitation token fails
    reuse_resp = support_partner_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-partner/invite",
            body={"token": used_token, "decision": "accept"},
        ),
        None,
        repo=dynamo_repo,
    )
    assert reuse_resp["statusCode"] == 409

    # Expired invitation token check
    invite_2 = support_circle_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-circle/contacts",
            body={
                "name": "Kabir",
                "relationship": "Brother",
                "email": "kabir@example.com",
                "role": "backup",
            },
        ),
        None,
        repo=dynamo_repo,
        notifier=notifier,
    )
    assert invite_2["statusCode"] == 201
    expired_token = _extract_query_param(notifier.sent[-1]["action_url"], "invite")
    future_time = datetime.now(UTC) + timedelta(hours=80)
    view, err = inspect_invitation_token(
        repo=dynamo_repo, raw_token=expired_token, now=future_time
    )
    assert view is None
    assert "expired" in (err or "").lower()

    # Unauthorized user-b cannot revoke user-a's contact
    unauth_revoke = support_circle_handler(
        _jwt_event(
            "POST",
            f"/api/v1/support-circle/contacts/{contact_id}/revoke",
            user_id="user-b",
        ),
        None,
        repo=dynamo_repo,
    )
    assert unauth_revoke["statusCode"] == 404

    # User-a revokes Riya -> cannot trigger support request without accepted contacts
    revoke_resp = support_circle_handler(
        _jwt_event(
            "POST",
            f"/api/v1/support-circle/contacts/{contact_id}/revoke",
            user_id="user-a",
        ),
        None,
        repo=dynamo_repo,
    )
    assert revoke_resp["statusCode"] == 200
    assert json.loads(revoke_resp["body"])["contact"]["invitation_status"] == "revoked"

    blocked_req = support_circle_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-circle/requests",
            user_id="user-a",
            body={"trigger_summary": "Work stress"},
        ),
        None,
        repo=dynamo_repo,
        notifier=notifier,
    )
    assert blocked_req["statusCode"] == 409
    assert json.loads(blocked_req["body"])["blocked_reason"] == "no_accepted_contacts"


def test_support_request_idempotency_duplicate_prevention_concurrency_and_cancellation(
    dynamo_repo: DynamoDBRepository,
) -> None:
    notifier = CaptureNotifier()
    _invite_and_accept(
        dynamo_repo, notifier, name="Riya", email="riya@example.com", role="primary"
    )
    notifier.sent.clear()

    # Create explicit user-authorized request (trigger hidden by default consent)
    req_resp = support_circle_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-circle/requests",
            body={
                "idempotency_key": "req-idem-1",
                "trigger_summary": "Private trigger",
                "user_note": "Could we talk for 5 minutes?",
                "share_contact_phone": True,
            },
        ),
        None,
        repo=dynamo_repo,
        notifier=notifier,
    )
    assert req_resp["statusCode"] == 201
    req_body = json.loads(req_resp["body"])
    request_id = req_body["request"]["request_id"]
    assert req_body["request"]["status"] == "sent"
    assert len(notifier.sent) == 1
    assert "Private trigger" not in notifier.sent[0]["body_text"]

    # Replay with same idempotency_key -> zero duplicate emails
    replay = support_circle_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-circle/requests",
            body={"idempotency_key": "req-idem-1"},
        ),
        None,
        repo=dynamo_repo,
        notifier=notifier,
    )
    assert replay["statusCode"] == 200
    assert json.loads(replay["body"])["idempotent_replay"] is True
    assert len(notifier.sent) == 1

    # Different idempotency key while active request exists -> duplicate prevented
    dup = support_circle_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-circle/requests",
            body={"idempotency_key": "req-idem-2"},
        ),
        None,
        repo=dynamo_repo,
        notifier=notifier,
    )
    assert dup["statusCode"] == 200
    assert json.loads(dup["body"])["duplicate_prevented"] is True
    assert len(notifier.sent) == 1

    # Unauthorized partner token rejected
    bad_partner = support_partner_handler(
        _jwt_event(
            "GET",
            "/api/v1/support-partner/request",
            query_params={"token": "invalid-token-123456"},
        ),
        None,
        repo=dynamo_repo,
    )
    assert bad_partner["statusCode"] == 404

    # Partner acknowledges using active token; second concurrent attempt gets 409 conflict
    partner_token = _extract_query_param(notifier.sent[0]["action_url"], "token")
    ack_resp = support_partner_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-partner/respond",
            body={"token": partner_token, "action": "acknowledge_available"},
        ),
        None,
        repo=dynamo_repo,
        notifier=notifier,
    )
    assert ack_resp["statusCode"] == 200
    completion_token = json.loads(ack_resp["body"])["completion_token"]

    # Reusing the consumed response token fails
    second_ack = support_partner_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-partner/respond",
            body={"token": partner_token, "action": "acknowledge_available"},
        ),
        None,
        repo=dynamo_repo,
    )
    assert second_ack["statusCode"] == 404

    # Conditional write catches optimistic concurrency conflicts directly
    raw_doc = dynamo_repo.get_support_request("user-a", request_id)
    assert raw_doc is not None
    with pytest.raises(ConcurrentStateConflictError):
        dynamo_repo.transition_support_request(
            {**raw_doc, "version": 99},
            expected_status="acknowledged",
            expected_version=raw_doc["version"] - 1,
        )

    # Partner completes conversation, or user cancels before completion
    complete_resp = support_partner_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-partner/respond",
            body={"token": completion_token, "action": "complete"},
        ),
        None,
        repo=dynamo_repo,
    )
    assert complete_resp["statusCode"] == 200
    assert json.loads(complete_resp["body"])["status"] == "resolved"


def test_backup_escalation_and_cancellation_flow(
    dynamo_repo: DynamoDBRepository,
) -> None:
    notifier = CaptureNotifier()
    _invite_and_accept(
        dynamo_repo, notifier, name="Riya", email="riya@example.com", role="primary"
    )
    _invite_and_accept(
        dynamo_repo, notifier, name="Kabir", email="kabir@example.com", role="backup"
    )
    notifier.sent.clear()

    create_resp = support_circle_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-circle/requests",
            body={"idempotency_key": "esc-1"},
        ),
        None,
        repo=dynamo_repo,
        notifier=notifier,
    )
    assert create_resp["statusCode"] == 201
    request_id = json.loads(create_resp["body"])["request"]["request_id"]
    primary_token = _extract_query_param(notifier.sent[0]["action_url"], "token")

    # Primary marks unavailable -> escalates immediately to backup contact
    unavail_resp = support_partner_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-partner/respond",
            body={"token": primary_token, "action": "unavailable"},
        ),
        None,
        repo=dynamo_repo,
        notifier=notifier,
    )
    assert unavail_resp["statusCode"] == 200
    assert json.loads(unavail_resp["body"])["escalated_to_backup"] is True
    assert notifier.sent[-1]["recipient_email"] == "kabir@example.com"

    # User cancels request -> invalidates backup token and sends polite cancellation notice
    cancel_resp = support_circle_handler(
        _jwt_event(
            "POST",
            f"/api/v1/support-circle/requests/{request_id}/cancel",
        ),
        None,
        repo=dynamo_repo,
        notifier=notifier,
    )
    assert cancel_resp["statusCode"] == 200
    assert json.loads(cancel_resp["body"])["request"]["status"] == "cancelled"
    assert notifier.sent[-1]["category"] == "support_cancellation"


def test_timeout_escalation_and_provider_failure_handling(
    dynamo_repo: DynamoDBRepository,
) -> None:
    ok_notifier = CaptureNotifier()
    _invite_and_accept(
        dynamo_repo, ok_notifier, name="Riya", email="riya@example.com", role="primary"
    )
    _invite_and_accept(
        dynamo_repo, ok_notifier, name="Kabir", email="kabir@example.com", role="backup"
    )

    # 1. Ambiguous SES failure blocks blind retry
    ambiguous_notifier = CaptureNotifier(fail_mode="ambiguous")
    fail_resp = support_circle_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-circle/requests",
            body={"idempotency_key": "fail-ambig"},
        ),
        None,
        repo=dynamo_repo,
        notifier=ambiguous_notifier,
    )
    assert fail_resp["statusCode"] == 201
    fail_body = json.loads(fail_resp["body"])
    assert fail_body["request"]["status"] == "failed"
    assert fail_body["request"]["last_delivery"]["ambiguous_failure"] is True

    retry_blocked = support_circle_handler(
        _jwt_event(
            "POST",
            f"/api/v1/support-circle/requests/{fail_body['request']['request_id']}/retry",
        ),
        None,
        repo=dynamo_repo,
        notifier=ok_notifier,
    )
    assert retry_blocked["statusCode"] == 409

    # 2. Timeout triggers automatic backup escalation
    ok_notifier.sent.clear()
    sent_resp = support_circle_handler(
        _jwt_event(
            "POST",
            "/api/v1/support-circle/requests",
            body={"idempotency_key": "timeout-esc"},
        ),
        None,
        repo=dynamo_repo,
        notifier=ok_notifier,
    )
    req_id = json.loads(sent_resp["body"])["request"]["request_id"]
    escalated = evaluate_request_timeouts_and_escalation(
        repo=dynamo_repo,
        settings=Settings.from_env(),
        user_id="user-a",
        request_id=req_id,
        notifier=ok_notifier,
        now=datetime.now(UTC) + timedelta(minutes=15),
    )
    assert escalated is not None
    assert escalated["escalated_to_backup"] is True
    assert escalated["active_contact_name"] == "Kabir"


def test_craving_rescue_support_integration_and_ses_provider(
    dynamo_repo: DynamoDBRepository,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("USE_LOCAL_JSON_STORE", "false")
    _invite_and_accept(
        dynamo_repo,
        CaptureNotifier(),
        name="Riya",
        email="riya@example.com",
        role="primary",
    )

    # Start craving session + attempt -> submit feedback requesting support
    sess_resp = craving_sessions_handler(
        _jwt_event(
            "POST",
            "/api/v1/craving-sessions",
            body={"intensity": 8, "trigger": "Work stress", "mood": "stressed"},
        ),
        None,
        repo=dynamo_repo,
    )
    session_id = json.loads(sess_resp["body"])["session"]["session_id"]

    att_resp = intervention_attempts_handler(
        _jwt_event(
            "POST",
            "/api/v1/interventions/attempts",
            body={
                "session_id": session_id,
                "intervention_id": "paced_breathing",
                "status": "started",
            },
        ),
        None,
        repo=dynamo_repo,
    )
    attempt_id = json.loads(att_resp["body"])["attempt"]["attempt_id"]

    fb_resp = craving_sessions_handler(
        _jwt_event(
            "POST",
            f"/api/v1/craving-sessions/{session_id}/feedback",
            body={
                "attempt_id": attempt_id,
                "idempotency_key": "craving-fb-1",
                "post_intensity": 6,
                "helped": "somewhat",
                "smoked": False,
                "would_use_again": True,
                "needs_additional_support": True,
            },
        ),
        None,
        repo=dynamo_repo,
    )
    assert fb_resp["statusCode"] == 200
    fb_body = json.loads(fb_resp["body"])
    assert fb_body["support_handoff"]["request_id"] is not None
    assert fb_body["support_handoff"]["is_simulated"] is True
    assert fb_body["support_handoff"]["delivered"] is True

    # Verify AwsSesNotificationProvider fails honestly when unverified/rejected or unconfigured

    # Verify AwsSesNotificationProvider handles boto3 ClientError cleanly
    class FakeSesClient:
        def send_email(self, **kwargs: Any) -> dict[str, Any]:
            raise ClientError(
                {"Error": {"Code": "MessageRejected", "Message": "Email not verified"}},
                "SendEmail",
            )

    ses_provider = AwsSesNotificationProvider(
        sender_email="noreply@example.com",
        aws_region="ap-south-1",
        ses_client=FakeSesClient(),
    )
    res = ses_provider.send_email(
        user_id="user-a",
        recipient_email="riya@example.com",
        recipient_name="Riya",
        subject="Test",
        body_text="Test",
        category="support_request",
    )
    assert res.delivery_status == "failed"
    assert res.ambiguous_failure is False

    # Verify Settings privacy update and scoped deletion
    priv_resp = settings_handler(
        _jwt_event(
            "PUT",
            "/api/v1/settings/privacy",
            body={
                "wearable_sync_enabled": False,
                "support_circle_enabled": True,
                "allow_backup_escalation": True,
                "share_trigger_context_default": False,
                "share_user_phone_default": False,
                "support_cooldown_minutes": 45,
                "request_expiry_minutes": 60,
                "escalation_timeout_minutes": 10,
            },
        ),
        None,
        repo=dynamo_repo,
    )
    assert priv_resp["statusCode"] == 200

    del_resp = settings_handler(
        _jwt_event(
            "DELETE",
            "/api/v1/settings/recovery-history",
            query_params={"scope": "craving_sessions"},
        ),
        None,
        repo=dynamo_repo,
    )
    assert del_resp["statusCode"] == 200
    assert json.loads(del_resp["body"])["deleted_counts"]["craving_sessions"] == 1
