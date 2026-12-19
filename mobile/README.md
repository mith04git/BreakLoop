# BreakLoop Android Companion (Health Connect)

Lightweight Kotlin + Jetpack Compose Android companion application in `mobile/` using **Android Health Connect** (`androidx.health.connect:connect-client`).

## Official Reference

- Android Health Connect documentation: https://developer.android.com/health-and-fitness/health-connect

## Capabilities Implemented

- **Health Connect availability checks** (`HealthConnectClient.getSdkStatus` handling `SDK_AVAILABLE`, `SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED`, and `SDK_UNAVAILABLE`).
- **Read-only runtime permissions** for:
  - `HeartRateRecord`
  - `StepsRecord`
  - `SleepSessionRecord`
  - `ExerciseSessionRecord` (flags workout heart rate elevations so BreakLoop suppresses false stress alerts)
- **Permission rejection handling** with clear user messaging and zero background scraping.
- **Explicit data source attribution** (`metadata.dataOrigin.packageName` stored in `source_app`) and strict `real_health_connect` provenance tagging.
- **Dual sync paths**:
  1. Direct authenticated `POST /api/v1/wearables/ingest` (`BreakLoopSyncClient`).
  2. Explicit user-authorized JSON export (`breakloop-health-connect-export.json`) for manual import into `/wearable`.

## boAt Storm & Hardware Reality

- BreakLoop **does not** assume boAt Storm exports data to Health Connect automatically and **does not** invent any proprietary boAt SDK or Bluetooth protocol.
- Compatibility depends on whether the user's companion app (e.g., boAt Crest) writes standard records into Android Health Connect on their device. If unsupported, users can use manual entry in `/wearable`.

## Build & Physical-Device Testing Instructions

### Environment Status Observed
- Java `23.0.2` and Android SDK (`android-35`, `build-tools 35.0.1`, `adb.exe`) are present under `%LOCALAPPDATA%\Android\Sdk`.
- Gradle CLI (`gradle`) and Android Studio were **not** installed in the build environment, so `./gradlew assembleDebug` has **not** been executed or verified yet.

### Building in Android Studio or with Gradle
1. Open `E:\Projects\BreakLoop\mobile` in Android Studio (Ladybug / Koala+ with AGP 8.7.3) or install Gradle 8.10.2+.
2. Ensure `local.properties` points to your Android SDK (`sdk.dir=C:\\Users\\<user>\\AppData\\Local\\Android\\Sdk`).
3. Run unit tests & build debug APK:
   ```powershell
   gradle testDebugUnitTest assembleDebug
   ```
4. Install on an Android 9+ physical device (or Android 14+ device with system Health Connect) via USB debugging:
   ```powershell
   adb install -r app\build\outputs\apk\debug\app-debug.apk
   ```
5. On the device:
   - Install/open **Health Connect** (built-in on Android 14+, Play Store app on Android 9–13).
   - Verify whether your smartwatch companion app appears under Health Connect *App permissions* and writes Heart Rate / Steps / Sleep / Exercise data.
   - Open **BreakLoop · Health Connect Companion**, tap **Grant / Refresh Permissions**, tap **Read 24h**, and either **Export JSON for Web Import** (then upload on `/wearable`) or enter your BreakLoop API URL & session token to tap **Sync to BreakLoop API**.
