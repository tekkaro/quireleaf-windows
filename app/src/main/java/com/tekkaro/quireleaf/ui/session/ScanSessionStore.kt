package com.tekkaro.quireleaf.ui.session

import com.tekkaro.quireleaf.domain.model.DocumentFolder
import com.tekkaro.quireleaf.domain.model.DocumentQuad
import com.tekkaro.quireleaf.domain.model.PageSizePreset
import com.tekkaro.quireleaf.domain.model.ScanPage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Shared Hilt-scoped scan workflow session bridging Capture -> Crop -> Filter -> Builder.
 */
@Singleton
class ScanSessionStore @Inject constructor() {

    private val _pages = MutableStateFlow<List<ScanPage>>(emptyList())
    val pages: StateFlow<List<ScanPage>> = _pages.asStateFlow()

    private val _selectedIndex = MutableStateFlow(0)
    val selectedIndex: StateFlow<Int> = _selectedIndex.asStateFlow()

    private val _suggestedFolder = MutableStateFlow<DocumentFolder?>(null)
    val suggestedFolder: StateFlow<DocumentFolder?> = _suggestedFolder.asStateFlow()

    private val _suggestedPageSize = MutableStateFlow<PageSizePreset?>(null)
    val suggestedPageSize: StateFlow<PageSizePreset?> = _suggestedPageSize.asStateFlow()

    fun addPages(
        newPages: List<ScanPage>,
        suggestedFolder: DocumentFolder? = null,
        suggestedPageSize: PageSizePreset? = null
    ) {
        if (newPages.isEmpty()) return
        val firstNewIndex = _pages.value.size
        _pages.update { it + newPages }
        _selectedIndex.value = firstNewIndex
        if (suggestedFolder != null) _suggestedFolder.value = suggestedFolder
        if (suggestedPageSize != null) _suggestedPageSize.value = suggestedPageSize
    }

    fun selectIndex(index: Int) {
        val count = _pages.value.size
        if (count == 0) {
            _selectedIndex.value = 0
            return
        }
        _selectedIndex.value = index.coerceIn(0, count - 1)
    }

    fun updateSelectedPage(transform: (ScanPage) -> ScanPage) {
        val idx = _selectedIndex.value
        _pages.update { current ->
            if (idx !in current.indices) current
            else current.mapIndexed { i, page -> if (i == idx) transform(page) else page }
        }
    }

    fun updateSelectedQuad(quad: DocumentQuad) {
        updateSelectedPage { it.copy(quad = quad, processedFile = null) }
    }

    fun movePage(fromIndex: Int, toIndex: Int) {
        _pages.update { current ->
            if (fromIndex !in current.indices || toIndex !in current.indices) return@update current
            val mutable = current.toMutableList()
            val item = mutable.removeAt(fromIndex)
            mutable.add(toIndex, item)
            mutable
        }
    }

    fun removePage(id: String) {
        _pages.update { current ->
            val filtered = current.filterNot { it.id == id }
            _selectedIndex.value = if (filtered.isEmpty()) 0 else _selectedIndex.value.coerceIn(0, filtered.lastIndex)
            filtered
        }
    }

    fun clearSession() {
        _pages.value = emptyList()
        _selectedIndex.value = 0
        _suggestedFolder.value = null
        _suggestedPageSize.value = null
    }
}
