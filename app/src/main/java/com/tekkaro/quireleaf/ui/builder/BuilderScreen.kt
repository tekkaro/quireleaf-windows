package com.tekkaro.quireleaf.ui.builder

import android.app.Activity
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ArrowDownward
import androidx.compose.material.icons.outlined.ArrowUpward
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.MergeType
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tekkaro.quireleaf.core.ads.LocalAdMobManager
import com.tekkaro.quireleaf.core.ui.components.QuireLeafTopBar
import com.tekkaro.quireleaf.domain.model.CompressionLevel
import com.tekkaro.quireleaf.domain.model.DocumentFolder
import com.tekkaro.quireleaf.domain.model.MarginPreset
import com.tekkaro.quireleaf.domain.model.PageSizePreset

@Composable
fun BuilderScreen(
    onBack: () -> Unit,
    onAddMorePages: () -> Unit,
    onExportGenerated: (Long) -> Unit,
    viewModel: BuilderViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val activity = context as? Activity
    val adMobManager = LocalAdMobManager.current
    var showMergeDialog by remember { mutableStateOf(false) }
    var showPassword by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            QuireLeafTopBar(
                title = "PDF Builder & Merge",
                canNavigateBack = true,
                onNavigateBack = onBack
            )
        }
    ) { innerPadding ->
        Column(
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp)
        ) {
            if (state.isBuilding) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            }

            state.errorMessage?.let { msg ->
                Card(
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.errorContainer
                    )
                ) {
                    Text(
                        text = msg,
                        color = MaterialTheme.colorScheme.onErrorContainer,
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }

            OutlinedTextField(
                value = state.config.title,
                onValueChange = viewModel::updateTitle,
                label = { Text("PDF Title") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            Text("Pages (${state.pages.size})", style = MaterialTheme.typography.labelMedium)
            if (state.pages.isEmpty()) {
                Text(
                    "No pages added yet. Tap Add Pages or Merge Saved PDF.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            } else {
                Column(modifier = Modifier.fillMaxWidth()) {
                    state.pages.forEachIndexed { index, page ->
                        ListItem(
                            headlineContent = { Text("Page ${index + 1}") },
                            supportingContent = {
                                val extras = buildList {
                                    add(page.filter.label)
                                    add("${page.rotationDegrees}°")
                                    if (page.signature != null) add("Signed")
                                    if (page.stamp != null) add(page.stamp.text)
                                }
                                Text(extras.joinToString(" · "))
                            },
                            trailingContent = {
                                Row {
                                    IconButton(
                                        onClick = { viewModel.movePage(index, index - 1) },
                                        enabled = index > 0
                                    ) { Icon(Icons.Outlined.ArrowUpward, contentDescription = "Move Up") }
                                    IconButton(
                                        onClick = { viewModel.movePage(index, index + 1) },
                                        enabled = index < state.pages.lastIndex
                                    ) { Icon(Icons.Outlined.ArrowDownward, contentDescription = "Move Down") }
                                    IconButton(onClick = { viewModel.removePage(page.id) }) {
                                        Icon(Icons.Outlined.Delete, contentDescription = "Remove")
                                    }
                                }
                            }
                        )
                        HorizontalDivider()
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(onClick = onAddMorePages, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Outlined.Add, contentDescription = null)
                    Text("  Add Pages")
                }
                OutlinedButton(
                    onClick = { showMergeDialog = true },
                    enabled = state.savedDocuments.isNotEmpty(),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Outlined.MergeType, contentDescription = null)
                    Text("  Merge PDF")
                }
            }

            Text("Folder Tag", style = MaterialTheme.typography.labelMedium)
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.horizontalScroll(rememberScrollState())
            ) {
                DocumentFolder.entries.forEach { folder ->
                    FilterChip(
                        selected = state.config.folder == folder,
                        onClick = { viewModel.updateFolder(folder) },
                        label = { Text(folder.label) }
                    )
                }
            }

            Text("Page Size", style = MaterialTheme.typography.labelMedium)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PageSizePreset.entries.forEach { preset ->
                    FilterChip(
                        selected = state.config.pageSize == preset,
                        onClick = { viewModel.updatePageSize(preset) },
                        label = { Text(preset.label) }
                    )
                }
            }

            Text("Margins", style = MaterialTheme.typography.labelMedium)
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.horizontalScroll(rememberScrollState())
            ) {
                MarginPreset.entries.forEach { margin ->
                    FilterChip(
                        selected = state.config.margins == margin,
                        onClick = { viewModel.updateMargins(margin) },
                        label = { Text(margin.label) }
                    )
                }
            }

            Text("Compression", style = MaterialTheme.typography.labelMedium)
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.horizontalScroll(rememberScrollState())
            ) {
                CompressionLevel.entries.forEach { level ->
                    FilterChip(
                        selected = state.config.compression == level,
                        onClick = { viewModel.updateCompression(level) },
                        label = { Text(level.label) }
                    )
                }
            }

            OutlinedTextField(
                value = state.config.password,
                onValueChange = { viewModel.updatePassword(it) },
                label = { Text("PDF Password Lock (optional)") },
                placeholder = { Text("Leave blank for unlocked PDF") },
                leadingIcon = { Icon(Icons.Outlined.Lock, contentDescription = null) },
                trailingIcon = {
                    IconButton(onClick = { showPassword = !showPassword }) {
                        Icon(
                            if (showPassword) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                            contentDescription = "Toggle password visibility"
                        )
                    }
                },
                visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            Button(
                onClick = {
                    viewModel.buildPdf { docId ->
                        if (activity != null && adMobManager != null) {
                            adMobManager.showInterstitialAfterTask(activity) {
                                onExportGenerated(docId)
                            }
                        } else {
                            onExportGenerated(docId)
                        }
                    }
                },
                enabled = state.pages.isNotEmpty() && !state.isBuilding,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (state.isBuilding) "Generating PDF..." else "Build PDF")
            }
        }
    }

    if (showMergeDialog) {
        AlertDialog(
            onDismissRequest = { showMergeDialog = false },
            title = { Text("Merge Saved PDF") },
            text = {
                LazyColumn(modifier = Modifier.heightIn(max = 280.dp)) {
                    items(state.savedDocuments, key = { it.id }) { doc ->
                        ListItem(
                            headlineContent = { Text("${doc.title}.pdf") },
                            supportingContent = { Text("${doc.pageCount} pages · ${doc.folder.label}") },
                            leadingContent = { Icon(Icons.Outlined.Description, contentDescription = null) },
                            modifier = Modifier.clickable {
                                viewModel.mergeSavedDocument(doc)
                                showMergeDialog = false
                            }
                        )
                        HorizontalDivider()
                    }
                }
            },
            confirmButton = {},
            dismissButton = {
                TextButton(onClick = { showMergeDialog = false }) { Text("Close") }
            }
        )
    }
}
