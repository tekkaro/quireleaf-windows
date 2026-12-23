package com.tekkaro.quireleaf.data.local.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import com.tekkaro.quireleaf.data.local.entity.PdfDocumentEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface DocumentDao {

    @Query("SELECT * FROM pdf_documents WHERE isDeleted = 0 ORDER BY updatedAtEpochMs DESC")
    fun observeActiveDocuments(): Flow<List<PdfDocumentEntity>>

    @Query("SELECT * FROM pdf_documents WHERE id = :id LIMIT 1")
    suspend fun getById(id: Long): PdfDocumentEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(entity: PdfDocumentEntity): Long

    @Query("UPDATE pdf_documents SET title = :title, folderName = :folderName, updatedAtEpochMs = :updatedAt WHERE id = :id")
    suspend fun updateTitleAndFolder(id: Long, title: String, folderName: String, updatedAt: Long)

    @Query("UPDATE pdf_documents SET isDeleted = :deleted, updatedAtEpochMs = :updatedAt WHERE id = :id")
    suspend fun setDeleted(id: Long, deleted: Boolean, updatedAt: Long)

    @Query("DELETE FROM pdf_documents WHERE id = :id")
    suspend fun hardDelete(id: Long)
}
