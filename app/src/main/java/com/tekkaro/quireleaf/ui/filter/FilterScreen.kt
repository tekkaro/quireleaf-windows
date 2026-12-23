package com.tekkaro.quireleaf.ui.filter

import android.graphics.Bitmap
import android.graphics.Canvas as AndroidCanvas
import android.graphics.Paint as AndroidPaint
import android.graphics.Path as AndroidPath
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Approval
import androidx.compose.material.icons.outlined.Draw
import androidx.compose.material.icons.outlined.RotateRight
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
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
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tekkaro.quireleaf.core.ui.components.QuireLeafTopBar
import com.tekkaro.quireleaf.domain.model.DocumentFilter
import com.tekkaro.quireleaf.domain.model.StampColor

@Composable
fun FilterScreen(
    onBack: () -> Unit,
    onProceedToBuilder: () -> Unit,
    viewModel: FilterViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val previewImage = remember(state.previewBitmap) {
        state.previewBitmap?.asImageBitmap()
    }

    var showSignatureDialog by remember { mutableStateOf(false) }
    var showStampDialog by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            QuireLeafTopBar(
                title = "Enhance, Sign & Stamp",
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
            if (state.isRendering) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            }

            if (state.pageCount > 1) {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(state.pageCount) { idx ->
                        FilterChip(
                            selected = state.selectedIndex == idx,
                            onClick = { viewModel.selectPage(idx) },
                            label = { Text("Page ${idx + 1}") }
                        )
                    }
                }
            }

            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .background(Color(0xFFE2E8F0), shape = MaterialTheme.shapes.medium)
                    .padding(10.dp)
            ) {
                if (previewImage != null) {
                    Image(
                        bitmap = previewImage,
                        contentDescription = "Filtered document preview",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.fillMaxSize()
                    )
                } else {
                    Text(
                        text = "Preparing document preview...",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.horizontalScroll(rememberScrollState())
            ) {
                DocumentFilter.entries.forEach { filter ->
                    FilterChip(
                        selected = state.selectedFilter == filter,
                        onClick = { viewModel.selectFilter(filter) },
                        label = { Text(filter.label) }
                    )
                }
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                OutlinedButton(
                    onClick = { showSignatureDialog = true },
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Outlined.Draw, contentDescription = null)
                    Text(if (state.hasSignature) "  Signed" else "  Sign")
                }
                OutlinedButton(
                    onClick = { showStampDialog = true },
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Outlined.Approval, contentDescription = null)
                    Text(if (state.activeStamp != null) "  Stamped" else "  Stamp")
                }
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                OutlinedButton(onClick = viewModel::rotate90, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Outlined.RotateRight, contentDescription = null)
                    Text(" ${state.rotationDegrees}°")
                }
                OutlinedButton(onClick = viewModel::reset, modifier = Modifier.weight(1f)) {
                    Text("Reset")
                }
                Button(
                    onClick = onProceedToBuilder,
                    enabled = state.pageCount > 0,
                    modifier = Modifier.weight(1.4f)
                ) {
                    Text("PDF Builder")
                }
            }
        }
    }

    if (showSignatureDialog) {
        SignaturePadDialog(
            hasExisting = state.hasSignature,
            onClearExisting = {
                viewModel.clearSignature()
                showSignatureDialog = false
            },
            onDismiss = { showSignatureDialog = false },
            onSave = { bmp ->
                viewModel.saveSignatureBitmap(bmp)
                showSignatureDialog = false
            }
        )
    }

    if (showStampDialog) {
        StampWatermarkDialog(
            initialText = state.activeStamp?.text ?: "CONFIDENTIAL",
            initialColor = state.activeStamp?.color ?: StampColor.CRIMSON,
            initialDiagonal = state.activeStamp?.diagonalWatermark ?: false,
            onDismiss = { showStampDialog = false },
            onClear = {
                viewModel.setStamp("", StampColor.CRIMSON, false)
                showStampDialog = false
            },
            onApply = { text, color, diagonal ->
                viewModel.setStamp(text, color, diagonal)
                showStampDialog = false
            }
        )
    }
}

@Composable
private fun SignaturePadDialog(
    hasExisting: Boolean,
    onClearExisting: () -> Unit,
    onDismiss: () -> Unit,
    onSave: (Bitmap) -> Unit
) {
    val strokes = remember { mutableStateListOf<List<Offset>>() }
    var currentStroke by remember { mutableStateOf<List<Offset>>(emptyList()) }
    var canvasWidth by remember { mutableStateOf(600f) }
    var canvasHeight by remember { mutableStateOf(260f) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Draw Handwritten Signature") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "Sign inside the box below using your finger.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(180.dp)
                        .background(Color.White, shape = MaterialTheme.shapes.small)
                        .border(1.dp, Color(0xFFCBD5E1), shape = MaterialTheme.shapes.small)
                        .pointerInput(Unit) {
                            detectDragGestures(
                                onDragStart = { start ->
                                    canvasWidth = size.width.toFloat().coerceAtLeast(1f)
                                    canvasHeight = size.height.toFloat().coerceAtLeast(1f)
                                    currentStroke = listOf(start)
                                },
                                onDrag = { change, _ ->
                                    change.consume()
                                    currentStroke = currentStroke + change.position
                                },
                                onDragEnd = {
                                    if (currentStroke.isNotEmpty()) {
                                        strokes.add(currentStroke)
                                        currentStroke = emptyList()
                                    }
                                }
                            )
                        }
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val allStrokes = strokes + listOf(currentStroke)
                        allStrokes.forEach { pts ->
                            if (pts.size > 1) {
                                val path = Path().apply {
                                    moveTo(pts.first().x, pts.first().y)
                                    pts.drop(1).forEach { lineTo(it.x, it.y) }
                                }
                                drawPath(
                                    path = path,
                                    color = Color(0xFF0F172A),
                                    style = Stroke(width = 5f, cap = StrokeCap.Round, join = StrokeJoin.Round)
                                )
                            }
                        }
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = { strokes.clear() }) { Text("Clear Pad") }
                    if (hasExisting) {
                        TextButton(onClick = onClearExisting) { Text("Remove Signature") }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                enabled = strokes.isNotEmpty(),
                onClick = {
                    val outW = 600
                    val outH = 240
                    val bmp = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
                    val canvas = AndroidCanvas(bmp)
                    val paint = AndroidPaint(AndroidPaint.ANTI_ALIAS_FLAG).apply {
                        color = 0xFF0F172A.toInt()
                        style = AndroidPaint.Style.STROKE
                        strokeWidth = 7f
                        strokeCap = AndroidPaint.Cap.ROUND
                        strokeJoin = AndroidPaint.Join.ROUND
                    }
                    val sx = outW / canvasWidth
                    val sy = outH / canvasHeight
                    strokes.forEach { pts ->
                        if (pts.size > 1) {
                            val p = AndroidPath()
                            p.moveTo(pts.first().x * sx, pts.first().y * sy)
                            pts.drop(1).forEach { p.lineTo(it.x * sx, it.y * sy) }
                            canvas.drawPath(p, paint)
                        }
                    }
                    onSave(bmp)
                }
            ) {
                Text("Apply Signature")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

@Composable
private fun StampWatermarkDialog(
    initialText: String,
    initialColor: StampColor,
    initialDiagonal: Boolean,
    onDismiss: () -> Unit,
    onClear: () -> Unit,
    onApply: (String, StampColor, Boolean) -> Unit
) {
    var draftText by remember { mutableStateOf(initialText) }
    var selectedColor by remember { mutableStateOf(initialColor) }
    var diagonal by remember { mutableStateOf(initialDiagonal) }
    val presets = listOf("PAID", "APPROVED", "CONFIDENTIAL", "DRAFT")

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Stamp & Watermark") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.horizontalScroll(rememberScrollState())
                ) {
                    presets.forEach { preset ->
                        FilterChip(
                            selected = draftText.equals(preset, ignoreCase = true),
                            onClick = { draftText = preset },
                            label = { Text(preset) }
                        )
                    }
                }
                OutlinedTextField(
                    value = draftText,
                    onValueChange = { draftText = it },
                    singleLine = true,
                    label = { Text("Stamp Text") },
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StampColor.entries.forEach { c ->
                        FilterChip(
                            selected = selectedColor == c,
                            onClick = { selectedColor = c },
                            label = { Text(c.name.lowercase().replaceFirstChar { it.uppercase() }) }
                        )
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = diagonal, onCheckedChange = { diagonal = it })
                    Text("Diagonal Watermark", style = MaterialTheme.typography.bodyMedium)
                }
            }
        },
        confirmButton = {
            Button(
                enabled = draftText.isNotBlank(),
                onClick = { onApply(draftText.trim(), selectedColor, diagonal) }
            ) { Text("Apply") }
        },
        dismissButton = {
            Row {
                TextButton(onClick = onClear) { Text("Clear") }
                TextButton(onClick = onDismiss) { Text("Cancel") }
            }
        }
    )
}
