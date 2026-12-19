package com.breakloop.companion

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.health.connect.client.PermissionController
import com.breakloop.companion.healthconnect.HealthConnectReader
import com.breakloop.companion.model.AvailabilityState
import com.breakloop.companion.model.HealthConnectSnapshot
import com.breakloop.companion.model.SensorIngestBatch
import com.breakloop.companion.network.BreakLoopSyncClient
import kotlinx.coroutines.launch
import java.time.Instant

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    CompanionScreen()
                }
            }
        }
    }
}

@Composable
fun CompanionScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val reader = remember { HealthConnectReader(context) }
    val syncClient = remember { BreakLoopSyncClient() }

    var snapshot by remember {
        mutableStateOf(
            HealthConnectSnapshot(
                availability = reader.checkAvailability(),
                grantedPermissionsCount = 0,
                totalRequestedPermissions = HealthConnectReader.REQUIRED_PERMISSIONS.size,
                records = emptyList(),
                syncedAtIso = null,
                statusMessage = "Checking Health Connect availability...",
            )
        )
    }
    var permissionDeniedNote by remember { mutableStateOf<String?>(null) }
    var apiBaseUrl by remember { mutableStateOf("http://10.0.2.2:8000/api/v1") }
    var bearerToken by remember { mutableStateOf("") }
    var syncStatus by remember { mutableStateOf<String?>(null) }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = PermissionController.createRequestPermissionResultContract()
    ) { granted ->
        if (granted.isEmpty()) {
            permissionDeniedNote =
                "Health Connect permissions were declined. BreakLoop will not read wearable metrics; you can retry or use manual check-ins."
        } else {
            permissionDeniedNote = null
        }
        scope.launch {
            snapshot = reader.readRecentSnapshot()
        }
    }

    val exportJsonLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        val batch = SensorIngestBatch(
            exportedAt = Instant.now().toString(),
            records = snapshot.records,
        )
        val jsonText = syncClient.encodeBatchJson(batch)
        context.contentResolver.openOutputStream(uri)?.use { stream ->
            stream.write(jsonText.toByteArray(Charsets.UTF_8))
        }
        syncStatus = "Exported ${snapshot.records.size} records to JSON for web import."
    }

    LaunchedEffect(Unit) {
        snapshot = reader.readRecentSnapshot()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            text = "BreakLoop · Health Connect Companion",
            style = MaterialTheme.typography.headlineSmall,
        )
        Text(
            text = "Reads HeartRate, Steps, Sleep, and Exercise records only with your explicit permission. boAt Storm sync depends on your companion app supporting Android Health Connect.",
            style = MaterialTheme.typography.bodySmall,
        )

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = "Availability: ${snapshot.availability}",
                    style = MaterialTheme.typography.titleMedium,
                )
                Text(
                    text = "Permissions granted: ${snapshot.grantedPermissionsCount}/${snapshot.totalRequestedPermissions}",
                    style = MaterialTheme.typography.bodyMedium,
                )
                Text(
                    text = snapshot.statusMessage,
                    style = MaterialTheme.typography.bodySmall,
                )
                if (snapshot.syncedAtIso != null) {
                    Text(
                        text = "Last read: ${snapshot.syncedAtIso}",
                        style = MaterialTheme.typography.labelSmall,
                    )
                }
                permissionDeniedNote?.let { note ->
                    Text(
                        text = note,
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        enabled = snapshot.availability == AvailabilityState.AVAILABLE,
                        onClick = {
                            permissionLauncher.launch(HealthConnectReader.REQUIRED_PERMISSIONS)
                        },
                    ) {
                        Text("Grant / Refresh Permissions")
                    }
                    OutlinedButton(
                        enabled = snapshot.availability == AvailabilityState.AVAILABLE,
                        onClick = {
                            scope.launch {
                                snapshot = reader.readRecentSnapshot()
                            }
                        },
                    ) {
                        Text("Read 24h")
                    }
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = "Export or Sync (${snapshot.records.size} records)",
                    style = MaterialTheme.typography.titleMedium,
                )
                OutlinedButton(
                    enabled = snapshot.records.isNotEmpty(),
                    onClick = {
                        exportJsonLauncher.launch("breakloop-health-connect-export.json")
                    },
                ) {
                    Text("Export JSON for Web Import")
                }

                OutlinedTextField(
                    value = apiBaseUrl,
                    onValueChange = { apiBaseUrl = it },
                    label = { Text("BreakLoop API Base URL") },
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = bearerToken,
                    onValueChange = { bearerToken = it },
                    label = { Text("Bearer Session Token") },
                    modifier = Modifier.fillMaxWidth(),
                )
                Button(
                    enabled = snapshot.records.isNotEmpty() && bearerToken.isNotBlank(),
                    onClick = {
                        scope.launch {
                            val batch = SensorIngestBatch(
                                exportedAt = Instant.now().toString(),
                                records = snapshot.records,
                            )
                            val result = syncClient.uploadBatch(apiBaseUrl, bearerToken, batch)
                            syncStatus = result.message
                        }
                    },
                ) {
                    Text("Sync to BreakLoop API")
                }
                syncStatus?.let { status ->
                    Text(text = status, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}
