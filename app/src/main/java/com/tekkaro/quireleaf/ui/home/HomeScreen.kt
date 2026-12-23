package com.tekkaro.quireleaf.ui.home

import android.app.Activity
import android.content.Intent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.ContentCut
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tekkaro.quireleaf.core.ads.LocalAdMobManager
import com.tekkaro.quireleaf.core.ui.components.ConfirmDeleteDialog
import com.tekkaro.quireleaf.core.ui.components.QuireLeafTopBar
import com.tekkaro.quireleaf.core.ui.components.RenameDocumentDialog
import com.tekkaro.quireleaf.domain.model.DocumentFolder
import com.tekkaro.quireleaf.domain.model.DocumentItem
import com.tekkaro.quireleaf.domain.model.SortOption
import java.text.DateFormat
import java.util.Date

@Composable
fun HomeScreen(
    onScanClick: () -> Unit,
    onOpenPreview: (Long) -> Unit,
    onOpenSettings: () -> Unit,
    viewModel: HomeViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val activity = context as? Activity
    val adMobManager = LocalAdMobManager.current
    val snackbarHostState = remember { SnackbarHostState() }

    var renameTarget by remember { mutableStateOf<DocumentItem?>(null) }
    var deleteTarget by remember { mutableStateOf<DocumentItem?>(null) }
    var splitTarget by remember { mutableStateOf<DocumentItem?>(null) }

    LaunchedEffect(state.lastDeleted) {
        val deleted = state.lastDeleted ?: return@LaunchedEffect
        val result = snackbarHostState.showSnackbar(
            message = "Deleted \"${deleted.title}\"",
            actionLabel = "Undo",
            duration = SnackbarDuration.Short
        )
        if (result == SnackbarResult.ActionPerformed) {
            viewModel.undoLastDelete()
        }
    }

    LaunchedEffect(state.statusMessage) {
        val msg = state.statusMessage ?: return@LaunchedEffect
        snackbarHostState.showSnackbar(message = msg, duration = SnackbarDuration.Short)
        viewModel.clearStatusMessage()
    }

    Scaffold(
        topBar = {
            QuireLeafTopBar(
                title = "QuireLeaf",
                canNavigateBack = false,
                onOpenSettings = onOpenSettings
            )
        },
        snackbarHost = { SnackbarHost(snackbarHostState) },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = onScanClick,
                icon = { Icon(Icons.Outlined.CameraAlt, contentDescription = null) },
                text = { Text("Scan PDF") }
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(horizontal = 16.dp)
        ) {
            OutlinedTextField(
                value = state.searchQuery,
                onValueChange = viewModel::onSearchChange,
                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                placeholder = { Text("Search saved PDFs") },
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp)
            )

            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .padding(top = 8.dp)
                    .horizontalScroll(rememberScrollState())
            ) {
                FilterChip(
                    selected = state.selectedFolder == null,
                    onClick = { viewModel.onFolderChange(null) },
                    label = { Text("All Folders") }
                )
                DocumentFolder.entries.forEach { folder ->
                    FilterChip(
                        selected = state.selectedFolder == folder,
                        onClick = { viewModel.onFolderChange(folder) },
                        label = { Text(folder.label) }
                    )
                }
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .padding(vertical = 4.dp)
                    .horizontalScroll(rememberScrollState())
            ) {
                SortOption.entries.forEach { option ->
                    FilterChip(
                        selected = state.sortOption == option,
                        onClick = { viewModel.onSortChange(option) },
                        label = { Text(option.label) }
                    )
                }
            }

            if (state.documents.isEmpty()) {
                Column(
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.fillMaxSize()
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Description,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(Modifier.height(12.dp))
                    Text("No saved PDFs yet", style = MaterialTheme.typography.titleMedium)
                    Text(
                        "Tap Scan PDF to capture or import documents offline.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            } else {
                LazyColumn(contentPadding = PaddingValues(bottom = 96.dp)) {
                    items(state.documents, key = { it.id }) { doc ->
                        val dateText = DateFormat.getDateInstance(DateFormat.MEDIUM)
                            .format(Date(doc.updatedAtEpochMs))
                        val sizeKb = (doc.fileSizeBytes / 1024L).coerceAtLeast(1L)
                        ListItem(
                            headlineContent = { Text("${doc.title}.pdf") },
                            supportingContent = {
                                Text("${doc.pageCount} pages · ${sizeKb} KB · ${doc.folder.label} · $dateText")
                            },
                            leadingContent = {
                                Icon(
                                    if (doc.isEncrypted) Icons.Outlined.Lock else Icons.Outlined.Description,
                                    contentDescription = null
                                )
                            },
                            trailingContent = {
                                Row {
                                    if (!doc.isEncrypted && doc.pageCount > 1) {
                                        IconButton(onClick = { splitTarget = doc }) {
                                            Icon(Icons.Outlined.ContentCut, contentDescription = "Split")
                                        }
                                    }
                                    IconButton(onClick = { renameTarget = doc }) {
                                        Icon(Icons.Outlined.Edit, contentDescription = "Rename")
                                    }
                                    IconButton(onClick = {
                                        val shareAction = {
                                            runCatching {
                                                val share = Intent.createChooser(
                                                    viewModel.buildShareIntent(doc),
                                                    "Share PDF"
                                                )
                                                context.startActivity(share)
                                            }
                                            Unit
                                        }
                                        if (activity != null && adMobManager != null) {
                                            adMobManager.showInterstitialAfterTask(
                                                activity = activity,
                                                onContinue = shareAction
                                            )
                                        } else {
                                            shareAction()
                                        }
                                    }) {
                                        Icon(Icons.Outlined.Share, contentDescription = "Share")
                                    }
                                    IconButton(onClick = { deleteTarget = doc }) {
                                        Icon(Icons.Outlined.Delete, contentDescription = "Delete")
                                    }
                                }
                            },
                            modifier = Modifier.clickable { onOpenPreview(doc.id) }
                        )
                        HorizontalDivider()
                    }
                }
            }
        }
    }

    renameTarget?.let { target ->
        RenameDocumentDialog(
            currentTitle = target.title,
            currentFolder = target.folder,
            onDismiss = { renameTarget = null },
            onConfirm = { newTitle, newFolder ->
                viewModel.renameDocument(target, newTitle, newFolder)
                renameTarget = null
            }
        )
    }

    splitTarget?.let { target ->
        SplitDocumentDialog(
            doc = target,
            onDismiss = { splitTarget = null },
            onConfirm = { rangeSpec, newTitle ->
                splitTarget = null
                val splitAction = {
                    viewModel.splitDocument(target, rangeSpec, newTitle)
                }
                if (activity != null && adMobManager != null) {
                    adMobManager.showRewardedAdForExport(
                        activity = activity,
                        onRewardEarned = splitAction
                    )
                } else {
                    splitAction()
                }
            }
        )
    }

    deleteTarget?.let { target ->
        ConfirmDeleteDialog(
            documentTitle = target.title,
            onDismiss = { deleteTarget = null },
            onConfirm = {
                viewModel.deleteDocument(target)
                deleteTarget = null
            }
        )
    }
}

@Composable
private fun SplitDocumentDialog(
    doc: DocumentItem,
    onDismiss: () -> Unit,
    onConfirm: (String, String) -> Unit
) {
    var rangeSpec by remember(doc.id) { mutableStateOf("1-${maxOf(1, doc.pageCount - 1)}") }
    var titleDraft by remember(doc.id) { mutableStateOf("${doc.title}_part1") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Split PDF Pages") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "Extract pages from \"${doc.title}.pdf\" (${doc.pageCount} pages total).",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                OutlinedTextField(
                    value = rangeSpec,
                    onValueChange = { rangeSpec = it },
                    label = { Text("Page Range (e.g. 1-2 or 1, 3)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = titleDraft,
                    onValueChange = { titleDraft = it },
                    label = { Text("New PDF Filename") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                enabled = rangeSpec.isNotBlank() && titleDraft.isNotBlank(),
                onClick = { onConfirm(rangeSpec.trim(), titleDraft.trim()) }
            ) {
                Text("Extract PDF")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
