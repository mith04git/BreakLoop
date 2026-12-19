"""Persistence repositories for DynamoDB (AWS) and local JSON store (dev only)."""

import json
import os
import threading
from decimal import Decimal
from pathlib import Path
from typing import Any, Protocol

import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from breakloop.config import Settings


class ConcurrentStateConflictError(Exception):
    """Raised when a conditional write fails due to concurrent state mutation."""


def _to_dynamodb(value: Any) -> Any:
    """Recursively convert floats to Decimal for DynamoDB serialization."""
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {k: _to_dynamodb(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_to_dynamodb(v) for v in value]
    return value


def _from_dynamodb(value: Any) -> Any:
    """Recursively convert Decimal back to int/float for JSON responses."""
    if isinstance(value, Decimal):
        return int(value) if value % 1 == 0 else float(value)
    if isinstance(value, dict):
        return {k: _from_dynamodb(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_from_dynamodb(v) for v in value]
    return value


class BreakLoopRepository(Protocol):
    """Repository interface shared by DynamoDB and local dev persistence."""

    def get_user_profile(self, user_id: str) -> dict[str, Any] | None: ...
    def put_user_profile(self, profile: dict[str, Any]) -> dict[str, Any]: ...
    def get_quit_plan(self, user_id: str) -> dict[str, Any] | None: ...
    def put_quit_plan(self, plan: dict[str, Any]) -> dict[str, Any]: ...
    def list_checkins(self, user_id: str, limit: int = 100) -> list[dict[str, Any]]: ...
    def put_checkin(self, checkin: dict[str, Any]) -> dict[str, Any]: ...
    def delete_checkin(self, user_id: str, checkin_id: str) -> bool: ...
    def list_craving_sessions(self, user_id: str, limit: int = 100) -> list[dict[str, Any]]: ...
    def get_craving_session(self, user_id: str, session_id: str) -> dict[str, Any] | None: ...
    def put_craving_session(self, session: dict[str, Any]) -> dict[str, Any]: ...
    def delete_craving_session(self, user_id: str, session_id: str) -> bool: ...
    def list_intervention_attempts(
        self, user_id: str, session_id: str | None = None, limit: int = 200
    ) -> list[dict[str, Any]]: ...
    def get_intervention_attempt(self, user_id: str, attempt_id: str) -> dict[str, Any] | None: ...
    def put_intervention_attempt(self, attempt: dict[str, Any]) -> dict[str, Any]: ...
    def list_sensor_records(
        self, user_id: str, provenance: str | None = None, limit: int = 500
    ) -> list[dict[str, Any]]: ...
    def put_sensor_record(self, record: dict[str, Any]) -> dict[str, Any]: ...
    def delete_sensor_record(self, user_id: str, record_id: str) -> bool: ...
    def delete_sensor_records_by_provenance(
        self, user_id: str, provenance: str | None = None
    ) -> int: ...
    def get_wearable_preferences(self, user_id: str) -> dict[str, Any] | None: ...
    def put_wearable_preferences(self, prefs: dict[str, Any]) -> dict[str, Any]: ...
    def list_vulnerability_history(
        self, user_id: str, limit: int = 100
    ) -> list[dict[str, Any]]: ...
    def get_vulnerability_assessment(
        self, user_id: str, assessment_id: str
    ) -> dict[str, Any] | None: ...
    def put_vulnerability_assessment(
        self, assessment: dict[str, Any]
    ) -> dict[str, Any]: ...
    def list_trusted_contacts(self, user_id: str) -> list[dict[str, Any]]: ...
    def get_trusted_contact(
        self, user_id: str, contact_id: str
    ) -> dict[str, Any] | None: ...
    def get_trusted_contact_by_invite_token_hash(
        self, token_hash: str
    ) -> dict[str, Any] | None: ...
    def put_trusted_contact(self, contact: dict[str, Any]) -> dict[str, Any]: ...
    def delete_trusted_contact(self, user_id: str, contact_id: str) -> bool: ...
    def list_support_requests(
        self, user_id: str, limit: int = 100
    ) -> list[dict[str, Any]]: ...
    def get_support_request(
        self, user_id: str, request_id: str
    ) -> dict[str, Any] | None: ...
    def get_support_request_by_token_hash(
        self, token_hash: str
    ) -> dict[str, Any] | None: ...
    def put_support_request(self, req: dict[str, Any]) -> dict[str, Any]: ...
    def transition_support_request(
        self,
        req: dict[str, Any],
        *,
        expected_status: str,
        expected_version: int,
    ) -> dict[str, Any]: ...
    def append_support_event(self, event: dict[str, Any]) -> dict[str, Any]: ...
    def list_support_events(
        self, user_id: str, request_id: str | None = None, limit: int = 200
    ) -> list[dict[str, Any]]: ...
    def get_privacy_settings(self, user_id: str) -> dict[str, Any] | None: ...
    def put_privacy_settings(self, settings_doc: dict[str, Any]) -> dict[str, Any]: ...
    def append_outbox_email(self, email_doc: dict[str, Any]) -> dict[str, Any]: ...
    def list_outbox_emails(
        self, user_id: str | None = None, limit: int = 50
    ) -> list[dict[str, Any]]: ...
    def list_festive_events(
        self, user_id: str, limit: int = 100
    ) -> list[dict[str, Any]]: ...
    def get_festive_event(
        self, user_id: str, event_id: str
    ) -> dict[str, Any] | None: ...
    def put_festive_event(self, event_doc: dict[str, Any]) -> dict[str, Any]: ...
    def delete_festive_event(self, user_id: str, event_id: str) -> bool: ...
    def list_all_active_festive_events(self, limit: int = 200) -> list[dict[str, Any]]: ...
    def list_all_active_support_requests(self, limit: int = 200) -> list[dict[str, Any]]: ...
    def delete_recovery_scope(self, user_id: str, scope: str) -> dict[str, int]: ...


class DynamoDBRepository:
    """Production/staging persistence backed by Amazon DynamoDB."""

    def __init__(self, settings: Settings) -> None:
        kwargs: dict[str, Any] = {"region_name": settings.aws_region}
        if settings.dynamodb_endpoint_url:
            kwargs["endpoint_url"] = settings.dynamodb_endpoint_url
        dynamodb = boto3.resource("dynamodb", **kwargs)
        self._users = dynamodb.Table(settings.users_table)
        self._quit_plans = dynamodb.Table(settings.quit_plans_table)
        self._checkins = dynamodb.Table(settings.checkins_table)
        self._craving_sessions = dynamodb.Table(settings.craving_sessions_table)
        self._intervention_history = dynamodb.Table(settings.intervention_history_table)
        self._wearable_signals = dynamodb.Table(settings.wearable_signals_table)
        self._vulnerability_history = dynamodb.Table(settings.vulnerability_history_table)
        self._wearable_preferences = dynamodb.Table(settings.wearable_preferences_table)
        self._trusted_contacts = dynamodb.Table(settings.trusted_contacts_table)
        self._support_requests = dynamodb.Table(settings.support_requests_table)
        self._support_events = dynamodb.Table(settings.support_events_table)
        self._festive_events = dynamodb.Table(settings.festive_events_table)

    def get_user_profile(self, user_id: str) -> dict[str, Any] | None:
        resp = self._users.get_item(Key={"user_id": user_id})
        item = resp.get("Item")
        return _from_dynamodb(item) if item else None

    def put_user_profile(self, profile: dict[str, Any]) -> dict[str, Any]:
        self._users.put_item(Item=_to_dynamodb(profile))
        return profile

    def get_quit_plan(self, user_id: str) -> dict[str, Any] | None:
        resp = self._quit_plans.get_item(Key={"user_id": user_id})
        item = resp.get("Item")
        return _from_dynamodb(item) if item else None

    def put_quit_plan(self, plan: dict[str, Any]) -> dict[str, Any]:
        self._quit_plans.put_item(Item=_to_dynamodb(plan))
        return plan

    def list_checkins(self, user_id: str, limit: int = 100) -> list[dict[str, Any]]:
        resp = self._checkins.query(
            KeyConditionExpression=Key("user_id").eq(user_id),
            ScanIndexForward=False,
            Limit=limit,
        )
        items = resp.get("Items", [])
        return [_from_dynamodb(item) for item in items]

    def put_checkin(self, checkin: dict[str, Any]) -> dict[str, Any]:
        self._checkins.put_item(Item=_to_dynamodb(checkin))
        return checkin

    def delete_checkin(self, user_id: str, checkin_id: str) -> bool:
        items = self.list_checkins(user_id, limit=500)
        target = next((item for item in items if item.get("checkin_id") == checkin_id), None)
        if not target:
            return False
        self._checkins.delete_item(
            Key={"user_id": user_id, "checkin_key": target["checkin_key"]}
        )
        return True

    def list_craving_sessions(self, user_id: str, limit: int = 100) -> list[dict[str, Any]]:
        resp = self._craving_sessions.query(
            KeyConditionExpression=Key("user_id").eq(user_id),
            ScanIndexForward=False,
            Limit=limit,
        )
        return [_from_dynamodb(item) for item in resp.get("Items", [])]

    def get_craving_session(self, user_id: str, session_id: str) -> dict[str, Any] | None:
        items = self.list_craving_sessions(user_id, limit=500)
        return next((item for item in items if item.get("session_id") == session_id), None)

    def put_craving_session(self, session: dict[str, Any]) -> dict[str, Any]:
        self._craving_sessions.put_item(Item=_to_dynamodb(session))
        return session

    def delete_craving_session(self, user_id: str, session_id: str) -> bool:
        target = self.get_craving_session(user_id, session_id)
        if not target:
            return False
        self._craving_sessions.delete_item(
            Key={"user_id": user_id, "session_key": target["session_key"]}
        )
        return True

    def list_intervention_attempts(
        self, user_id: str, session_id: str | None = None, limit: int = 200
    ) -> list[dict[str, Any]]:
        resp = self._intervention_history.query(
            KeyConditionExpression=Key("user_id").eq(user_id),
            ScanIndexForward=False,
            Limit=limit,
        )
        items = [_from_dynamodb(item) for item in resp.get("Items", [])]
        if session_id:
            return [item for item in items if item.get("session_id") == session_id]
        return items

    def get_intervention_attempt(self, user_id: str, attempt_id: str) -> dict[str, Any] | None:
        items = self.list_intervention_attempts(user_id, limit=500)
        return next((item for item in items if item.get("attempt_id") == attempt_id), None)

    def put_intervention_attempt(self, attempt: dict[str, Any]) -> dict[str, Any]:
        self._intervention_history.put_item(Item=_to_dynamodb(attempt))
        return attempt

    def list_sensor_records(
        self, user_id: str, provenance: str | None = None, limit: int = 500
    ) -> list[dict[str, Any]]:
        resp = self._wearable_signals.query(
            KeyConditionExpression=Key("user_id").eq(user_id),
            ScanIndexForward=False,
            Limit=limit,
        )
        items = [_from_dynamodb(item) for item in resp.get("Items", [])]
        if provenance:
            items = [item for item in items if item.get("provenance") == provenance]
        items.sort(key=lambda r: str(r.get("recorded_at", "")), reverse=True)
        return items

    def put_sensor_record(self, record: dict[str, Any]) -> dict[str, Any]:
        self._wearable_signals.put_item(Item=_to_dynamodb(record))
        return record

    def delete_sensor_record(self, user_id: str, record_id: str) -> bool:
        items = self.list_sensor_records(user_id, limit=1000)
        target = next((item for item in items if item.get("record_id") == record_id), None)
        if not target:
            return False
        self._wearable_signals.delete_item(
            Key={"user_id": user_id, "signal_key": target["signal_key"]}
        )
        return True

    def delete_sensor_records_by_provenance(
        self, user_id: str, provenance: str | None = None
    ) -> int:
        items = self.list_sensor_records(user_id, provenance=provenance, limit=1000)
        for item in items:
            self._wearable_signals.delete_item(
                Key={"user_id": user_id, "signal_key": item["signal_key"]}
            )
        return len(items)

    def get_wearable_preferences(self, user_id: str) -> dict[str, Any] | None:
        resp = self._wearable_preferences.get_item(Key={"user_id": user_id})
        item = resp.get("Item")
        return _from_dynamodb(item) if item else None

    def put_wearable_preferences(self, prefs: dict[str, Any]) -> dict[str, Any]:
        self._wearable_preferences.put_item(Item=_to_dynamodb(prefs))
        return prefs

    def list_vulnerability_history(
        self, user_id: str, limit: int = 100
    ) -> list[dict[str, Any]]:
        resp = self._vulnerability_history.query(
            KeyConditionExpression=Key("user_id").eq(user_id),
            ScanIndexForward=False,
            Limit=limit,
        )
        return [_from_dynamodb(item) for item in resp.get("Items", [])]

    def get_vulnerability_assessment(
        self, user_id: str, assessment_id: str
    ) -> dict[str, Any] | None:
        items = self.list_vulnerability_history(user_id, limit=500)
        return next(
            (item for item in items if item.get("assessment_id") == assessment_id), None
        )

    def put_vulnerability_assessment(
        self, assessment: dict[str, Any]
    ) -> dict[str, Any]:
        self._vulnerability_history.put_item(Item=_to_dynamodb(assessment))
        return assessment

    def list_trusted_contacts(self, user_id: str) -> list[dict[str, Any]]:
        resp = self._trusted_contacts.query(
            KeyConditionExpression=Key("user_id").eq(user_id)
        )
        items = [_from_dynamodb(item) for item in resp.get("Items", [])]
        items.sort(key=lambda c: str(c.get("created_at", "")))
        return items

    def get_trusted_contact(
        self, user_id: str, contact_id: str
    ) -> dict[str, Any] | None:
        resp = self._trusted_contacts.get_item(
            Key={"user_id": user_id, "contact_id": contact_id}
        )
        item = resp.get("Item")
        return _from_dynamodb(item) if item else None

    def get_trusted_contact_by_invite_token_hash(
        self, token_hash: str
    ) -> dict[str, Any] | None:
        resp = self._trusted_contacts.query(
            IndexName="invite_token_hash-index",
            KeyConditionExpression=Key("invite_token_hash").eq(token_hash),
            Limit=1,
        )
        items = resp.get("Items", [])
        return _from_dynamodb(items[0]) if items else None

    def put_trusted_contact(self, contact: dict[str, Any]) -> dict[str, Any]:
        self._trusted_contacts.put_item(Item=_to_dynamodb(contact))
        return contact

    def delete_trusted_contact(self, user_id: str, contact_id: str) -> bool:
        existing = self.get_trusted_contact(user_id, contact_id)
        if not existing:
            return False
        self._trusted_contacts.delete_item(
            Key={"user_id": user_id, "contact_id": contact_id}
        )
        return True

    def list_support_requests(
        self, user_id: str, limit: int = 100
    ) -> list[dict[str, Any]]:
        resp = self._support_requests.query(
            KeyConditionExpression=Key("user_id").eq(user_id)
        )
        items = [_from_dynamodb(item) for item in resp.get("Items", [])]
        items.sort(key=lambda r: str(r.get("created_at", "")), reverse=True)
        return items[:limit]

    def get_support_request(
        self, user_id: str, request_id: str
    ) -> dict[str, Any] | None:
        resp = self._support_requests.get_item(
            Key={"user_id": user_id, "request_id": request_id}
        )
        item = resp.get("Item")
        return _from_dynamodb(item) if item else None

    def get_support_request_by_token_hash(
        self, token_hash: str
    ) -> dict[str, Any] | None:
        resp = self._support_requests.query(
            IndexName="active_token_hash-index",
            KeyConditionExpression=Key("active_token_hash").eq(token_hash),
            Limit=1,
        )
        items = resp.get("Items", [])
        return _from_dynamodb(items[0]) if items else None

    def put_support_request(self, req: dict[str, Any]) -> dict[str, Any]:
        self._support_requests.put_item(Item=_to_dynamodb(req))
        return req

    def transition_support_request(
        self,
        req: dict[str, Any],
        *,
        expected_status: str,
        expected_version: int,
    ) -> dict[str, Any]:
        try:
            self._support_requests.put_item(
                Item=_to_dynamodb(req),
                ConditionExpression="attribute_exists(request_id) AND #st = :expected_status AND #ver = :expected_version",
                ExpressionAttributeNames={"#st": "status", "#ver": "version"},
                ExpressionAttributeValues={
                    ":expected_status": expected_status,
                    ":expected_version": expected_version,
                },
            )
        except ClientError as exc:
            if exc.response.get("Error", {}).get("Code") == "ConditionalCheckFailedException":
                raise ConcurrentStateConflictError(
                    "Support request state was modified concurrently."
                ) from exc
            raise
        return req

    def append_support_event(self, event: dict[str, Any]) -> dict[str, Any]:
        self._support_events.put_item(Item=_to_dynamodb(event))
        return event

    def list_support_events(
        self, user_id: str, request_id: str | None = None, limit: int = 200
    ) -> list[dict[str, Any]]:
        resp = self._support_events.query(
            KeyConditionExpression=Key("user_id").eq(user_id),
            ScanIndexForward=False,
            Limit=limit,
        )
        items = [_from_dynamodb(item) for item in resp.get("Items", [])]
        if request_id:
            items = [item for item in items if item.get("request_id") == request_id]
        return items

    def get_privacy_settings(self, user_id: str) -> dict[str, Any] | None:
        resp = self._wearable_preferences.get_item(
            Key={"user_id": f"{user_id}#privacy"}
        )
        item = resp.get("Item")
        return _from_dynamodb(item) if item else None

    def put_privacy_settings(self, settings_doc: dict[str, Any]) -> dict[str, Any]:
        doc = dict(settings_doc)
        doc["user_id"] = f"{settings_doc['owner_user_id']}#privacy"
        self._wearable_preferences.put_item(Item=_to_dynamodb(doc))
        return settings_doc

    def append_outbox_email(self, email_doc: dict[str, Any]) -> dict[str, Any]:
        # Production uses AWS SES rather than local outbox storage.
        return email_doc

    def list_outbox_emails(
        self, user_id: str | None = None, limit: int = 50
    ) -> list[dict[str, Any]]:
        return []

    def list_festive_events(
        self, user_id: str, limit: int = 100
    ) -> list[dict[str, Any]]:
        try:
            resp = self._festive_events.query(
                KeyConditionExpression=Key("user_id").eq(user_id)
            )
        except ClientError as exc:
            if exc.response.get("Error", {}).get("Code") == "ResourceNotFoundException":
                return []
            raise
        items = [_from_dynamodb(item) for item in resp.get("Items", [])]
        items.sort(key=lambda e: str(e.get("starts_at", "")), reverse=True)
        return items[:limit]

    def get_festive_event(
        self, user_id: str, event_id: str
    ) -> dict[str, Any] | None:
        resp = self._festive_events.get_item(
            Key={"user_id": user_id, "event_id": event_id}
        )
        item = resp.get("Item")
        return _from_dynamodb(item) if item else None

    def put_festive_event(self, event_doc: dict[str, Any]) -> dict[str, Any]:
        self._festive_events.put_item(Item=_to_dynamodb(event_doc))
        return event_doc

    def delete_festive_event(self, user_id: str, event_id: str) -> bool:
        existing = self.get_festive_event(user_id, event_id)
        if not existing:
            return False
        self._festive_events.delete_item(
            Key={"user_id": user_id, "event_id": event_id}
        )
        return True

    def list_all_active_festive_events(self, limit: int = 200) -> list[dict[str, Any]]:
        resp = self._festive_events.scan(Limit=limit)
        items = [_from_dynamodb(item) for item in resp.get("Items", [])]
        return [
            item
            for item in items
            if item.get("status") in ("scheduled", "active")
        ]

    def list_all_active_support_requests(self, limit: int = 200) -> list[dict[str, Any]]:
        resp = self._support_requests.scan(Limit=limit)
        items = [_from_dynamodb(item) for item in resp.get("Items", [])]
        return [
            item
            for item in items
            if item.get("status") in ("queued", "sent", "requested")
        ]

    def delete_recovery_scope(self, user_id: str, scope: str) -> dict[str, int]:
        counts = {
            "sensor_records": 0,
            "craving_sessions": 0,
            "intervention_attempts": 0,
            "vulnerability_history": 0,
            "checkins": 0,
            "support_requests": 0,
            "support_events": 0,
            "festive_events": 0,
        }
        if scope in ("sensor_records", "all_recovery_data"):
            counts["sensor_records"] = self.delete_sensor_records_by_provenance(user_id)
        if scope in ("craving_sessions", "all_recovery_data"):
            for sess in self.list_craving_sessions(user_id, limit=500):
                if self.delete_craving_session(user_id, str(sess["session_id"])):
                    counts["craving_sessions"] += 1
            for att in self.list_intervention_attempts(user_id, limit=500):
                self._intervention_history.delete_item(
                    Key={"user_id": user_id, "attempt_key": att["attempt_key"]}
                )
                counts["intervention_attempts"] += 1
        if scope in ("vulnerability_history", "all_recovery_data"):
            for item in self.list_vulnerability_history(user_id, limit=500):
                self._vulnerability_history.delete_item(
                    Key={"user_id": user_id, "assessment_key": item["assessment_key"]}
                )
                counts["vulnerability_history"] += 1
        if scope in ("support_history", "all_recovery_data"):
            for req in self.list_support_requests(user_id, limit=500):
                self._support_requests.delete_item(
                    Key={"user_id": user_id, "request_id": req["request_id"]}
                )
                counts["support_requests"] += 1
            for ev in self.list_support_events(user_id, limit=500):
                self._support_events.delete_item(
                    Key={"user_id": user_id, "event_key": ev["event_key"]}
                )
                counts["support_events"] += 1
        if scope in ("festive_events", "all_recovery_data"):
            for ev in self.list_festive_events(user_id, limit=500):
                if self.delete_festive_event(user_id, str(ev["event_id"])):
                    counts["festive_events"] += 1
        if scope == "all_recovery_data":
            for ci in self.list_checkins(user_id, limit=500):
                if self.delete_checkin(user_id, str(ci["checkin_id"])):
                    counts["checkins"] += 1
        return counts


class LocalJsonRepository:
    """Thread-safe local JSON repository used strictly by the local dev server."""

    _lock = threading.Lock()

    def __init__(self, store_path: str) -> None:
        self._path = Path(store_path)
        self._path.parent.mkdir(parents=True, exist_ok=True)

    def _read_store(self) -> dict[str, Any]:
        if not self._path.exists():
            return {
                "auth_accounts": {},
                "users": {},
                "quit_plans": {},
                "checkins": {},
                "craving_sessions": {},
                "intervention_history": {},
                "wearable_signals": {},
                "wearable_preferences": {},
                "vulnerability_history": {},
                "trusted_contacts": {},
                "support_requests": {},
                "support_events": {},
                "privacy_settings": {},
                "support_outbox": [],
                "festive_events": {},
            }
        with self._path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        data.setdefault("craving_sessions", {})
        data.setdefault("intervention_history", {})
        data.setdefault("wearable_signals", {})
        data.setdefault("wearable_preferences", {})
        data.setdefault("vulnerability_history", {})
        data.setdefault("trusted_contacts", {})
        data.setdefault("support_requests", {})
        data.setdefault("support_events", {})
        data.setdefault("privacy_settings", {})
        data.setdefault("support_outbox", [])
        data.setdefault("festive_events", {})
        return data

    def _write_store(self, data: dict[str, Any]) -> None:
        with self._path.open("w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=2, default=str)

    def get_auth_account_by_email(self, email: str) -> dict[str, Any] | None:
        with self._lock:
            store = self._read_store()
            return store.get("auth_accounts", {}).get(email.lower())

    def put_auth_account(self, account: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            store.setdefault("auth_accounts", {})[account["email"].lower()] = account
            self._write_store(store)
            return account

    def get_user_profile(self, user_id: str) -> dict[str, Any] | None:
        with self._lock:
            store = self._read_store()
            return store.get("users", {}).get(user_id)

    def put_user_profile(self, profile: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            store.setdefault("users", {})[profile["user_id"]] = profile
            self._write_store(store)
            return profile

    def get_quit_plan(self, user_id: str) -> dict[str, Any] | None:
        with self._lock:
            store = self._read_store()
            return store.get("quit_plans", {}).get(user_id)

    def put_quit_plan(self, plan: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            store.setdefault("quit_plans", {})[plan["user_id"]] = plan
            self._write_store(store)
            return plan

    def list_checkins(self, user_id: str, limit: int = 100) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_store()
            items = list(store.get("checkins", {}).get(user_id, []))
            items.sort(key=lambda c: c.get("checkin_key", ""), reverse=True)
            return items[:limit]

    def put_checkin(self, checkin: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            user_items = store.setdefault("checkins", {}).setdefault(checkin["user_id"], [])
            remaining = [
                item for item in user_items if item.get("checkin_id") != checkin.get("checkin_id")
            ]
            remaining.append(checkin)
            store["checkins"][checkin["user_id"]] = remaining
            self._write_store(store)
            return checkin

    def delete_checkin(self, user_id: str, checkin_id: str) -> bool:
        with self._lock:
            store = self._read_store()
            user_items = store.get("checkins", {}).get(user_id, [])
            remaining = [item for item in user_items if item.get("checkin_id") != checkin_id]
            if len(remaining) == len(user_items):
                return False
            store["checkins"][user_id] = remaining
            self._write_store(store)
            return True

    def list_craving_sessions(self, user_id: str, limit: int = 100) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_store()
            items = list(store.get("craving_sessions", {}).get(user_id, []))
            items.sort(key=lambda s: s.get("session_key", ""), reverse=True)
            return items[:limit]

    def get_craving_session(self, user_id: str, session_id: str) -> dict[str, Any] | None:
        items = self.list_craving_sessions(user_id, limit=500)
        return next((item for item in items if item.get("session_id") == session_id), None)

    def put_craving_session(self, session: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            user_items = store.setdefault("craving_sessions", {}).setdefault(
                session["user_id"], []
            )
            remaining = [
                item for item in user_items if item.get("session_id") != session.get("session_id")
            ]
            remaining.append(session)
            store["craving_sessions"][session["user_id"]] = remaining
            self._write_store(store)
            return session

    def delete_craving_session(self, user_id: str, session_id: str) -> bool:
        with self._lock:
            store = self._read_store()
            user_items = store.get("craving_sessions", {}).get(user_id, [])
            remaining = [item for item in user_items if item.get("session_id") != session_id]
            if len(remaining) == len(user_items):
                return False
            store["craving_sessions"][user_id] = remaining
            self._write_store(store)
            return True

    def list_intervention_attempts(
        self, user_id: str, session_id: str | None = None, limit: int = 200
    ) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_store()
            items = list(store.get("intervention_history", {}).get(user_id, []))
            items.sort(key=lambda a: a.get("attempt_key", ""), reverse=True)
            if session_id:
                items = [item for item in items if item.get("session_id") == session_id]
            return items[:limit]

    def get_intervention_attempt(self, user_id: str, attempt_id: str) -> dict[str, Any] | None:
        items = self.list_intervention_attempts(user_id, limit=500)
        return next((item for item in items if item.get("attempt_id") == attempt_id), None)

    def put_intervention_attempt(self, attempt: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            user_items = store.setdefault("intervention_history", {}).setdefault(
                attempt["user_id"], []
            )
            remaining = [
                item for item in user_items if item.get("attempt_id") != attempt.get("attempt_id")
            ]
            remaining.append(attempt)
            store["intervention_history"][attempt["user_id"]] = remaining
            self._write_store(store)
            return attempt

    def list_sensor_records(
        self, user_id: str, provenance: str | None = None, limit: int = 500
    ) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_store()
            items = list(store.get("wearable_signals", {}).get(user_id, []))
            if provenance:
                items = [item for item in items if item.get("provenance") == provenance]
            items.sort(key=lambda r: str(r.get("recorded_at", "")), reverse=True)
            return items[:limit]

    def put_sensor_record(self, record: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            user_items = store.setdefault("wearable_signals", {}).setdefault(
                record["user_id"], []
            )
            remaining = [
                item
                for item in user_items
                if item.get("signal_key") != record.get("signal_key")
            ]
            remaining.append(record)
            store["wearable_signals"][record["user_id"]] = remaining
            self._write_store(store)
            return record

    def delete_sensor_record(self, user_id: str, record_id: str) -> bool:
        with self._lock:
            store = self._read_store()
            user_items = store.get("wearable_signals", {}).get(user_id, [])
            remaining = [item for item in user_items if item.get("record_id") != record_id]
            if len(remaining) == len(user_items):
                return False
            store["wearable_signals"][user_id] = remaining
            self._write_store(store)
            return True

    def delete_sensor_records_by_provenance(
        self, user_id: str, provenance: str | None = None
    ) -> int:
        with self._lock:
            store = self._read_store()
            user_items = store.get("wearable_signals", {}).get(user_id, [])
            if provenance is None:
                deleted_count = len(user_items)
                store.setdefault("wearable_signals", {})[user_id] = []
            else:
                remaining = [
                    item for item in user_items if item.get("provenance") != provenance
                ]
                deleted_count = len(user_items) - len(remaining)
                store.setdefault("wearable_signals", {})[user_id] = remaining
            self._write_store(store)
            return deleted_count

    def get_wearable_preferences(self, user_id: str) -> dict[str, Any] | None:
        with self._lock:
            store = self._read_store()
            return store.get("wearable_preferences", {}).get(user_id)

    def put_wearable_preferences(self, prefs: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            store.setdefault("wearable_preferences", {})[prefs["user_id"]] = prefs
            self._write_store(store)
            return prefs

    def list_vulnerability_history(
        self, user_id: str, limit: int = 100
    ) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_store()
            items = list(store.get("vulnerability_history", {}).get(user_id, []))
            items.sort(key=lambda a: str(a.get("assessment_key", "")), reverse=True)
            return items[:limit]

    def get_vulnerability_assessment(
        self, user_id: str, assessment_id: str
    ) -> dict[str, Any] | None:
        items = self.list_vulnerability_history(user_id, limit=500)
        return next(
            (item for item in items if item.get("assessment_id") == assessment_id), None
        )

    def put_vulnerability_assessment(
        self, assessment: dict[str, Any]
    ) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            user_items = store.setdefault("vulnerability_history", {}).setdefault(
                assessment["user_id"], []
            )
            remaining = [
                item
                for item in user_items
                if item.get("assessment_id") != assessment.get("assessment_id")
            ]
            remaining.append(assessment)
            store["vulnerability_history"][assessment["user_id"]] = remaining
            self._write_store(store)
            return assessment

    def list_trusted_contacts(self, user_id: str) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_store()
            items = list(store.get("trusted_contacts", {}).get(user_id, []))
            items.sort(key=lambda c: str(c.get("created_at", "")))
            return items

    def get_trusted_contact(
        self, user_id: str, contact_id: str
    ) -> dict[str, Any] | None:
        items = self.list_trusted_contacts(user_id)
        return next((item for item in items if item.get("contact_id") == contact_id), None)

    def get_trusted_contact_by_invite_token_hash(
        self, token_hash: str
    ) -> dict[str, Any] | None:
        with self._lock:
            store = self._read_store()
            for items in store.get("trusted_contacts", {}).values():
                for item in items:
                    if item.get("invite_token_hash") == token_hash:
                        return item
        return None

    def put_trusted_contact(self, contact: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            user_items = store.setdefault("trusted_contacts", {}).setdefault(
                contact["user_id"], []
            )
            remaining = [
                item for item in user_items if item.get("contact_id") != contact["contact_id"]
            ]
            remaining.append(contact)
            store["trusted_contacts"][contact["user_id"]] = remaining
            self._write_store(store)
            return contact

    def delete_trusted_contact(self, user_id: str, contact_id: str) -> bool:
        with self._lock:
            store = self._read_store()
            user_items = store.get("trusted_contacts", {}).get(user_id, [])
            remaining = [item for item in user_items if item.get("contact_id") != contact_id]
            if len(remaining) == len(user_items):
                return False
            store["trusted_contacts"][user_id] = remaining
            self._write_store(store)
            return True

    def list_support_requests(
        self, user_id: str, limit: int = 100
    ) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_store()
            items = list(store.get("support_requests", {}).get(user_id, []))
            items.sort(key=lambda r: str(r.get("created_at", "")), reverse=True)
            return items[:limit]

    def get_support_request(
        self, user_id: str, request_id: str
    ) -> dict[str, Any] | None:
        items = self.list_support_requests(user_id, limit=500)
        return next((item for item in items if item.get("request_id") == request_id), None)

    def get_support_request_by_token_hash(
        self, token_hash: str
    ) -> dict[str, Any] | None:
        with self._lock:
            store = self._read_store()
            for items in store.get("support_requests", {}).values():
                for item in items:
                    if item.get("active_token_hash") == token_hash:
                        return item
        return None

    def put_support_request(self, req: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            user_items = store.setdefault("support_requests", {}).setdefault(
                req["user_id"], []
            )
            remaining = [
                item for item in user_items if item.get("request_id") != req["request_id"]
            ]
            remaining.append(req)
            store["support_requests"][req["user_id"]] = remaining
            self._write_store(store)
            return req

    def transition_support_request(
        self,
        req: dict[str, Any],
        *,
        expected_status: str,
        expected_version: int,
    ) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            user_items = store.setdefault("support_requests", {}).setdefault(
                req["user_id"], []
            )
            current = next(
                (item for item in user_items if item.get("request_id") == req["request_id"]),
                None,
            )
            if (
                not current
                or current.get("status") != expected_status
                or int(current.get("version", 0)) != expected_version
            ):
                raise ConcurrentStateConflictError(
                    "Support request state was modified concurrently."
                )
            remaining = [
                item for item in user_items if item.get("request_id") != req["request_id"]
            ]
            remaining.append(req)
            store["support_requests"][req["user_id"]] = remaining
            self._write_store(store)
            return req

    def append_support_event(self, event: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            store.setdefault("support_events", {}).setdefault(
                event["user_id"], []
            ).append(event)
            self._write_store(store)
            return event

    def list_support_events(
        self, user_id: str, request_id: str | None = None, limit: int = 200
    ) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_store()
            items = list(store.get("support_events", {}).get(user_id, []))
            items.sort(key=lambda e: str(e.get("event_key", "")), reverse=True)
            if request_id:
                items = [item for item in items if item.get("request_id") == request_id]
            return items[:limit]

    def get_privacy_settings(self, user_id: str) -> dict[str, Any] | None:
        with self._lock:
            store = self._read_store()
            return store.get("privacy_settings", {}).get(user_id)

    def put_privacy_settings(self, settings_doc: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            store.setdefault("privacy_settings", {})[
                settings_doc["owner_user_id"]
            ] = settings_doc
            self._write_store(store)
            return settings_doc

    def append_outbox_email(self, email_doc: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            outbox = store.setdefault("support_outbox", [])
            outbox.insert(0, email_doc)
            store["support_outbox"] = outbox[:100]
            self._write_store(store)
            return email_doc

    def list_outbox_emails(
        self, user_id: str | None = None, limit: int = 50
    ) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_store()
            items = list(store.get("support_outbox", []))
            if user_id:
                items = [item for item in items if item.get("user_id") == user_id]
            return items[:limit]

    def list_festive_events(
        self, user_id: str, limit: int = 100
    ) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_store()
            items = list(store.get("festive_events", {}).get(user_id, []))
            items.sort(key=lambda e: str(e.get("starts_at", "")), reverse=True)
            return items[:limit]

    def get_festive_event(
        self, user_id: str, event_id: str
    ) -> dict[str, Any] | None:
        with self._lock:
            store = self._read_store()
            items = store.get("festive_events", {}).get(user_id, [])
            return next((item for item in items if item.get("event_id") == event_id), None)

    def put_festive_event(self, event_doc: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_store()
            user_items = store.setdefault("festive_events", {}).setdefault(
                event_doc["user_id"], []
            )
            remaining = [
                item for item in user_items if item.get("event_id") != event_doc["event_id"]
            ]
            remaining.append(event_doc)
            store["festive_events"][event_doc["user_id"]] = remaining
            self._write_store(store)
            return event_doc

    def delete_festive_event(self, user_id: str, event_id: str) -> bool:
        with self._lock:
            store = self._read_store()
            user_items = store.get("festive_events", {}).get(user_id, [])
            remaining = [
                item for item in user_items if item.get("event_id") != event_id
            ]
            if len(remaining) == len(user_items):
                return False
            store.setdefault("festive_events", {})[user_id] = remaining
            self._write_store(store)
            return True

    def list_all_active_festive_events(self, limit: int = 200) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_store()
            results: list[dict[str, Any]] = []
            for items in store.get("festive_events", {}).values():
                for item in items:
                    if item.get("status") in ("scheduled", "active"):
                        results.append(item)
            return results[:limit]

    def list_all_active_support_requests(self, limit: int = 200) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_store()
            results: list[dict[str, Any]] = []
            for items in store.get("support_requests", {}).values():
                for item in items:
                    if item.get("status") in ("queued", "sent", "requested"):
                        results.append(item)
            return results[:limit]

    def delete_recovery_scope(self, user_id: str, scope: str) -> dict[str, int]:
        with self._lock:
            store = self._read_store()
            counts = {
                "sensor_records": 0,
                "craving_sessions": 0,
                "intervention_attempts": 0,
                "vulnerability_history": 0,
                "checkins": 0,
                "support_requests": 0,
                "support_events": 0,
                "festive_events": 0,
            }
            if scope in ("sensor_records", "all_recovery_data"):
                counts["sensor_records"] = len(
                    store.get("wearable_signals", {}).get(user_id, [])
                )
                store.setdefault("wearable_signals", {})[user_id] = []
            if scope in ("craving_sessions", "all_recovery_data"):
                counts["craving_sessions"] = len(
                    store.get("craving_sessions", {}).get(user_id, [])
                )
                counts["intervention_attempts"] = len(
                    store.get("intervention_history", {}).get(user_id, [])
                )
                store.setdefault("craving_sessions", {})[user_id] = []
                store.setdefault("intervention_history", {})[user_id] = []
            if scope in ("vulnerability_history", "all_recovery_data"):
                counts["vulnerability_history"] = len(
                    store.get("vulnerability_history", {}).get(user_id, [])
                )
                store.setdefault("vulnerability_history", {})[user_id] = []
            if scope in ("support_history", "all_recovery_data"):
                counts["support_requests"] = len(
                    store.get("support_requests", {}).get(user_id, [])
                )
                counts["support_events"] = len(
                    store.get("support_events", {}).get(user_id, [])
                )
                store.setdefault("support_requests", {})[user_id] = []
                store.setdefault("support_events", {})[user_id] = []
            if scope in ("festive_events", "all_recovery_data"):
                counts["festive_events"] = len(
                    store.get("festive_events", {}).get(user_id, [])
                )
                store.setdefault("festive_events", {})[user_id] = []
            if scope == "all_recovery_data":
                counts["checkins"] = len(store.get("checkins", {}).get(user_id, []))
                store.setdefault("checkins", {})[user_id] = []
            self._write_store(store)
            return counts


def get_repository(settings: Settings) -> BreakLoopRepository:
    """Resolve DynamoDB repository by default or LocalJsonRepository in explicit local server mode."""
    if (
        settings.environment == "dev"
        and settings.local_dev_auth_enabled
        and os.getenv("USE_LOCAL_JSON_STORE", "false").lower() == "true"
    ):
        return LocalJsonRepository(settings.local_store_path)
    return DynamoDBRepository(settings)
