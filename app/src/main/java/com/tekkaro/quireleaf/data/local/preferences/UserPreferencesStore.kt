package com.tekkaro.quireleaf.data.local.preferences

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.tekkaro.quireleaf.domain.model.CompressionLevel
import com.tekkaro.quireleaf.domain.model.DocumentFilter
import com.tekkaro.quireleaf.domain.model.PageSizePreset
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "quireleaf_prefs")

data class UserPreferences(
    val defaultPageSize: PageSizePreset = PageSizePreset.A4,
    val defaultCompression: CompressionLevel = CompressionLevel.BALANCED,
    val defaultFilter: DocumentFilter = DocumentFilter.HIGH_CONTRAST
)

class UserPreferencesStore(private val context: Context) {

    private object Keys {
        val PAGE_SIZE = stringPreferencesKey("default_page_size")
        val COMPRESSION = stringPreferencesKey("default_compression")
        val FILTER = stringPreferencesKey("default_filter")
    }

    val preferencesFlow: Flow<UserPreferences> = context.dataStore.data.map { prefs ->
        UserPreferences(
            defaultPageSize = prefs[Keys.PAGE_SIZE]?.let { runCatching { PageSizePreset.valueOf(it) }.getOrNull() }
                ?: PageSizePreset.A4,
            defaultCompression = prefs[Keys.COMPRESSION]?.let { runCatching { CompressionLevel.valueOf(it) }.getOrNull() }
                ?: CompressionLevel.BALANCED,
            defaultFilter = prefs[Keys.FILTER]?.let { runCatching { DocumentFilter.valueOf(it) }.getOrNull() }
                ?: DocumentFilter.HIGH_CONTRAST
        )
    }

    suspend fun setDefaultPageSize(preset: PageSizePreset) {
        context.dataStore.edit { it[Keys.PAGE_SIZE] = preset.name }
    }

    suspend fun setDefaultCompression(level: CompressionLevel) {
        context.dataStore.edit { it[Keys.COMPRESSION] = level.name }
    }

    suspend fun setDefaultFilter(filter: DocumentFilter) {
        context.dataStore.edit { it[Keys.FILTER] = filter.name }
    }
}
