package com.tekkaro.quireleaf.core.ui.components

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.tekkaro.quireleaf.domain.model.DocumentFolder

@Composable
fun RenameDocumentDialog(
    currentTitle: String,
    currentFolder: DocumentFolder = DocumentFolder.OFFICE,
    onDismiss: () -> Unit,
    onConfirm: (String, DocumentFolder) -> Unit
) {
    var draft by remember(currentTitle) { mutableStateOf(currentTitle) }
    var folderDraft by remember(currentFolder) { mutableStateOf(currentFolder) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Rename & Organize PDF") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = draft,
                    onValueChange = { draft = it },
                    singleLine = true,
                    label = { Text("Filename") },
                    modifier = Modifier.fillMaxWidth()
                )
                Text("Folder Tag", style = MaterialTheme.typography.labelMedium)
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.horizontalScroll(rememberScrollState())
                ) {
                    DocumentFolder.entries.forEach { folder ->
                        FilterChip(
                            selected = folderDraft == folder,
                            onClick = { folderDraft = folder },
                            label = { Text(folder.label) }
                        )
                    }
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = { onConfirm(draft.trim(), folderDraft) },
                enabled = draft.trim().isNotEmpty()
            ) { Text("Save") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

@Composable
fun ConfirmDeleteDialog(
    documentTitle: String,
    onDismiss: () -> Unit,
    onConfirm: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Delete document?") },
        text = { Text("\"$documentTitle\" will be removed from your local library.") },
        confirmButton = {
            TextButton(onClick = onConfirm) { Text("Delete") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
