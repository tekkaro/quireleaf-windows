package com.tekkaro.quireleaf.ui.preview

import android.content.Intent
import android.graphics.Bitmap
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tekkaro.quireleaf.core.storage.ScopedStorageManager
import com.tekkaro.quireleaf.domain.model.DocumentItem
import com.tekkaro.quireleaf.domain.repository.DocumentRepository
import com.tekkaro.quireleaf.ocr.OnDeviceOcrEngine
import com.tekkaro.quireleaf.pdf.PdfMerger
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import java.io.File
import javax.inject.Inject

data class PreviewUiState(
    val document: DocumentItem? = null,
    val renderedPages: List<Bitmap> = emptyList(),
    val isRenderingPages: Boolean = false,
    val ocrPageIndex: Int? = null,
    val isRunningOcr: Boolean = false,
    val ocrText: String = "",
    val exportedToDownloads: Boolean = false
)

@HiltViewModel
class PreviewViewModel @Inject constructor(
    savedStateHandle: SavedStateHandle,
    private val repository: DocumentRepository,
    private val storageManager: ScopedStorageManager,
    private val pdfMerger: PdfMerger,
    private val ocrEngine: OnDeviceOcrEngine
) : ViewModel() {

    private val documentId: Long = savedStateHandle["documentId"] ?: 0L
    private val _uiState = MutableStateFlow(PreviewUiState())
    val uiState: StateFlow<PreviewUiState> = _uiState

    init {
        viewModelScope.launch {
            val doc = repository.getDocumentById(documentId)
            _uiState.value = PreviewUiState(document = doc, isRenderingPages = doc != null && !doc.isEncrypted)
            if (doc != null && !doc.isEncrypted) {
                val pages = runCatching {
                    pdfMerger.renderPdfPages(File(doc.filePath), renderWidthPx = 1000)
                }.getOrDefault(emptyList())
                _uiState.value = _uiState.value.copy(
                    renderedPages = pages,
                    isRenderingPages = false
                )
            }
        }
    }

    fun extractOcrForPage(pageIndex: Int) {
        val bmp = _uiState.value.renderedPages.getOrNull(pageIndex) ?: return
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(
                ocrPageIndex = pageIndex,
                isRunningOcr = true,
                ocrText = ""
            )
            val text = runCatching { ocrEngine.extractText(bmp) }
                .getOrElse { "Could not extract text offline on this page." }
                .ifBlank { "No readable text detected on this page." }
            _uiState.value = _uiState.value.copy(
                isRunningOcr = false,
                ocrText = text
            )
        }
    }

    fun renameDocument(newTitle: String) {
        val doc = _uiState.value.document ?: return
        viewModelScope.launch {
            repository.renameDocument(doc.id, newTitle, doc.folder)
            _uiState.value = _uiState.value.copy(document = doc.copy(title = newTitle))
        }
    }

    fun exportToDownloads() {
        val doc = _uiState.value.document ?: return
        viewModelScope.launch {
            val uri = storageManager.exportToDownloadsMediaStore(File(doc.filePath), doc.title)
            if (uri != null) {
                _uiState.value = _uiState.value.copy(exportedToDownloads = true)
            }
        }
    }

    fun createShareIntent(): Intent? {
        val doc = _uiState.value.document ?: return null
        return storageManager.createShareIntent(File(doc.filePath), doc.title)
    }

    override fun onCleared() {
        super.onCleared()
        _uiState.value.renderedPages.forEach { if (!it.isRecycled) it.recycle() }
    }
}
