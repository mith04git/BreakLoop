package com.breakloop.companion.network

import com.breakloop.companion.model.SensorIngestBatch
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.net.HttpURLConnection
import java.net.URL

data class SyncUploadResult(
    val success: Boolean,
    val statusCode: Int,
    val message: String,
)

class BreakLoopSyncClient {
    private val json = Json { prettyPrint = false; encodeDefaults = true }

    fun encodeBatchJson(batch: SensorIngestBatch): String {
        return Json { prettyPrint = true; encodeDefaults = true }.encodeToString(batch)
    }

    suspend fun uploadBatch(
        apiBaseUrl: String,
        bearerToken: String,
        batch: SensorIngestBatch,
    ): SyncUploadResult = withContext(Dispatchers.IO) {
        val cleanBase = apiBaseUrl.trim().trimEnd('/')
        if (cleanBase.isEmpty() || bearerToken.trim().isEmpty()) {
            return@withContext SyncUploadResult(
                success = false,
                statusCode = 400,
                message = "API base URL and user session token are required for direct sync.",
            )
        }

        val url = URL("$cleanBase/wearables/ingest")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 10_000
            readTimeout = 10_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Authorization", "Bearer ${bearerToken.trim()}")
        }

        return@withContext try {
            val body = json.encodeToString(batch)
            conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            val responseText = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()
                ?.readText()
                ?: ""
            if (code in 200..299) {
                SyncUploadResult(true, code, "Synchronized ${batch.records.size} records with BreakLoop.")
            } else {
                SyncUploadResult(false, code, "Upload failed ($code): $responseText")
            }
        } catch (ex: Exception) {
            SyncUploadResult(false, 0, "Network error: ${ex.message ?: "Unable to connect"}")
        } finally {
            conn.disconnect()
        }
    }
}
