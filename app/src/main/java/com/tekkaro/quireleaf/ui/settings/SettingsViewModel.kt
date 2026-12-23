package com.tekkaro.quireleaf.ui.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tekkaro.quireleaf.core.storage.ScopedStorageManager
import com.tekkaro.quireleaf.data.local.preferences.UserPreferences
import com.tekkaro.quireleaf.data.local.preferences.UserPreferencesStore
import com.tekkaro.quireleaf.domain.model.CompressionLevel
import com.tekkaro.quireleaf.domain.model.PageSizePreset
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class SettingsViewModel @Inject constructor(
    private val preferencesStore: UserPreferencesStore,
    private val storageManager: ScopedStorageManager
) : ViewModel() {

    val preferences: StateFlow<UserPreferences> = preferencesStore.preferencesFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), UserPreferences())

    fun setDefaultPageSize(preset: PageSizePreset) {
        viewModelScope.launch { preferencesStore.setDefaultPageSize(preset) }
    }

    fun setDefaultCompression(level: CompressionLevel) {
        viewModelScope.launch { preferencesStore.setDefaultCompression(level) }
    }

    fun getLocalStorageKb(): Long = (storageManager.totalUsedBytes() / 1024L).coerceAtLeast(0L)
}
