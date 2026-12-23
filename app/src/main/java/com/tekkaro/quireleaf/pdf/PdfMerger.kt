package com.tekkaro.quireleaf.pdf

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

/**
 * Extracts pages from existing PDFs via native PdfRenderer so they can be
 * reordered, filtered, and merged seamlessly with newly scanned pages.
 */
class PdfMerger {

    suspend fun renderPdfPages(pdfFile: File, renderWidthPx: Int = 1400): List<Bitmap> =
        withContext(Dispatchers.IO) {
            val bitmaps = mutableListOf<Bitmap>()
            val descriptor = ParcelFileDescriptor.open(pdfFile, ParcelFileDescriptor.MODE_READ_ONLY)
            val renderer = PdfRenderer(descriptor)
            try {
                for (i in 0 until renderer.pageCount) {
                    renderer.openPage(i).use { page ->
                        val ratio = page.height.toFloat() / page.width.coerceAtLeast(1)
                        val outW = renderWidthPx
                        val outH = (outW * ratio).toInt().coerceAtLeast(1)
                        val bitmap = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
                        bitmap.eraseColor(Color.WHITE)
                        page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        bitmaps.add(bitmap)
                    }
                }
            } finally {
                renderer.close()
                descriptor.close()
            }
            bitmaps
        }
}
