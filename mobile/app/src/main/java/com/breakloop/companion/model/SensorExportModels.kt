package com.breakloop.companion.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class SensorRecordPayload(
    @SerialName("source_record_id") val sourceRecordId: String,
    @SerialName("recorded_at") val recordedAt: String,
    @SerialName("heart_rate_bpm") val heartRateBpm: Int? = null,
    @SerialName("steps") val steps: Long? = null,
    @SerialName("sleep_minutes") val sleepMinutes: Int? = null,
    @SerialName("in_exercise") val inExercise: Boolean = false,
    @SerialName("exercise_label") val exerciseLabel: String? = null,
    @SerialName("source_app") val sourceApp: String,
    @SerialName("provenance") val provenance: String = "real_health_connect",
)

@Serializable
data class SensorIngestBatch(
    @SerialName("provenance") val provenance: String = "real_health_connect",
    @SerialName("exported_at") val exportedAt: String,
    @SerialName("device_label") val deviceLabel: String = "Android Health Connect",
    @SerialName("records") val records: List<SensorRecordPayload>,
)

data class HealthConnectSnapshot(
    val availability: AvailabilityState,
    val grantedPermissionsCount: Int,
    val totalRequestedPermissions: Int,
    val records: List<SensorRecordPayload>,
    val syncedAtIso: String?,
    val statusMessage: String,
)

enum class AvailabilityState {
    AVAILABLE,
    UPDATE_REQUIRED,
    UNAVAILABLE,
}
