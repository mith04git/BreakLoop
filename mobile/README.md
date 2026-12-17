# BreakLoop Android Companion (Health Connect)

Lightweight Kotlin Android companion application planned for Phase 3 to synchronize wearable physiology from **boAt Storm** (or any Android Health Connect–compatible smartwatch) into BreakLoop.

## Scope & Hardware Reality

- **Compatibility-gated**: boAt Storm watches sync via the boAt Crest / companion app to Android Health Connect when supported on the user's device. BreakLoop checks Health Connect availability (`HealthConnectClient.getSdkStatus`) and gracefully falls back to manual check-ins if unavailable.
- **Explicit Permissions**: Requests read-only access only for:
  - `HeartRateRecord`
  - `RestingHeartRateRecord`
  - `HeartRateVariabilityRmssdRecord`
  - `SleepSessionRecord`
  - `StepsRecord`
  - `ExerciseSessionRecord` (essential to avoid misinterpreting workout heart rate elevations)
- **Data Provenance**: Every synced batch is tagged `real_health_connect` with device/app source metadata (`dataOrigin`), never mixed silently with `manual_entry` or `simulated_dev`.

## Planned Structure (Phase 3)

- `app/` — Kotlin Jetpack Compose minimal permission & sync status screen
- `healthconnect/` — `HealthConnectReader`, background `WorkManager` periodic sync, staleness & exercise-session tagging
- `network/` — Authenticated Cognito/HTTPS upload client to `POST /api/v1/wearables/ingest`
