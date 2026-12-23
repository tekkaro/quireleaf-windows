package com.tekkaro.quireleaf.domain.model

enum class SortOption(val label: String) {
    DATE_DESC("Newest first"),
    NAME_ASC("Name A–Z"),
    SIZE_DESC("Largest first")
}

data class DocumentItem(
    val id: Long = 0L,
    val title: String,
    val folder: DocumentFolder = DocumentFolder.OFFICE,
    val filePath: String,
    val pageCount: Int,
    val fileSizeBytes: Long,
    val pageSizeLabel: String,
    val isEncrypted: Boolean = false,
    val createdAtEpochMs: Long,
    val updatedAtEpochMs: Long
)
