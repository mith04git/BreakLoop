"""Wearable sensor ingestion, baseline computation, preferences, and record deletion handler."""

import hashlib
import uuid
from datetime import UTC, datetime
from typing import Any

from breakloop.auth import authenticate_event
from breakloop.baseline import compute_physiological_baseline, parse_iso_utc
from breakloop.config import Settings
from breakloop.health_safety import WEARABLE_SIGNAL_LIMITATION
from breakloop.repository import BreakLoopRepository, get_repository
from breakloop.responses import (
    error_response,
    get_http_method,
    json_response,
    parse_json_body,
    validation_error_response,
)
from breakloop.schemas import (
    DataProvenance,
    SensorIngestBatchRequest,
    WearablePreferencesUpdateRequest,
)
from pydantic import ValidationError


def _extract_path(event: dict[str, Any]) -> str:
    return str(
        event.get("rawPath")
        or event.get("path")
        or (event.get("requestContext") or {}).get("http", {}).get("path", "")
    )


def _extract_record_id(event: dict[str, Any]) -> str | None:
    path_params = event.get("pathParameters") or {}
    if path_params.get("record_id"):
        return str(path_params["record_id"])
    parts = [p for p in _extract_path(event).split("/") if p]
    if "records" in parts:
        idx = parts.index("records")
        if idx + 1 < len(parts):
            return parts[idx + 1]
    return None


def _default_preferences(user_id: str) -> dict[str, Any]:
    return {
        "user_id": user_id,
        "preferred_source": DataProvenance.MANUAL_ENTRY.value,
        "auto_checkin_prompts_enabled": True,
        "cooldown_minutes": 90,
        "stale_threshold_minutes": 120,
        "device_label": "Android Health Connect (optional device)",
        "last_sync_at": None,
        "last_sync_source": None,
        "last_sync_status": "never_synced",
        "updated_at": None,
    }


def _dedup_signal_key(
    *,
    provenance: str,
    recorded_at_iso: str,
    source_record_id: str | None,
    heart_rate_bpm: int | None,
    steps: int | None,
    sleep_minutes: int | None,
) -> tuple[str, str]:
    fingerprint_raw = (
        f"{provenance}|{recorded_at_iso}|{source_record_id or ''}|"
        f"{heart_rate_bpm or ''}|{steps or ''}|{sleep_minutes or ''}"
    )
    digest = hashlib.sha256(fingerprint_raw.encode("utf-8")).hexdigest()[:16]
    return f"{provenance}#{recorded_at_iso}#{digest}", digest


def lambda_handler(
    event: dict[str, Any],
    context: Any,
    repo: BreakLoopRepository | None = None,
) -> dict[str, Any]:
    """Handle /api/v1/wearables/* endpoints."""
    settings = Settings.from_env()
    user, auth_err = authenticate_event(event, settings)
    if auth_err or not user:
        return auth_err  # type: ignore[return-value]

    store = repo or get_repository(settings)
    method = get_http_method(event)
    path = _extract_path(event)

    if path.endswith("/ingest"):
        if method != "POST":
            return error_response(405, "method_not_allowed", f"Method {method} not allowed.")
        return _handle_ingest(event, user.user_id, store)

    if path.endswith("/baseline"):
        if method != "GET":
            return error_response(405, "method_not_allowed", f"Method {method} not allowed.")
        prefs = store.get_wearable_preferences(user.user_id) or _default_preferences(user.user_id)
        records = store.list_sensor_records(user.user_id, limit=500)
        baseline = compute_physiological_baseline(
            records,
            stale_threshold_minutes=int(prefs.get("stale_threshold_minutes", 120)),
            allow_simulated_sandbox=False,
        )
        return json_response(200, {"baseline": baseline, "preferences": prefs})

    if path.endswith("/preferences"):
        if method == "GET":
            prefs = store.get_wearable_preferences(user.user_id) or _default_preferences(user.user_id)
            return json_response(200, {"preferences": prefs})
        if method == "PUT":
            return _handle_update_preferences(event, user.user_id, store)
        return error_response(405, "method_not_allowed", f"Method {method} not allowed.")

    if "/records" in path:
        record_id = _extract_record_id(event)
        if method == "GET" and not record_id:
            query_params = event.get("queryStringParameters") or {}
            provenance = query_params.get("provenance")
            records = store.list_sensor_records(
                user.user_id,
                provenance=str(provenance) if provenance else None,
                limit=250,
            )
            return json_response(
                200,
                {
                    "records": records,
                    "count": len(records),
                    "limitation_notice": WEARABLE_SIGNAL_LIMITATION,
                },
            )
        if method == "DELETE" and record_id:
            deleted = store.delete_sensor_record(user.user_id, record_id)
            if not deleted:
                return error_response(404, "record_not_found", "Sensor record not found.")
            return json_response(200, {"deleted": True, "record_id": record_id})
        if method == "DELETE" and not record_id:
            query_params = event.get("queryStringParameters") or {}
            provenance = query_params.get("provenance")
            deleted_count = store.delete_sensor_records_by_provenance(
                user.user_id,
                provenance=str(provenance) if provenance else None,
            )
            return json_response(
                200,
                {
                    "deleted": True,
                    "deleted_count": deleted_count,
                    "provenance": provenance,
                },
            )
        return error_response(405, "method_not_allowed", f"Method {method} not allowed.")

    return error_response(404, "not_found", "Unknown wearables endpoint.")


def _handle_ingest(
    event: dict[str, Any],
    user_id: str,
    store: BreakLoopRepository,
) -> dict[str, Any]:
    payload, parse_err = parse_json_body(event)
    if parse_err or payload is None:
        return parse_err  # type: ignore[return-value]

    try:
        req = SensorIngestBatchRequest.model_validate(payload)
    except ValidationError as exc:
        return validation_error_response(exc)

    existing_records = store.list_sensor_records(user_id, limit=1000)
    existing_keys = {str(r.get("signal_key")) for r in existing_records}

    now_iso = datetime.now(UTC).isoformat()
    ingested_count = 0
    deduplicated_count = 0
    last_provenance = (
        req.provenance.value if req.provenance else req.records[0].provenance.value
    )

    for item in req.records:
        effective_provenance = (
            req.provenance.value if req.provenance else item.provenance.value
        )
        normalized_dt = parse_iso_utc(item.recorded_at)
        if normalized_dt is None:
            continue
        recorded_iso = normalized_dt.isoformat()

        signal_key, dedup_hash = _dedup_signal_key(
            provenance=effective_provenance,
            recorded_at_iso=recorded_iso,
            source_record_id=item.source_record_id,
            heart_rate_bpm=item.heart_rate_bpm,
            steps=item.steps,
            sleep_minutes=item.sleep_minutes,
        )

        if signal_key in existing_keys:
            deduplicated_count += 1
            continue

        existing_keys.add(signal_key)
        record = {
            "user_id": user_id,
            "record_id": f"sig-{dedup_hash[:8]}-{uuid.uuid4().hex[:6]}",
            "signal_key": signal_key,
            "source_record_id": item.source_record_id,
            "recorded_at": recorded_iso,
            "heart_rate_bpm": item.heart_rate_bpm,
            "steps": item.steps,
            "sleep_minutes": item.sleep_minutes,
            "in_exercise": item.in_exercise,
            "exercise_label": item.exercise_label,
            "source_app": item.source_app.strip(),
            "provenance": effective_provenance,
            "is_medical_reading": False,
            "ingested_at": now_iso,
        }
        store.put_sensor_record(record)
        ingested_count += 1

    prefs = store.get_wearable_preferences(user_id) or _default_preferences(user_id)
    updated_prefs = dict(prefs)
    updated_prefs["last_sync_at"] = now_iso
    updated_prefs["last_sync_source"] = last_provenance
    updated_prefs["last_sync_status"] = (
        f"Synced {ingested_count} new ({deduplicated_count} duplicates skipped)"
    )
    updated_prefs["device_label"] = req.device_label
    updated_prefs["updated_at"] = now_iso
    store.put_wearable_preferences(updated_prefs)

    all_records = store.list_sensor_records(user_id, limit=500)
    baseline = compute_physiological_baseline(
        all_records,
        stale_threshold_minutes=int(updated_prefs.get("stale_threshold_minutes", 120)),
        allow_simulated_sandbox=False,
    )

    return json_response(
        201 if ingested_count > 0 else 200,
        {
            "ingested_count": ingested_count,
            "deduplicated_count": deduplicated_count,
            "provenance": last_provenance,
            "preferences": updated_prefs,
            "baseline": baseline,
            "limitation_notice": WEARABLE_SIGNAL_LIMITATION,
        },
    )


def _handle_update_preferences(
    event: dict[str, Any],
    user_id: str,
    store: BreakLoopRepository,
) -> dict[str, Any]:
    payload, parse_err = parse_json_body(event)
    if parse_err or payload is None:
        return parse_err  # type: ignore[return-value]

    try:
        req = WearablePreferencesUpdateRequest.model_validate(payload)
    except ValidationError as exc:
        return validation_error_response(exc)

    existing = store.get_wearable_preferences(user_id) or _default_preferences(user_id)
    updated = dict(existing)
    updated["preferred_source"] = req.preferred_source.value
    updated["auto_checkin_prompts_enabled"] = req.auto_checkin_prompts_enabled
    updated["cooldown_minutes"] = req.cooldown_minutes
    updated["stale_threshold_minutes"] = req.stale_threshold_minutes
    updated["device_label"] = req.device_label.strip()
    updated["updated_at"] = datetime.now(UTC).isoformat()
    store.put_wearable_preferences(updated)
    return json_response(200, {"preferences": updated})
