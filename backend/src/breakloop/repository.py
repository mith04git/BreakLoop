"""Persistence repositories for DynamoDB (AWS) and local JSON store (dev only)."""

import json
import os
import threading
from decimal import Decimal
from pathlib import Path
from typing import Any, Protocol

import boto3
from boto3.dynamodb.conditions import Key

from breakloop.config import Settings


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
            }
        with self._path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        data.setdefault("craving_sessions", {})
        data.setdefault("intervention_history", {})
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


def get_repository(settings: Settings) -> BreakLoopRepository:
    """Resolve DynamoDB repository by default or LocalJsonRepository in explicit local server mode."""
    if (
        settings.environment == "dev"
        and settings.local_dev_auth_enabled
        and os.getenv("USE_LOCAL_JSON_STORE", "false").lower() == "true"
    ):
        return LocalJsonRepository(settings.local_store_path)
    return DynamoDBRepository(settings)
