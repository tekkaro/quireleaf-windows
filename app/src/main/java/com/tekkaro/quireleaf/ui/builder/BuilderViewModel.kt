package com.tekkaro.quireleaf.ui.builder

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.PointF
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tekkaro.quireleaf.core.storage.ScopedStorageManager
import com.tekkaro.quireleaf.data.local.preferences.UserPreferencesStore
import com.tekkaro.quireleaf.domain.model.CompressionLevel
import com.tekkaro.quireleaf.domain.model.DocumentFilter
import com.tekkaro.quireleaf.domain.model.DocumentFolder
import com.tekkaro.quireleaf.domain.model.DocumentItem
import com.tekkaro.quireleaf.domain.model.DocumentQuad
import com.tekkaro.quireleaf.domain.model.MarginPreset
import com.tekkaro.quireleaf.domain.model.PageSizePreset
import com.tekkaro.quireleaf.domain.model.PdfExportConfig
import com.tekkaro.quireleaf.domain.model.ScanPage
import com.tekkaro.quireleaf.domain.repository.DocumentRepository
import com.tekkaro.quireleaf.imaging.DocumentFilterEngine
import com.tekkaro.quireleaf.imaging.PerspectiveWarper
import com.tekkaro.quireleaf.imaging.SignatureStampRenderer
import com.tekkaro.quireleaf.pdf.PdfGenerator
import com.tekkaro.quireleaf.pdf.PdfMerger
import com.tekkaro.quireleaf.ui.session.ScanSessionStore
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.UUID
import javax.inject.Inject

data class BuilderUiState(
    val pages: List<ScanPage> = emptyList(),
    val savedDocuments: List<DocumentItem> = emptyList(),
    val config: PdfExportConfig = PdfExportConfig(),
    val isBuilding: Boolean = false,
    val errorMessage: String? = null
)

@HiltViewModel
class BuilderViewModel @Inject constructor(
    private val sessionStore: ScanSessionStore,
    private val preferencesStore: UserPreferencesStore,
    private val storageManager: ScopedStorageManager,
    private val repository: DocumentRepository,
    private val warper: PerspectiveWarper,
    private val filterEngine: DocumentFilterEngine,
    private val signatureStampRenderer: SignatureStampRenderer,
    private val pdfGenerator: PdfGenerator,
    private val pdfMerger: PdfMerger
) : ViewModel() {

    private val configFlow = MutableStateFlow(PdfExportConfig())
    private val isBuildingFlow = MutableStateFlow(false)
    private val errorFlow = MutableStateFlow<String?>(null)

    val uiState: StateFlow<BuilderUiState> = combine(
        sessionStore.pages,
        repository.observeDocuments(),
        configFlow,
        isBuildingFlow,
        errorFlow
    ) { pages, docs, cfg, building, error ->
        BuilderUiState(
            pages = pages,
            savedDocuments = docs.filter { !it.isEncrypted },
            config = cfg,
            isBuilding = building,
            errorMessage = error
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), BuilderUiState())

    init {
        viewModelScope.launch {
            val prefs = preferencesStore.preferencesFlow.first()
            configFlow.value = configFlow.value.copy(
                folder = sessionStore.suggestedFolder.value ?: DocumentFolder.OFFICE,
                pageSize = sessionStore.suggestedPageSize.value ?: prefs.defaultPageSize,
                compression = prefs.defaultCompression
            )
        }
    }

    fun movePage(fromIndex: Int, toIndex: Int) {
        sessionStore.movePage(fromIndex, toIndex)
    }

    fun removePage(id: String) {
        sessionStore.removePage(id)
    }

    fun updateTitle(title: String) {
        configFlow.value = configFlow.value.copy(title = title)
    }

    fun updatePageSize(preset: PageSizePreset) {
        configFlow.value = configFlow.value.copy(pageSize = preset)
    }

    fun updateMargins(margins: MarginPreset) {
        configFlow.value = configFlow.value.copy(margins = margins)
    }

    fun updateCompression(level: CompressionLevel) {
        configFlow.value = configFlow.value.copy(compression = level)
    }

    fun updateFolder(folder: DocumentFolder) {
        configFlow.value = configFlow.value.copy(folder = folder)
    }

    fun updatePassword(password: String?) {
        configFlow.value = configFlow.value.copy(password = password.orEmpty())
    }

    fun mergeSavedDocument(doc: DocumentItem) {
        if (doc.isEncrypted) return
        viewModelScope.launch {
            errorFlow.value = null
            runCatching {
                val appended = withContext(Dispatchers.IO) {
                    val rendered = pdfMerger.renderPdfPages(File(doc.filePath))
                    rendered.mapIndexed { idx, bitmap ->
                        val out = storageManager.createScanTempFile("merge_$idx")
                        out.outputStream().use {
                            bitmap.compress(Bitmap.CompressFormat.JPEG, 92, it)
                        }
                        bitmap.recycle()
                        ScanPage(
                            id = UUID.randomUUID().toString(),
                            sourceFile = out,
                            quad = DocumentQuad(
                                topLeft = PointF(0f, 0f),
                                topRight = PointF(1f, 0f),
                                bottomRight = PointF(1f, 1f),
                                bottomLeft = PointF(0f, 1f)
                            ),
                            filter = DocumentFilter.ORIGINAL
                        )
                    }
                }
                sessionStore.addPages(appended)
            }.onFailure {
                errorFlow.value = "Could not merge \"${doc.title}\"."
            }
        }
    }

    fun buildPdf(onExported: (Long) -> Unit) {
        val pages = sessionStore.pages.value
        if (pages.isEmpty()) return
        viewModelScope.launch {
            isBuildingFlow.value = true
            errorFlow.value = null
            try {
                val cfg = configFlow.value
                val safeTitle = cfg.title.trim().ifBlank { "QuireLeaf_Scan" }
                val bitmaps = withContext(Dispatchers.Default) {
                    pages.mapNotNull { page ->
                        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                        BitmapFactory.decodeFile(page.sourceFile.absolutePath, bounds)
                        val maxDim = maxOf(bounds.outWidth, bounds.outHeight)
                        if (maxDim <= 0) return@mapNotNull null
                        var sample = 1
                        while (maxDim / sample > 2400) {
                            sample *= 2
                        }
                        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
                        val raw = BitmapFactory.decodeFile(page.sourceFile.absolutePath, opts)
                            ?: return@mapNotNull null
                        val warped = warper.warpAndRotate(raw, page.quad, page.rotationDegrees)
                        raw.recycle()
                        val filtered = filterEngine.applyFilter(warped, page.filter)
                        warped.recycle()
                        val annotated = signatureStampRenderer.renderOverlays(
                            filtered,
                            page.signature,
                            page.stamp
                        )
                        if (annotated !== filtered) filtered.recycle()
                        annotated
                    }
                }
                if (bitmaps.isEmpty()) {
                    errorFlow.value = "No valid pages could be processed."
                    return@launch
                }

                val target = storageManager.createPdfFile(safeTitle)
                try {
                    pdfGenerator.generatePdf(bitmaps, target, cfg.copy(title = safeTitle))
                } finally {
                    bitmaps.forEach { if (!it.isRecycled) it.recycle() }
                }

                val docId = repository.saveGeneratedPdf(
                    title = safeTitle,
                    pdfFile = target,
                    pageCount = bitmaps.size,
                    pageSizeLabel = cfg.pageSize.label,
                    folder = cfg.folder,
                    isEncrypted = cfg.password.isNotBlank()
                )
                sessionStore.clearSession()
                onExported(docId)
            } catch (_: Exception) {
                errorFlow.value = "Unable to generate PDF. Please check pages and try again."
            } finally {
                isBuildingFlow.value = false
            }
        }
    }
}
