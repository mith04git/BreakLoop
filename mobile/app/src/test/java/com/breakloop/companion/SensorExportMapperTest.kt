package com.breakloop.companion

import com.breakloop.companion.model.SensorIngestBatch
import com.breakloop.companion.model.SensorRecordPayload
import com.breakloop.companion.network.BreakLoopSyncClient
import org.junit.Assert.assertTrue
import org.junit.Test

class SensorExportMapperTest {
    @Test
    fun batchSerializationPreservesRealHealthConnectProvenance() {
        val batch = SensorIngestBatch(
            exportedAt = "2026-12-19T01:00:00Z",
            records = listOf(
                SensorRecordPayload(
                    sourceRecordId = "hr-1",
                    recordedAt = "2026-12-19T00:55:00Z",
                    heartRateBpm = 74,
                    inExercise = false,
                    sourceApp = "com.example.boatcrest",
                )
            ),
        )
        val json = BreakLoopSyncClient().encodeBatchJson(batch)
        assertTrue(json.contains("\"provenance\": \"real_health_connect\""))
        assertTrue(json.contains("\"heart_rate_bpm\": 74"))
    }
}
