package com.tekkaro.quireleaf.ui.capture

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.PointF
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tekkaro.quireleaf.core.storage.SafDocumentHelper
import com.tekkaro.quireleaf.core.storage.ScopedStorageManager
import com.tekkaro.quireleaf.domain.model.DocumentFilter
import com.tekkaro.quireleaf.domain.model.DocumentFolder
import com.tekkaro.quireleaf.domain.model.DocumentQuad
import com.tekkaro.quireleaf.domain.model.PageSizePreset
import com.tekkaro.quireleaf.domain.model.ScanPage
import com.tekkaro.quireleaf.imaging.EdgeDetector
import com.tekkaro.quireleaf.imaging.IdCardComposer
import com.tekkaro.quireleaf.pdf.PdfMerger
import com.tekkaro.quireleaf.ui.session.ScanSessionStore
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.UUID
import javax.inject.Inject

data class CaptureUiState(
    val pageCount: Int = 0,
    val isImporting: Boolean = false,
    val idFrontFile: File? = null,
    val idBackFile: File? = null,
    val errorMessage: String? = null
)

@HiltViewModel
class CaptureViewModel @Inject constructor(
    private val sessionStore: ScanSessionStore,
    private val storageManager: ScopedStorageManager,
    private val safHelper: SafDocumentHelper,
    private val edgeDetector: EdgeDetector,
    private val pdfMerger: PdfMerger,
    private val idCardComposer: IdCardComposer
) : ViewModel() {

    private val isImportingFlow = MutableStateFlow(false)
    private val idFrontFlow = MutableStateFlow<File?>(null)
    private val idBackFlow = MutableStateFlow<File?>(null)
    private val errorFlow = MutableStateFlow<String?>(null)

    val uiState: StateFlow<CaptureUiState> = combine(
        sessionStore.pages,
        isImportingFlow,
        idFrontFlow,
        idBackFlow,
        errorFlow
    ) { pages, importing, idFront, idBack, error ->
        CaptureUiState(
            pageCount = pages.size,
            isImporting = importing,
            idFrontFile = idFront,
            idBackFile = idBack,
            errorMessage = error
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), CaptureUiState())

    fun createCameraOutputFile(): File = storageManager.createScanTempFile("cam")

    fun getCameraCaptureUri(file: File): Uri = storageManager.createCameraCaptureUri(file)

    fun dismissError() {
        errorFlow.value = null
    }

    fun onPhotoCaptured(file: File, onReady: () -> Unit) {
        viewModelScope.launch {
            isImportingFlow.value = true
            errorFlow.value = null
            try {
                val page = withContext(Dispatchers.IO) {
                    if (!file.exists() || file.length() == 0L) return@withContext null
                    val bitmap = decodeSampledBitmap(file.absolutePath, 1600) ?: return@withContext null
                    val quad = try {
                        edgeDetector.detectQuad(bitmap)
                    } finally {
                        bitmap.recycle()
                    }
                    ScanPage(
                        id = UUID.randomUUID().toString(),
                        sourceFile = file,
                        quad = quad
                    )
                }
                if (page != null) {
                    sessionStore.addPages(listOf(page))
                    onReady()
                } else {
                    file.delete()
                }
            } finally {
                isImportingFlow.value = false
            }
        }
    }

    fun onImportUris(uris: List<Uri>, onImagesReady: () -> Unit, onPdfReady: () -> Unit) {
        if (uris.isEmpty()) return
        viewModelScope.launch {
            isImportingFlow.value = true
            errorFlow.value = null
            try {
                var importedFromPdf = false
                val newPages = withContext(Dispatchers.IO) {
                    val collected = mutableListOf<ScanPage>()
                    for (uri in uris) {
                        val dest = storageManager.createScanTempFile("saf", "bin")
                        if (!safHelper.copyUriToAppFile(uri, dest)) {
                            dest.delete()
                            continue
                        }
                        if (isPdfFile(dest)) {
                            val rendered = runCatching { pdfMerger.renderPdfPages(dest) }.getOrNull()
                            dest.delete()
                            if (rendered.isNullOrEmpty()) {
                                errorFlow.value = "Could not open PDF (password-protected external PDFs cannot be imported)."
                                continue
                            }
                            importedFromPdf = true
                            rendered.forEachIndexed { idx, bmp ->
                                val pageFile = storageManager.createScanTempFile("pdf_$idx")
                                pageFile.outputStream().use {
                                    bmp.compress(Bitmap.CompressFormat.JPEG, 92, it)
                                }
                                bmp.recycle()
                                collected.add(
                                    ScanPage(
                                        id = UUID.randomUUID().toString(),
                                        sourceFile = pageFile,
                                        quad = fullFrameQuad(),
                                        filter = DocumentFilter.ORIGINAL
                                    )
                                )
                            }
                        } else {
                            val bitmap = decodeSampledBitmap(dest.absolutePath, 1600)
                            if (bitmap == null) {
                                dest.delete()
                                continue
                            }
                            val quad = try {
                                edgeDetector.detectQuad(bitmap)
                            } finally {
                                bitmap.recycle()
                            }
                            collected.add(
                                ScanPage(
                                    id = UUID.randomUUID().toString(),
                                    sourceFile = dest,
                                    quad = quad
                                )
                            )
                        }
                    }
                    collected
                }

                if (newPages.isNotEmpty()) {
                    sessionStore.addPages(newPages)
                    if (importedFromPdf && newPages.all { it.filter == DocumentFilter.ORIGINAL }) {
                        onPdfReady()
                    } else {
                        onImagesReady()
                    }
                } else if (errorFlow.value == null) {
                    errorFlow.value = "No valid images or PDFs could be imported."
                }
            } finally {
                isImportingFlow.value = false
            }
        }
    }

    fun onPickIdCardSide(isFront: Boolean, uri: Uri) {
        viewModelScope.launch {
            errorFlow.value = null
            val saved = withContext(Dispatchers.IO) {
                val dest = storageManager.createScanTempFile(if (isFront) "id_front" else "id_back")
                if (!safHelper.copyUriToAppFile(uri, dest)) {
                    dest.delete()
                    return@withContext null
                }
                val probe = BitmapFactory.decodeFile(dest.absolutePath)
                if (probe == null) {
                    dest.delete()
                    return@withContext null
                }
                probe.recycle()
                dest
            }
            if (saved == null) {
                errorFlow.value = "Please select a valid image file for the ID card."
                return@launch
            }
            if (isFront) idFrontFlow.value = saved else idBackFlow.value = saved
        }
    }

    fun composeIdCardSheet(onReady: () -> Unit) {
        val frontFile = idFrontFlow.value ?: return
        val backFile = idBackFlow.value ?: return
        viewModelScope.launch {
            isImportingFlow.value = true
            errorFlow.value = null
            try {
                val sheetFile = withContext(Dispatchers.IO) {
                    val frontBmp = decodeSampledBitmap(frontFile.absolutePath, 2000) ?: return@withContext null
                    val backBmp = decodeSampledBitmap(backFile.absolutePath, 2000)
                    if (backBmp == null) {
                        frontBmp.recycle()
                        return@withContext null
                    }
                    val sheet = try {
                        idCardComposer.composeA4Sheet(frontBmp, backBmp, includeCutGuide = true)
                    } finally {
                        frontBmp.recycle()
                        backBmp.recycle()
                    }
                    val out = storageManager.createScanTempFile("id_a4")
                    out.outputStream().use {
                        sheet.compress(Bitmap.CompressFormat.JPEG, 94, it)
                    }
                    sheet.recycle()
                    out
                }
                if (sheetFile != null) {
                    sessionStore.addPages(
                        newPages = listOf(
                            ScanPage(
                                id = UUID.randomUUID().toString(),
                                sourceFile = sheetFile,
                                quad = fullFrameQuad(),
                                filter = DocumentFilter.ORIGINAL
                            )
                        ),
                        suggestedFolder = DocumentFolder.ID_KYC,
                        suggestedPageSize = PageSizePreset.A4
                    )
                    idFrontFlow.value = null
                    idBackFlow.value = null
                    onReady()
                } else {
                    errorFlow.value = "Could not compose 2-in-1 ID card sheet."
                }
            } finally {
                isImportingFlow.value = false
            }
        }
    }

    private fun isPdfFile(file: File): Boolean {
        if (!file.exists() || file.length() < 5) return false
        val header = ByteArray(5)
        file.inputStream().use { stream ->
            if (stream.read(header) < 5) return false
        }
        return header[0] == '%'.code.toByte() &&
            header[1] == 'P'.code.toByte() &&
            header[2] == 'D'.code.toByte() &&
            header[3] == 'F'.code.toByte() &&
            header[4] == '-'.code.toByte()
    }

    private fun decodeSampledBitmap(path: String, maxDimPx: Int): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, bounds)
        val maxDim = maxOf(bounds.outWidth, bounds.outHeight)
        if (maxDim <= 0) return null
        var sample = 1
        while (maxDim / sample > maxDimPx) {
            sample *= 2
        }
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        return runCatching { BitmapFactory.decodeFile(path, opts) }.getOrNull()
    }

    private fun fullFrameQuad(): DocumentQuad = DocumentQuad(
        topLeft = PointF(0f, 0f),
        topRight = PointF(1f, 0f),
        bottomRight = PointF(1f, 1f),
        bottomLeft = PointF(0f, 1f)
    )
}
