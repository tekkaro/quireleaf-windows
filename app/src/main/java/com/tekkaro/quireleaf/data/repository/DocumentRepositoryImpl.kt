package com.tekkaro.quireleaf.data.repository

import com.tekkaro.quireleaf.core.storage.ScopedStorageManager
import com.tekkaro.quireleaf.data.local.db.DocumentDao
import com.tekkaro.quireleaf.data.local.entity.PdfDocumentEntity
import com.tekkaro.quireleaf.domain.model.DocumentFolder
import com.tekkaro.quireleaf.domain.model.DocumentItem
import com.tekkaro.quireleaf.domain.repository.DocumentRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext
import java.io.File

class DocumentRepositoryImpl(
    private val dao: DocumentDao,
    private val storageManager: ScopedStorageManager
) : DocumentRepository {

    override fun observeDocuments(): Flow<List<DocumentItem>> =
        dao.observeActiveDocuments().map { list -> list.map { it.toDomain() } }

    override suspend fun getDocumentById(id: Long): DocumentItem? =
        dao.getById(id)?.toDomain()

    override suspend fun saveGeneratedPdf(
        title: String,
        pdfFile: File,
        pageCount: Int,
        pageSizeLabel: String,
        folder: DocumentFolder,
        isEncrypted: Boolean
    ): Long = withContext(Dispatchers.IO) {
        val pdfDirPath = storageManager.pdfDirectory.canonicalPath
        val alreadyInPdfDir = pdfFile.exists() && pdfFile.parentFile?.canonicalPath == pdfDirPath
        val targetFile = if (alreadyInPdfDir) {
            pdfFile
        } else {
            storageManager.createPdfFile(title).also { dest ->
                pdfFile.copyTo(dest, overwrite = true)
            }
        }
        val now = System.currentTimeMillis()
        dao.insert(
            PdfDocumentEntity(
                title = title,
                folderName = folder.name,
                filePath = targetFile.absolutePath,
                pageCount = pageCount,
                fileSizeBytes = targetFile.length(),
                pageSizeLabel = pageSizeLabel,
                isEncrypted = isEncrypted,
                createdAtEpochMs = now,
                updatedAtEpochMs = now
            )
        )
    }

    override suspend fun renameDocument(id: Long, newTitle: String, folder: DocumentFolder) {
        dao.updateTitleAndFolder(id, newTitle, folder.name, System.currentTimeMillis())
    }

    override suspend fun deleteDocument(item: DocumentItem) {
        dao.setDeleted(item.id, deleted = true, updatedAt = System.currentTimeMillis())
    }

    override suspend fun restoreDocument(item: DocumentItem) {
        dao.setDeleted(item.id, deleted = false, updatedAt = System.currentTimeMillis())
    }
}
