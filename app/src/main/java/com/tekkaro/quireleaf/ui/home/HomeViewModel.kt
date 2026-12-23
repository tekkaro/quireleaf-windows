package com.tekkaro.quireleaf.ui.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tekkaro.quireleaf.core.storage.ScopedStorageManager
import com.tekkaro.quireleaf.domain.model.DocumentFolder
import com.tekkaro.quireleaf.domain.model.DocumentItem
import com.tekkaro.quireleaf.domain.model.PdfExportConfig
import com.tekkaro.quireleaf.domain.model.SortOption
import com.tekkaro.quireleaf.domain.repository.DocumentRepository
import com.tekkaro.quireleaf.pdf.PdfSplitter
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.io.File
import javax.inject.Inject

data class HomeUiState(
    val documents: List<DocumentItem> = emptyList(),
    val searchQuery: String = "",
    val selectedFolder: DocumentFolder? = null,
    val sortOption: SortOption = SortOption.DATE_DESC,
    val lastDeleted: DocumentItem? = null,
    val statusMessage: String? = null
)

@HiltViewModel
class HomeViewModel @Inject constructor(
    private val repository: DocumentRepository,
    private val storageManager: ScopedStorageManager,
    private val pdfSplitter: PdfSplitter
) : ViewModel() {

    private val queryFlow = MutableStateFlow("")
    private val folderFlow = MutableStateFlow<DocumentFolder?>(null)
    private val sortFlow = MutableStateFlow(SortOption.DATE_DESC)
    private val lastDeletedFlow = MutableStateFlow<DocumentItem?>(null)
    private val statusFlow = MutableStateFlow<String?>(null)

    val uiState: StateFlow<HomeUiState> = combine(
        repository.observeDocuments(),
        queryFlow,
        folderFlow,
        sortFlow,
        combine(lastDeletedFlow, statusFlow) { del, status -> del to status }
    ) { docs, query, folder, sort, (lastDeleted, status) ->
        val filtered = docs.filter { doc ->
            val matchesFolder = folder == null || doc.folder == folder
            val matchesQuery = query.isBlank() || doc.title.contains(query, ignoreCase = true)
            matchesFolder && matchesQuery
        }
        val sorted = when (sort) {
            SortOption.DATE_DESC -> filtered.sortedByDescending { it.updatedAtEpochMs }
            SortOption.NAME_ASC -> filtered.sortedBy { it.title.lowercase() }
            SortOption.SIZE_DESC -> filtered.sortedByDescending { it.fileSizeBytes }
        }
        HomeUiState(
            documents = sorted,
            searchQuery = query,
            selectedFolder = folder,
            sortOption = sort,
            lastDeleted = lastDeleted,
            statusMessage = status
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), HomeUiState())

    fun onSearchChange(query: String) {
        queryFlow.value = query
    }

    fun onFolderChange(folder: DocumentFolder?) {
        folderFlow.value = folder
    }

    fun onSortChange(option: SortOption) {
        sortFlow.value = option
    }

    fun clearStatusMessage() {
        statusFlow.value = null
    }

    fun renameDocument(item: DocumentItem, newTitle: String, folder: DocumentFolder) {
        viewModelScope.launch {
            repository.renameDocument(item.id, newTitle, folder)
        }
    }

    fun splitDocument(item: DocumentItem, rangeSpec: String, outputTitle: String) {
        if (item.isEncrypted) return
        val indices = parsePageRange(rangeSpec, item.pageCount)
        if (indices.isEmpty()) {
            statusFlow.value = "Enter valid pages between 1 and ${item.pageCount}."
            return
        }
        val cleanTitle = outputTitle.trim().ifBlank { "${item.title}_split" }
        viewModelScope.launch {
            runCatching {
                val target = storageManager.createPdfFile(cleanTitle)
                pdfSplitter.splitPages(
                    sourcePdf = File(item.filePath),
                    zeroBasedIndices = indices,
                    outputFile = target,
                    config = PdfExportConfig(title = cleanTitle, folder = item.folder)
                )
                repository.saveGeneratedPdf(
                    title = cleanTitle,
                    pdfFile = target,
                    pageCount = indices.size,
                    pageSizeLabel = item.pageSizeLabel,
                    folder = item.folder,
                    isEncrypted = false
                )
            }.onSuccess {
                statusFlow.value = "Extracted ${indices.size} page(s) to \"$cleanTitle.pdf\"."
            }.onFailure {
                statusFlow.value = "Could not split \"${item.title}.pdf\"."
            }
        }
    }

    fun deleteDocument(item: DocumentItem) {
        viewModelScope.launch {
            repository.deleteDocument(item)
            lastDeletedFlow.value = item
        }
    }

    fun undoLastDelete() {
        val item = lastDeletedFlow.value ?: return
        viewModelScope.launch {
            repository.restoreDocument(item)
            lastDeletedFlow.value = null
        }
    }

    fun buildShareIntent(item: DocumentItem) =
        storageManager.createShareIntent(File(item.filePath), item.title)

    private fun parsePageRange(spec: String, maxPages: Int): List<Int> {
        val chosen = sortedSetOf<Int>()
        spec.split(',').map { it.trim() }.filter { it.isNotEmpty() }.forEach { part ->
            if (part.contains('-')) {
                val bounds = part.split('-', limit = 2).map { it.trim().toIntOrNull() }
                val start = bounds.getOrNull(0)
                val end = bounds.getOrNull(1)
                if (start != null && end != null) {
                    val lo = minOf(start, end).coerceIn(1, maxPages)
                    val hi = maxOf(start, end).coerceIn(1, maxPages)
                    for (p in lo..hi) chosen.add(p - 1)
                }
            } else {
                part.toIntOrNull()?.takeIf { it in 1..maxPages }?.let { chosen.add(it - 1) }
            }
        }
        return chosen.toList()
    }
}
