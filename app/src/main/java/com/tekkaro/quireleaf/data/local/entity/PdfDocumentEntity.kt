package com.tekkaro.quireleaf.data.local.entity

import androidx.room.Entity
import androidx.room.PrimaryKey
import com.tekkaro.quireleaf.domain.model.DocumentFolder
import com.tekkaro.quireleaf.domain.model.DocumentItem

@Entity(tableName = "pdf_documents")
data class PdfDocumentEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0L,
    val title: String,
    val folderName: String = DocumentFolder.OFFICE.name,
    val filePath: String,
    val pageCount: Int,
    val fileSizeBytes: Long,
    val pageSizeLabel: String,
    val isEncrypted: Boolean = false,
    val createdAtEpochMs: Long,
    val updatedAtEpochMs: Long,
    val isDeleted: Boolean = false
) {
    fun toDomain(): DocumentItem = DocumentItem(
        id = id,
        title = title,
        folder = runCatching { DocumentFolder.valueOf(folderName) }
            .getOrDefault(DocumentFolder.OFFICE),
        filePath = filePath,
        pageCount = pageCount,
        fileSizeBytes = fileSizeBytes,
        pageSizeLabel = pageSizeLabel,
        isEncrypted = isEncrypted,
        createdAtEpochMs = createdAtEpochMs,
        updatedAtEpochMs = updatedAtEpochMs
    )
}
