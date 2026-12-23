package com.tekkaro.quireleaf.data.local.db

import androidx.room.Database
import androidx.room.RoomDatabase
import com.tekkaro.quireleaf.data.local.entity.PdfDocumentEntity

@Database(
    entities = [PdfDocumentEntity::class],
    version = 2,
    exportSchema = false
)
abstract class QuireLeafDatabase : RoomDatabase() {
    abstract fun documentDao(): DocumentDao
}
