package com.tekkaro.quireleaf.ui.capture

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Badge
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.PhotoLibrary
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tekkaro.quireleaf.core.permissions.PermissionHandler
import com.tekkaro.quireleaf.core.ui.components.QuireLeafTopBar
import java.io.File

@Composable
fun CaptureScreen(
    onBack: () -> Unit,
    onPagesCaptured: () -> Unit,
    onProceedToBuilder: () -> Unit,
    viewModel: CaptureViewModel = hiltViewModel()
) {
    val context = LocalContext.current
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var cameraGranted by remember {
        mutableStateOf(PermissionHandler.hasCameraPermission(context))
    }
    var pendingCameraFile by remember { mutableStateOf<File?>(null) }

    val takePictureLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.TakePicture()
    ) { success ->
        val capturedFile = pendingCameraFile
        pendingCameraFile = null
        if (success && capturedFile != null) {
            viewModel.onPhotoCaptured(capturedFile, onPagesCaptured)
        } else {
            capturedFile?.delete()
        }
    }

    val launchCameraCapture = {
        runCatching {
            val file = viewModel.createCameraOutputFile()
            pendingCameraFile = file
            val uri = viewModel.getCameraCaptureUri(file)
            takePictureLauncher.launch(uri)
        }.onFailure {
            pendingCameraFile?.delete()
            pendingCameraFile = null
        }
        Unit
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        cameraGranted = granted
        if (granted) {
            launchCameraCapture()
        }
    }

    val galleryLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.PickMultipleVisualMedia()
    ) { uris ->
        viewModel.onImportUris(
            uris = uris,
            onImagesReady = onPagesCaptured,
            onPdfReady = onProceedToBuilder
        )
    }

    val safDocumentLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        viewModel.onImportUris(
            uris = uris,
            onImagesReady = onPagesCaptured,
            onPdfReady = onProceedToBuilder
        )
    }

    val idFrontLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) viewModel.onPickIdCardSide(isFront = true, uri = uri)
    }

    val idBackLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) viewModel.onPickIdCardSide(isFront = false, uri = uri)
    }

    Scaffold(
        topBar = {
            QuireLeafTopBar(
                title = "Capture & Import",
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
                .padding(20.dp)
        ) {
            if (state.isImporting) {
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

            Text(
                text = "Scan or import documents offline",
                style = MaterialTheme.typography.titleMedium
            )
            Text(
                text = "All camera captures, Photo Picker imports, and SAF PDFs stay local on your device.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            Spacer(Modifier.height(4.dp))

            Button(
                onClick = {
                    if (!cameraGranted) {
                        permissionLauncher.launch(PermissionHandler.CAMERA_PERMISSION)
                    } else {
                        launchCameraCapture()
                    }
                },
                enabled = !state.isImporting,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp)
            ) {
                Icon(Icons.Outlined.CameraAlt, contentDescription = null)
                Text(
                    if (cameraGranted) "  Capture Page with Camera" else "  Allow Camera & Capture",
                    style = MaterialTheme.typography.titleMedium
                )
            }

            OutlinedButton(
                onClick = {
                    runCatching {
                        galleryLauncher.launch(
                            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                        )
                    }
                },
                enabled = !state.isImporting,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp)
            ) {
                Icon(Icons.Outlined.PhotoLibrary, contentDescription = null)
                Text("  Import from Gallery")
            }

            OutlinedButton(
                onClick = {
                    runCatching {
                        safDocumentLauncher.launch(arrayOf("image/*", "application/pdf"))
                    }
                },
                enabled = !state.isImporting,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp)
            ) {
                Icon(Icons.Outlined.FolderOpen, contentDescription = null)
                Text("  Import Image or PDF (SAF)")
            }

            HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))

            // 2-in-1 ID Card A4 Sheet Composer
            Card(
                colors = CardDefaults.cardColors(
                    containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f)
                )
            ) {
                Column(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.padding(16.dp)
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(
                            Icons.Outlined.Badge,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary
                        )
                        Column {
                            Text(
                                text = "2-in-1 ID Card A4 Sheet",
                                style = MaterialTheme.typography.titleSmall
                            )
                            Text(
                                text = "Place Front & Back ID photos on a single printable A4 page.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        OutlinedButton(
                            onClick = {
                                idFrontLauncher.launch(
                                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                )
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(if (state.idFrontFile != null) "Front Ready" else "Front Side")
                        }
                        OutlinedButton(
                            onClick = {
                                idBackLauncher.launch(
                                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                )
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(if (state.idBackFile != null) "Back Ready" else "Back Side")
                        }
                    }

                    Button(
                        onClick = { viewModel.composeIdCardSheet(onPagesCaptured) },
                        enabled = state.idFrontFile != null && state.idBackFile != null && !state.isImporting,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Combine on A4 Sheet")
                    }
                }
            }

            if (state.pageCount > 0) {
                OutlinedButton(
                    onClick = onPagesCaptured,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Text("Continue with ${state.pageCount} Page(s) ->")
                }
            }
        }
    }
}
