package com.tekkaro.quireleaf.pdf

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import com.tekkaro.quireleaf.domain.model.PdfExportConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

/**
 * Extracts selected 0-based page indices from an existing PDF into a standalone PDF offline.
 */
class PdfSplitter(private val generator: PdfGenerator) {

    suspend fun splitPages(
        sourcePdf: File,
        zeroBasedIndices: List<Int>,
        outputFile: File,
        config: PdfExportConfig,
        renderWidthPx: Int = 1600
    ): File = withContext(Dispatchers.IO) {
        val selectedBitmaps = mutableListOf<Bitmap>()
        val descriptor = ParcelFileDescriptor.open(sourcePdf, ParcelFileDescriptor.MODE_READ_ONLY)
        val renderer = PdfRenderer(descriptor)
        try {
            val validIndices = zeroBasedIndices
                .filter { it in 0 until renderer.pageCount }
                .distinct()
                .sorted()

            for (index in validIndices) {
                renderer.openPage(index).use { page ->
                    val ratio = page.height.toFloat() / page.width.coerceAtLeast(1)
                    val outW = renderWidthPx
                    val outH = (outW * ratio).toInt().coerceAtLeast(1)
                    val bmp = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
                    bmp.eraseColor(Color.WHITE)
                    page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                    selectedBitmaps.add(bmp)
                }
            }
        } finally {
            renderer.close()
            descriptor.close()
        }

        try {
            generator.generatePdf(selectedBitmaps, outputFile, config)
        } finally {
            selectedBitmaps.forEach { if (!it.isRecycled) it.recycle() }
        }
    }
}
