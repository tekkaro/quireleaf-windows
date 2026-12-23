package com.tekkaro.quireleaf.ui.crop

import android.graphics.PointF
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tekkaro.quireleaf.core.ui.components.QuireLeafTopBar

@Composable
fun CropScreen(
    onBack: () -> Unit,
    onProceedToFilter: () -> Unit,
    viewModel: CropViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val currentQuad by rememberUpdatedState(state.quad)
    val primaryColor = MaterialTheme.colorScheme.primary
    val imageBitmap = remember(state.previewBitmap) {
        state.previewBitmap?.asImageBitmap()
    }
    var activeCorner by remember(state.selectedIndex) { mutableIntStateOf(-1) }

    Scaffold(
        topBar = {
            QuireLeafTopBar(
                title = "Crop & Perspective",
                canNavigateBack = true,
                onNavigateBack = onBack
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(16.dp)
        ) {
            if (state.isProcessing) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            }

            if (state.pageCount > 1) {
                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.padding(bottom = 8.dp)
                ) {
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
                    .background(Color(0xFF0F172A), shape = MaterialTheme.shapes.medium)
                    .padding(12.dp)
            ) {
                val aspect = if (imageBitmap != null && imageBitmap.height > 0) {
                    imageBitmap.width.toFloat() / imageBitmap.height.toFloat()
                } else {
                    0.75f
                }

                BoxWithConstraints(
                    modifier = Modifier
                        .aspectRatio(aspect, matchHeightConstraintsFirst = false)
                        .fillMaxSize()
                        .pointerInput(state.selectedIndex) {
                            detectDragGestures(
                                onDragStart = { startOffset ->
                                    val w = size.width.coerceAtLeast(1).toFloat()
                                    val h = size.height.coerceAtLeast(1).toFloat()
                                    val px = startOffset.x / w
                                    val py = startOffset.y / h
                                    val q = currentQuad
                                    val corners = listOf(q.topLeft, q.topRight, q.bottomRight, q.bottomLeft)
                                    activeCorner = corners.indices.minByOrNull { idx ->
                                        val dx = corners[idx].x - px
                                        val dy = corners[idx].y - py
                                        dx * dx + dy * dy
                                    } ?: 0
                                },
                                onDragEnd = { activeCorner = -1 },
                                onDragCancel = { activeCorner = -1 },
                                onDrag = { change, dragAmount ->
                                    change.consume()
                                    val nx = dragAmount.x / size.width.coerceAtLeast(1)
                                    val ny = dragAmount.y / size.height.coerceAtLeast(1)
                                    val q = currentQuad
                                    val updated = when (activeCorner) {
                                        0 -> q.copy(topLeft = PointF((q.topLeft.x + nx).coerceIn(0f, 1f), (q.topLeft.y + ny).coerceIn(0f, 1f)))
                                        1 -> q.copy(topRight = PointF((q.topRight.x + nx).coerceIn(0f, 1f), (q.topRight.y + ny).coerceIn(0f, 1f)))
                                        2 -> q.copy(bottomRight = PointF((q.bottomRight.x + nx).coerceIn(0f, 1f), (q.bottomRight.y + ny).coerceIn(0f, 1f)))
                                        else -> q.copy(bottomLeft = PointF((q.bottomLeft.x + nx).coerceIn(0f, 1f), (q.bottomLeft.y + ny).coerceIn(0f, 1f)))
                                    }
                                    viewModel.updateQuad(updated)
                                }
                            )
                        }
                ) {
                    if (imageBitmap != null) {
                        Image(
                            bitmap = imageBitmap,
                            contentDescription = "Page to crop",
                            contentScale = ContentScale.FillBounds,
                            modifier = Modifier.fillMaxSize()
                        )
                    }

                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val q = state.quad
                        val tl = Offset(q.topLeft.x * size.width, q.topLeft.y * size.height)
                        val tr = Offset(q.topRight.x * size.width, q.topRight.y * size.height)
                        val br = Offset(q.bottomRight.x * size.width, q.bottomRight.y * size.height)
                        val bl = Offset(q.bottomLeft.x * size.width, q.bottomLeft.y * size.height)

                        val path = Path().apply {
                            moveTo(tl.x, tl.y)
                            lineTo(tr.x, tr.y)
                            lineTo(br.x, br.y)
                            lineTo(bl.x, bl.y)
                            close()
                        }
                        drawPath(path, color = primaryColor, style = Stroke(width = 3.dp.toPx()))
                        listOf(tl, tr, br, bl).forEach { corner ->
                            drawCircle(color = Color.White, radius = 11.dp.toPx(), center = corner)
                            drawCircle(color = primaryColor, radius = 8.dp.toPx(), center = corner)
                        }
                    }
                }
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp)
            ) {
                OutlinedButton(
                    onClick = viewModel::autoDetectCurrentPage,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Auto")
                }
                OutlinedButton(
                    onClick = viewModel::resetFullFrame,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Full")
                }
                Button(
                    onClick = onProceedToFilter,
                    enabled = state.pageCount > 0,
                    modifier = Modifier.weight(1.4f)
                ) {
                    Text("Apply & Filter")
                }
            }
        }
    }
}
