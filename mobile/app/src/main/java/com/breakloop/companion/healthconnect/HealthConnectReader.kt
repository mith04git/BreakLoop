package com.breakloop.companion.healthconnect

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.breakloop.companion.model.AvailabilityState
import com.breakloop.companion.model.HealthConnectSnapshot
import com.breakloop.companion.model.SensorRecordPayload
import java.time.Duration
import java.time.Instant
import java.time.temporal.ChronoUnit

class HealthConnectReader(private val context: Context) {

    companion object {
        const val PROVIDER_PACKAGE = "com.google.android.apps.healthdata"

        val REQUIRED_PERMISSIONS: Set<String> = setOf(
            HealthPermission.getReadPermission(HeartRateRecord::class),
            HealthPermission.getReadPermission(StepsRecord::class),
            HealthPermission.getReadPermission(SleepSessionRecord::class),
            HealthPermission.getReadPermission(ExerciseSessionRecord::class),
        )
    }

    fun checkAvailability(): AvailabilityState {
        return when (HealthConnectClient.getSdkStatus(context, PROVIDER_PACKAGE)) {
            HealthConnectClient.SDK_AVAILABLE -> AvailabilityState.AVAILABLE
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED ->
                AvailabilityState.UPDATE_REQUIRED
            else -> AvailabilityState.UNAVAILABLE
        }
    }

    suspend fun getGrantedPermissions(): Set<String> {
        if (checkAvailability() != AvailabilityState.AVAILABLE) return emptySet()
        val client = HealthConnectClient.getOrCreate(context)
        return client.permissionController.getGrantedPermissions()
    }

    suspend fun readRecentSnapshot(lookbackHours: Long = 24L): HealthConnectSnapshot {
        val availability = checkAvailability()
        if (availability != AvailabilityState.AVAILABLE) {
            return HealthConnectSnapshot(
                availability = availability,
                grantedPermissionsCount = 0,
                totalRequestedPermissions = REQUIRED_PERMISSIONS.size,
                records = emptyList(),
                syncedAtIso = null,
                statusMessage = when (availability) {
                    AvailabilityState.UPDATE_REQUIRED ->
                        "Health Connect update required before reading wearable records."
                    AvailabilityState.UNAVAILABLE ->
                        "Health Connect is unavailable on this device. Use manual entry in the web app."
                    AvailabilityState.AVAILABLE -> ""
                },
            )
        }

        val client = HealthConnectClient.getOrCreate(context)
        val granted = client.permissionController.getGrantedPermissions()
        val endTime = Instant.now()
        val startTime = endTime.minus(lookbackHours, ChronoUnit.HOURS)
        val timeRange = TimeRangeFilter.between(startTime, endTime)

        val exerciseWindows = if (granted.contains(HealthPermission.getReadPermission(ExerciseSessionRecord::class))) {
            client.readRecords(
                ReadRecordsRequest(ExerciseSessionRecord::class, timeRangeFilter = timeRange)
            ).records
        } else {
            emptyList()
        }

        val combined = mutableListOf<SensorRecordPayload>()

        if (granted.contains(HealthPermission.getReadPermission(HeartRateRecord::class))) {
            val hrRecords = client.readRecords(
                ReadRecordsRequest(HeartRateRecord::class, timeRangeFilter = timeRange)
            ).records
            for (record in hrRecords) {
                val origin = record.metadata.dataOrigin.packageName
                for ((idx, sample) in record.samples.withIndex()) {
                    val activeExercise = exerciseWindows.firstOrNull { ex ->
                        !sample.time.isBefore(ex.startTime) && !sample.time.isAfter(ex.endTime)
                    }
                    combined.add(
                        SensorRecordPayload(
                            sourceRecordId = "hr-${record.metadata.id}-$idx",
                            recordedAt = sample.time.toString(),
                            heartRateBpm = sample.beatsPerMinute.toInt(),
                            inExercise = activeExercise != null,
                            exerciseLabel = activeExercise?.title ?: activeExercise?.exerciseType?.toString(),
                            sourceApp = origin,
                            provenance = "real_health_connect",
                        )
                    )
                }
            }
        }

        if (granted.contains(HealthPermission.getReadPermission(StepsRecord::class))) {
            val stepRecords = client.readRecords(
                ReadRecordsRequest(StepsRecord::class, timeRangeFilter = timeRange)
            ).records
            for (record in stepRecords) {
                val origin = record.metadata.dataOrigin.packageName
                val overlapsExercise = exerciseWindows.any { ex ->
                    record.startTime.isBefore(ex.endTime) && record.endTime.isAfter(ex.startTime)
                }
                combined.add(
                    SensorRecordPayload(
                        sourceRecordId = "steps-${record.metadata.id}",
                        recordedAt = record.endTime.toString(),
                        steps = record.count,
                        inExercise = overlapsExercise,
                        sourceApp = origin,
                        provenance = "real_health_connect",
                    )
                )
            }
        }

        if (granted.contains(HealthPermission.getReadPermission(SleepSessionRecord::class))) {
            val sleepRecords = client.readRecords(
                ReadRecordsRequest(SleepSessionRecord::class, timeRangeFilter = timeRange)
            ).records
            for (record in sleepRecords) {
                val minutes = Duration.between(record.startTime, record.endTime).toMinutes().toInt()
                if (minutes > 0) {
                    combined.add(
                        SensorRecordPayload(
                            sourceRecordId = "sleep-${record.metadata.id}",
                            recordedAt = record.endTime.toString(),
                            sleepMinutes = minutes,
                            inExercise = false,
                            sourceApp = record.metadata.dataOrigin.packageName,
                            provenance = "real_health_connect",
                        )
                    )
                }
            }
        }

        val sorted = combined.sortedByDescending { it.recordedAt }
        return HealthConnectSnapshot(
            availability = availability,
            grantedPermissionsCount = granted.intersect(REQUIRED_PERMISSIONS).size,
            totalRequestedPermissions = REQUIRED_PERMISSIONS.size,
            records = sorted,
            syncedAtIso = endTime.toString(),
            statusMessage = if (sorted.isEmpty()) {
                "No records found in Health Connect for the selected window. Verify your smartwatch companion app (e.g., boAt Crest if supported) is syncing to Health Connect."
            } else {
                "Read ${sorted.size} Health Connect record(s) with explicit source attribution."
            },
        )
    }
}
