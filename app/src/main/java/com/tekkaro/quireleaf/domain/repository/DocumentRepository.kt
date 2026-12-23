package com.tekkaro.quireleaf.domain.repository

import com.tekkaro.quireleaf.domain.model.DocumentFolder
import com.tekkaro.quireleaf.domain.model.DocumentItem
import kotlinx.coroutines.flow.Flow
import java.io.File

interface DocumentRepository {
    fun observeDocuments(): Flow<List<DocumentItem>>
    suspend fun getDocumentById(id: Long): DocumentItem?
    suspend fun saveGeneratedPdf(
        title: String,
        pdfFile: File,
        pageCount: Int,
        pageSizeLabel: String,
        folder: DocumentFolder = DocumentFolder.OFFICE,
        isEncrypted: Boolean = false
    ): Long
    suspend fun renameDocument(
        id: Long,
        newTitle: String,
        folder: DocumentFolder = DocumentFolder.OFFICE
    )
    suspend fun deleteDocument(item: DocumentItem)
    suspend fun restoreDocument(item: DocumentItem)
}
