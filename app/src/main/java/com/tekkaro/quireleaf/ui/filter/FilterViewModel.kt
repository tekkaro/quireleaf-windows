package com.tekkaro.quireleaf.ui.filter

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tekkaro.quireleaf.core.storage.ScopedStorageManager
import com.tekkaro.quireleaf.domain.model.DocumentFilter
import com.tekkaro.quireleaf.domain.model.PageSignature
import com.tekkaro.quireleaf.domain.model.PageStamp
import com.tekkaro.quireleaf.domain.model.ScanPage
import com.tekkaro.quireleaf.domain.model.StampColor
import com.tekkaro.quireleaf.imaging.DocumentFilterEngine
import com.tekkaro.quireleaf.imaging.PerspectiveWarper
import com.tekkaro.quireleaf.imaging.SignatureStampRenderer
import com.tekkaro.quireleaf.ui.session.ScanSessionStore
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import javax.inject.Inject
import kotlin.math.max
import kotlin.math.roundToInt

data class FilterUiState(
    val pageCount: Int = 0,
    val selectedIndex: Int = 0,
    val selectedFilter: DocumentFilter = DocumentFilter.HIGH_CONTRAST,
    val rotationDegrees: Int = 0,
    val hasSignature: Boolean = false,
    val activeStamp: PageStamp? = null,
    val previewBitmap: Bitmap? = null,
    val isRendering: Boolean = false
)

@HiltViewModel
class FilterViewModel @Inject constructor(
    private val sessionStore: ScanSessionStore,
    private val storageManager: ScopedStorageManager,
    private val warper: PerspectiveWarper,
    private val filterEngine: DocumentFilterEngine,
    private val signatureStampRenderer: SignatureStampRenderer
) : ViewModel() {

    private val previewBitmapFlow = MutableStateFlow<Bitmap?>(null)
    private val isRenderingFlow = MutableStateFlow(false)
    private var renderKey: String? = null
    private var renderJob: Job? = null

    val uiState: StateFlow<FilterUiState> = combine(
        sessionStore.pages,
        sessionStore.selectedIndex,
        previewBitmapFlow,
        isRenderingFlow
    ) { pages, idx, preview, rendering ->
        val active = pages.getOrNull(idx)
        if (active != null) {
            val key = buildRenderKey(active)
            if (key != renderKey) {
                renderKey = key
                scheduleRenderPreview(active)
            }
        }
        FilterUiState(
            pageCount = pages.size,
            selectedIndex = idx,
            selectedFilter = active?.filter ?: DocumentFilter.HIGH_CONTRAST,
            rotationDegrees = active?.rotationDegrees ?: 0,
            hasSignature = active?.signature != null,
            activeStamp = active?.stamp,
            previewBitmap = preview,
            isRendering = rendering
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), FilterUiState())

    private fun buildRenderKey(page: ScanPage): String =
        "${page.id}_${page.filter}_${page.rotationDegrees}_${page.quad}_${page.signature}_${page.stamp}"

    private fun scheduleRenderPreview(page: ScanPage) {
        renderJob?.cancel()
        renderJob = viewModelScope.launch {
            isRenderingFlow.value = true
            try {
                val bmp = withContext(Dispatchers.Default) {
                    if (!page.sourceFile.exists()) return@withContext null
                    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                    BitmapFactory.decodeFile(page.sourceFile.absolutePath, bounds)
                    val maxDim = max(bounds.outWidth, bounds.outHeight).coerceAtLeast(1)
                    val sample = if (maxDim > 1200) (maxDim / 1200f).roundToInt().coerceAtLeast(1) else 1
                    val opts = BitmapFactory.Options().apply { inSampleSize = sample }
                    val raw = BitmapFactory.decodeFile(page.sourceFile.absolutePath, opts)
                        ?: return@withContext null
                    val warped = warper.warpAndRotate(raw, page.quad, page.rotationDegrees)
                    raw.recycle()
                    val filtered = filterEngine.applyFilter(warped, page.filter)
                    warped.recycle()
                    val annotated = signatureStampRenderer.renderOverlays(filtered, page.signature, page.stamp)
                    if (annotated !== filtered) filtered.recycle()
                    annotated
                }
                previewBitmapFlow.value = bmp
            } finally {
                isRenderingFlow.value = false
            }
        }
    }

    fun selectPage(index: Int) {
        sessionStore.selectIndex(index)
    }

    fun selectFilter(filter: DocumentFilter) {
        sessionStore.updateSelectedPage { it.copy(filter = filter) }
    }

    fun rotate90() {
        sessionStore.updateSelectedPage {
            it.copy(rotationDegrees = (it.rotationDegrees + 90) % 360)
        }
    }

    fun saveSignatureBitmap(signatureBitmap: Bitmap) {
        viewModelScope.launch {
            val file = withContext(Dispatchers.IO) {
                val target = storageManager.createSignatureFile()
                target.outputStream().use {
                    signatureBitmap.compress(Bitmap.CompressFormat.PNG, 100, it)
                }
                target
            }
            sessionStore.updateSelectedPage {
                it.copy(signature = PageSignature(signatureFile = file))
            }
        }
    }

    fun clearSignature() {
        sessionStore.updateSelectedPage { it.copy(signature = null) }
    }

    fun setStamp(text: String, color: StampColor, diagonalWatermark: Boolean) {
        val clean = text.trim()
        sessionStore.updateSelectedPage {
            it.copy(
                stamp = if (clean.isEmpty()) null else PageStamp(
                    text = clean,
                    color = color,
                    diagonalWatermark = diagonalWatermark
                )
            )
        }
    }

    fun reset() {
        sessionStore.updateSelectedPage {
            it.copy(
                filter = DocumentFilter.ORIGINAL,
                rotationDegrees = 0,
                signature = null,
                stamp = null
            )
        }
    }

    override fun onCleared() {
        super.onCleared()
        previewBitmapFlow.value?.let { if (!it.isRecycled) it.recycle() }
        previewBitmapFlow.value = null
    }
}
