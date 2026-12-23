package com.tekkaro.quireleaf.ui.crop

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.PointF
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tekkaro.quireleaf.domain.model.DocumentQuad
import com.tekkaro.quireleaf.imaging.EdgeDetector
import com.tekkaro.quireleaf.ui.session.ScanSessionStore
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import javax.inject.Inject
import kotlin.math.max
import kotlin.math.roundToInt

data class CropUiState(
    val pageCount: Int = 0,
    val selectedIndex: Int = 0,
    val quad: DocumentQuad = DocumentQuad(),
    val previewBitmap: Bitmap? = null,
    val isProcessing: Boolean = false
)

@HiltViewModel
class CropViewModel @Inject constructor(
    private val sessionStore: ScanSessionStore,
    private val edgeDetector: EdgeDetector
) : ViewModel() {

    private val previewBitmapFlow = MutableStateFlow<Bitmap?>(null)
    private val isProcessingFlow = MutableStateFlow(false)
    private var loadedPagePath: String? = null

    val uiState: StateFlow<CropUiState> = combine(
        sessionStore.pages,
        sessionStore.selectedIndex,
        previewBitmapFlow,
        isProcessingFlow
    ) { pages, idx, previewBmp, processing ->
        val active = pages.getOrNull(idx)
        if (active != null && active.sourceFile.absolutePath != loadedPagePath) {
            loadedPagePath = active.sourceFile.absolutePath
            loadPreviewBitmap(active.sourceFile)
        } else if (active == null && loadedPagePath != null) {
            loadedPagePath = null
            previewBitmapFlow.value = null
        }
        CropUiState(
            pageCount = pages.size,
            selectedIndex = idx,
            quad = active?.quad ?: DocumentQuad(),
            previewBitmap = previewBmp,
            isProcessing = processing
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), CropUiState())

    private fun loadPreviewBitmap(sourceFile: File) {
        viewModelScope.launch {
            val bmp = withContext(Dispatchers.IO) {
                if (!sourceFile.exists()) return@withContext null
                val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeFile(sourceFile.absolutePath, bounds)
                val maxDim = max(bounds.outWidth, bounds.outHeight).coerceAtLeast(1)
                val sampleSize = if (maxDim > 1400) (maxDim / 1400f).roundToInt().coerceAtLeast(1) else 1
                val opts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
                BitmapFactory.decodeFile(sourceFile.absolutePath, opts)
            }
            previewBitmapFlow.value = bmp
        }
    }

    fun selectPage(index: Int) {
        sessionStore.selectIndex(index)
    }

    fun updateQuad(quad: DocumentQuad) {
        sessionStore.updateSelectedQuad(quad)
    }

    fun autoDetectCurrentPage() {
        val active = sessionStore.pages.value.getOrNull(sessionStore.selectedIndex.value) ?: return
        viewModelScope.launch {
            isProcessingFlow.value = true
            try {
                val detected = withContext(Dispatchers.IO) {
                    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                    BitmapFactory.decodeFile(active.sourceFile.absolutePath, bounds)
                    val maxDim = max(bounds.outWidth, bounds.outHeight).coerceAtLeast(1)
                    val sampleSize = if (maxDim > 1400) (maxDim / 1400f).roundToInt().coerceAtLeast(1) else 1
                    val opts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
                    val bmp = BitmapFactory.decodeFile(active.sourceFile.absolutePath, opts) ?: return@withContext null
                    try {
                        edgeDetector.detectQuad(bmp)
                    } finally {
                        bmp.recycle()
                    }
                }
                if (detected != null) {
                    sessionStore.updateSelectedQuad(detected)
                }
            } finally {
                isProcessingFlow.value = false
            }
        }
    }

    fun resetFullFrame() {
        sessionStore.updateSelectedQuad(
            DocumentQuad(
                topLeft = PointF(0f, 0f),
                topRight = PointF(1f, 0f),
                bottomRight = PointF(1f, 1f),
                bottomLeft = PointF(0f, 1f)
            )
        )
    }

    override fun onCleared() {
        super.onCleared()
        previewBitmapFlow.value?.let { if (!it.isRecycled) it.recycle() }
        previewBitmapFlow.value = null
    }
}
