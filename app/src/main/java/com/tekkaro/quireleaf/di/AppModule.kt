package com.tekkaro.quireleaf.di

import android.content.Context
import androidx.room.Room
import com.tekkaro.quireleaf.core.storage.SafDocumentHelper
import com.tekkaro.quireleaf.core.storage.ScopedStorageManager
import com.tekkaro.quireleaf.data.local.db.DocumentDao
import com.tekkaro.quireleaf.data.local.db.QuireLeafDatabase
import com.tekkaro.quireleaf.data.local.preferences.UserPreferencesStore
import com.tekkaro.quireleaf.data.repository.DocumentRepositoryImpl
import com.tekkaro.quireleaf.domain.repository.DocumentRepository
import com.tekkaro.quireleaf.imaging.DocumentFilterEngine
import com.tekkaro.quireleaf.imaging.EdgeDetector
import com.tekkaro.quireleaf.imaging.IdCardComposer
import com.tekkaro.quireleaf.imaging.PerspectiveWarper
import com.tekkaro.quireleaf.imaging.SignatureStampRenderer
import com.tekkaro.quireleaf.ocr.OnDeviceOcrEngine
import com.tekkaro.quireleaf.pdf.PdfCompressor
import com.tekkaro.quireleaf.pdf.PdfGenerator
import com.tekkaro.quireleaf.pdf.PdfMerger
import com.tekkaro.quireleaf.pdf.PdfSecurityEngine
import com.tekkaro.quireleaf.pdf.PdfSplitter
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModule {

    @Provides
    @Singleton
    fun provideDatabase(@ApplicationContext context: Context): QuireLeafDatabase =
        Room.databaseBuilder(
            context,
            QuireLeafDatabase::class.java,
            "quireleaf.db"
        ).fallbackToDestructiveMigration().build()

    @Provides
    fun provideDocumentDao(database: QuireLeafDatabase): DocumentDao = database.documentDao()

    @Provides
    @Singleton
    fun provideUserPreferencesStore(@ApplicationContext context: Context): UserPreferencesStore =
        UserPreferencesStore(context)

    @Provides
    @Singleton
    fun provideScopedStorageManager(@ApplicationContext context: Context): ScopedStorageManager =
        ScopedStorageManager(context)

    @Provides
    @Singleton
    fun provideSafDocumentHelper(@ApplicationContext context: Context): SafDocumentHelper =
        SafDocumentHelper(context)

    @Provides
    @Singleton
    fun provideDocumentRepository(
        dao: DocumentDao,
        storageManager: ScopedStorageManager
    ): DocumentRepository = DocumentRepositoryImpl(dao, storageManager)

    @Provides
    @Singleton
    fun provideEdgeDetector(): EdgeDetector = EdgeDetector()

    @Provides
    @Singleton
    fun providePerspectiveWarper(): PerspectiveWarper = PerspectiveWarper()

    @Provides
    @Singleton
    fun provideDocumentFilterEngine(): DocumentFilterEngine = DocumentFilterEngine()

    @Provides
    @Singleton
    fun provideSignatureStampRenderer(): SignatureStampRenderer = SignatureStampRenderer()

    @Provides
    @Singleton
    fun provideIdCardComposer(): IdCardComposer = IdCardComposer()

    @Provides
    @Singleton
    fun providePdfCompressor(): PdfCompressor = PdfCompressor()

    @Provides
    @Singleton
    fun providePdfSecurityEngine(): PdfSecurityEngine = PdfSecurityEngine()

    @Provides
    @Singleton
    fun providePdfGenerator(
        compressor: PdfCompressor,
        securityEngine: PdfSecurityEngine
    ): PdfGenerator = PdfGenerator(compressor, securityEngine)

    @Provides
    @Singleton
    fun providePdfMerger(): PdfMerger = PdfMerger()

    @Provides
    @Singleton
    fun providePdfSplitter(generator: PdfGenerator): PdfSplitter = PdfSplitter(generator)

    @Provides
    @Singleton
    fun provideOnDeviceOcrEngine(): OnDeviceOcrEngine = OnDeviceOcrEngine()
}
