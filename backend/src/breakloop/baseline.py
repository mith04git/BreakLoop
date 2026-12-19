"""Personalized physiological baseline engine using robust statistics."""

from datetime import UTC, datetime, timedelta
from statistics import median
from typing import Any

from breakloop.health_safety import WEARABLE_SIGNAL_LIMITATION
from breakloop.schemas import DataProvenance, SignalQualityStatus

MIN_BASELINE_SAMPLES = 5
DEFAULT_STALE_THRESHOLD_MINUTES = 120
DEFAULT_LOOKBACK_DAYS = 14
MAD_CONSISTENCY_CONSTANT = 1.4826
MIN_EFFECTIVE_SCALE_BPM = 2.0


def parse_iso_utc(value: str | datetime) -> datetime | None:
    """Normalize ISO timestamp strings or datetimes to timezone-aware UTC."""
    if isinstance(value, datetime):
        return value.astimezone(UTC) if value.tzinfo else value.replace(tzinfo=UTC)
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value))
        return parsed.astimezone(UTC) if parsed.tzinfo else parsed.replace(tzinfo=UTC)
    except ValueError:
        return None


def compute_physiological_baseline(
    records: list[dict[str, Any]],
    *,
    now: datetime | None = None,
    min_samples: int = MIN_BASELINE_SAMPLES,
    stale_threshold_minutes: int = DEFAULT_STALE_THRESHOLD_MINUTES,
    lookback_days: int = DEFAULT_LOOKBACK_DAYS,
    allow_simulated_sandbox: bool = False,
) -> dict[str, Any]:
    """
    Compute personalized resting heart rate baseline using rolling median + MAD.

    Simulated records (`simulated_dev`) are always excluded from real-user baseline
    learning unless `allow_simulated_sandbox=True` is explicitly set for isolated demos.
    """
    current_time = now or datetime.now(UTC)
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=UTC)
    cutoff = current_time - timedelta(days=lookback_days)

    real_records: list[dict[str, Any]] = []
    excluded_simulated_count = 0

    for record in records:
        prov = str(record.get("provenance", DataProvenance.MANUAL_ENTRY.value))
        if prov == DataProvenance.SIMULATED_DEV.value and not allow_simulated_sandbox:
            excluded_simulated_count += 1
            continue
        ts = parse_iso_utc(str(record.get("recorded_at", "")))
        if ts is None or ts > current_time + timedelta(minutes=5):
            continue
        real_records.append({**record, "_parsed_ts": ts})

    real_records.sort(key=lambda item: item["_parsed_ts"], reverse=True)

    # Filter HR samples in rolling lookback window
    hr_records = [
        r
        for r in real_records
        if r.get("heart_rate_bpm") is not None and r["_parsed_ts"] >= cutoff
    ]
    resting_hr_records = [
        r
        for r in hr_records
        if not bool(r.get("in_exercise", False))
    ]
    exercise_hr_count = len(hr_records) - len(resting_hr_records)

    latest_hr_record = hr_records[0] if hr_records else None
    latest_sleep_record = next(
        (r for r in real_records if r.get("sleep_minutes") is not None),
        None,
    )
    recent_steps_24h = sum(
        int(r["steps"])
        for r in real_records
        if r.get("steps") is not None
        and r["_parsed_ts"] >= current_time - timedelta(hours=24)
    )

    # Freshness and signal quality for the latest heart-rate reading
    if latest_hr_record is None:
        signal_quality = SignalQualityStatus.MISSING.value
        latest_hr_bpm = None
        latest_hr_at = None
        minutes_since_hr = None
    else:
        latest_hr_bpm = int(latest_hr_record["heart_rate_bpm"])
        latest_hr_ts: datetime = latest_hr_record["_parsed_ts"]
        latest_hr_at = latest_hr_ts.isoformat()
        minutes_since_hr = round(
            max(0.0, (current_time - latest_hr_ts).total_seconds() / 60.0), 1
        )
        if bool(latest_hr_record.get("in_exercise", False)):
            signal_quality = SignalQualityStatus.EXERCISE_CONFOUNDED.value
        elif minutes_since_hr > stale_threshold_minutes:
            signal_quality = SignalQualityStatus.STALE.value
        else:
            signal_quality = SignalQualityStatus.VALID.value

    resting_values = [float(r["heart_rate_bpm"]) for r in resting_hr_records]
    sample_count = len(resting_values)

    if sample_count < min_samples:
        return {
            "baseline_ready": False,
            "cold_start": True,
            "min_samples_required": min_samples,
            "resting_sample_count": sample_count,
            "exercise_hr_excluded_count": exercise_hr_count,
            "simulated_excluded_count": excluded_simulated_count,
            "includes_simulated_data": allow_simulated_sandbox,
            "rolling_median_hr": round(median(resting_values), 2) if resting_values else None,
            "mad_hr": None,
            "effective_scale_bpm": None,
            "zero_mad_fallback": False,
            "latest_hr_bpm": latest_hr_bpm,
            "latest_hr_at": latest_hr_at,
            "minutes_since_last_hr": minutes_since_hr,
            "signal_quality": signal_quality,
            "robust_z_score": None,
            "is_physiological_anomaly": False,
            "latest_sleep_minutes": (
                int(latest_sleep_record["sleep_minutes"]) if latest_sleep_record else None
            ),
            "steps_last_24h": recent_steps_24h,
            "status_message": (
                f"Insufficient resting heart rate history ({sample_count}/{min_samples} samples) to form a personal baseline."
            ),
            "limitation_notice": WEARABLE_SIGNAL_LIMITATION,
        }

    med = float(median(resting_values))
    deviations = [abs(val - med) for val in resting_values]
    raw_mad = float(median(deviations))
    zero_mad_fallback = raw_mad == 0.0
    scaled_mad = raw_mad * MAD_CONSISTENCY_CONSTANT
    effective_scale = max(scaled_mad, MIN_EFFECTIVE_SCALE_BPM)

    if (
        latest_hr_bpm is not None
        and signal_quality == SignalQualityStatus.VALID.value
    ):
        robust_z = round((latest_hr_bpm - med) / effective_scale, 3)
        is_anomaly = robust_z >= 2.5
    else:
        robust_z = None
        is_anomaly = False

    return {
        "baseline_ready": True,
        "cold_start": False,
        "min_samples_required": min_samples,
        "resting_sample_count": sample_count,
        "exercise_hr_excluded_count": exercise_hr_count,
        "simulated_excluded_count": excluded_simulated_count,
        "includes_simulated_data": allow_simulated_sandbox,
        "rolling_median_hr": round(med, 2),
        "mad_hr": round(raw_mad, 2),
        "effective_scale_bpm": round(effective_scale, 2),
        "zero_mad_fallback": zero_mad_fallback,
        "latest_hr_bpm": latest_hr_bpm,
        "latest_hr_at": latest_hr_at,
        "minutes_since_last_hr": minutes_since_hr,
        "signal_quality": signal_quality,
        "robust_z_score": robust_z,
        "is_physiological_anomaly": is_anomaly,
        "latest_sleep_minutes": (
            int(latest_sleep_record["sleep_minutes"]) if latest_sleep_record else None
        ),
        "steps_last_24h": recent_steps_24h,
        "status_message": (
            "Personal resting baseline active (zero-MAD spread floor applied)."
            if zero_mad_fallback
            else "Personal resting baseline active using rolling median and MAD."
        ),
        "limitation_notice": WEARABLE_SIGNAL_LIMITATION,
    }
