package com.tekkaro.quireleaf.ui.preview

import android.app.Activity
import android.content.Intent
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.DocumentScanner
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tekkaro.quireleaf.core.ads.LocalAdMobManager
import com.tekkaro.quireleaf.core.ui.components.QuireLeafTopBar

@Composable
fun PreviewScreen(
    onBack: () -> Unit,
    onDoneToHome: () -> Unit,
    viewModel: PreviewViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val activity = context as? Activity
    val adMobManager = LocalAdMobManager.current
    val doc = state.document
    var titleDraft by remember(doc?.title) { mutableStateOf(doc?.title ?: "") }

    Scaffold(
        topBar = {
            QuireLeafTopBar(
                title = "PDF Preview & Export",
                canNavigateBack = true,
                onNavigateBack = onBack
            )
        }
    ) { innerPadding ->
        Column(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(16.dp)
        ) {
            if (doc != null) {
                OutlinedTextField(
                    value = titleDraft,
                    onValueChange = { titleDraft = it },
                    label = { Text("Filename") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                val sizeKb = (doc.fileSizeBytes / 1024L).coerceAtLeast(1L)
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    if (doc.isEncrypted) {
                        Icon(
                            Icons.Outlined.Lock,
                            contentDescription = "Locked",
                            tint = MaterialTheme.colorScheme.primary
                        )
                    }
                    Text(
                        text = "${doc.pageCount} pages · ${sizeKb} KB · ${doc.pageSizeLabel} · ${doc.folder.label}",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            if (state.isRenderingPages || state.isRunningOcr) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            }

            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
            ) {
                if (doc?.isEncrypted == true) {
                    item {
                        Card {
                            Text(
                                text = "This PDF is password-encrypted (RC4-128). Use Share or Save Copy to open it with your PDF reader.",
                                style = MaterialTheme.typography.bodyMedium,
                                modifier = Modifier.padding(16.dp)
                            )
                        }
                    }
                } else {
                    itemsIndexed(state.renderedPages) { idx, bmp ->
                        val imageBmp = remember(bmp) { bmp.asImageBitmap() }
                        Card(
                            colors = CardDefaults.cardColors(
                                containerColor = MaterialTheme.colorScheme.surface
                            )
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                Image(
                                    bitmap = imageBmp,
                                    contentDescription = "PDF Page ${idx + 1}",
                                    contentScale = ContentScale.FillWidth,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Spacer(Modifier.height(8.dp))
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    OutlinedButton(
                                        onClick = { viewModel.extractOcrForPage(idx) },
                                        enabled = !state.isRunningOcr
                                    ) {
                                        Icon(Icons.Outlined.DocumentScanner, contentDescription = null)
                                        Text("  Extract OCR")
                                    }
                                    Text(
                                        text = "Page ${idx + 1} / ${state.renderedPages.size}",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }

                                if (state.ocrPageIndex == idx && state.ocrText.isNotBlank()) {
                                    Spacer(Modifier.height(8.dp))
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text("On-Device OCR Result", style = MaterialTheme.typography.labelMedium)
                                        TextButton(onClick = {
                                            clipboard.setText(AnnotatedString(state.ocrText))
                                        }) {
                                            Icon(Icons.Outlined.ContentCopy, contentDescription = null)
                                            Text("  Copy")
                                        }
                                    }
                                    Text(
                                        text = state.ocrText,
                                        style = MaterialTheme.typography.bodySmall,
                                        modifier = Modifier.padding(top = 4.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = {
                        if (activity != null && adMobManager != null) {
                            adMobManager.showRewardedAdForExport(
                                activity = activity,
                                onRewardEarned = viewModel::exportToDownloads
                            )
                        } else {
                            viewModel.exportToDownloads()
                        }
                    },
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Outlined.Download, contentDescription = null)
                    Text(if (state.exportedToDownloads) "  Saved" else "  Save Copy")
                }
                Button(
                    onClick = {
                        val shareAction = {
                            runCatching {
                                viewModel.createShareIntent()?.let { intent ->
                                    context.startActivity(Intent.createChooser(intent, "Share PDF"))
                                }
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
                    },
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Outlined.Share, contentDescription = null)
                    Text("  Share PDF")
                }
            }

            Button(
                onClick = {
                    if (titleDraft.isNotBlank() && titleDraft != doc?.title) {
                        viewModel.renameDocument(titleDraft.trim())
                    }
                    onDoneToHome()
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Done")
            }
        }
    }
}
