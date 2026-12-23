package com.tekkaro.quireleaf.ui.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tekkaro.quireleaf.core.ui.components.QuireLeafTopBar
import com.tekkaro.quireleaf.domain.model.CompressionLevel
import com.tekkaro.quireleaf.domain.model.PageSizePreset

@Composable
fun SettingsScreen(
    onBack: () -> Unit,
    viewModel: SettingsViewModel = hiltViewModel()
) {
    val prefs by viewModel.preferences.collectAsStateWithLifecycle()

    Scaffold(
        topBar = {
            QuireLeafTopBar(
                title = "Settings & Compliance",
                canNavigateBack = true,
                onNavigateBack = onBack
            )
        }
    ) { innerPadding ->
        Column(
            verticalArrangement = Arrangement.spacedBy(16.dp),
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(16.dp)
                .verticalScroll(rememberScrollState())
        ) {
            Text("Default Page Size", style = MaterialTheme.typography.titleMedium)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PageSizePreset.entries.forEach { preset ->
                    FilterChip(
                        selected = prefs.defaultPageSize == preset,
                        onClick = { viewModel.setDefaultPageSize(preset) },
                        label = { Text(preset.label) }
                    )
                }
            }

            Text("Default Compression", style = MaterialTheme.typography.titleMedium)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CompressionLevel.entries.forEach { level ->
                    FilterChip(
                        selected = prefs.defaultCompression == level,
                        onClick = { viewModel.setDefaultCompression(level) },
                        label = { Text(level.label) }
                    )
                }
            }

            HorizontalDivider()

            Text("Storage & Backup", style = MaterialTheme.typography.titleMedium)
            Text(
                "QuireLeaf stores documents in app-scoped private storage (${viewModel.getLocalStorageKb()} KB used) " +
                    "and exports via Android MediaStore & Storage Access Framework without broad storage permissions.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            HorizontalDivider()

            Text("Privacy Policy", style = MaterialTheme.typography.titleMedium)
            Text(
                "QuireLeaf operates 100% offline. Camera captures, edge detection, perspective correction, " +
                    "and PDF generation occur exclusively on your device. Tekkaro collects zero personal data, analytics, or telemetry.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            HorizontalDivider()

            Text("App Information", style = MaterialTheme.typography.titleMedium)
            Text(
                "QuireLeaf · Version 1.0.0 · Published by Tekkaro (com.tekkaro.quireleaf)",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}
