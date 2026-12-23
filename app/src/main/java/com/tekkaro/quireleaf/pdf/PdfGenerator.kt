package com.tekkaro.quireleaf.pdf

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Rect
import android.graphics.pdf.PdfDocument
import com.tekkaro.quireleaf.domain.model.PageSizePreset
import com.tekkaro.quireleaf.domain.model.PdfExportConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Generates compliant multi-page PDF documents completely offline via Android's native PdfDocument API,
 * with optional RC4-128 password protection via PdfSecurityEngine.
 */
class PdfGenerator(
    private val compressor: PdfCompressor,
    private val securityEngine: PdfSecurityEngine = PdfSecurityEngine()
) {

    suspend fun generatePdf(
        pages: List<Bitmap>,
        outputFile: File,
        config: PdfExportConfig
    ): File = withContext(Dispatchers.IO) {
        val document = PdfDocument()
        try {
            pages.forEachIndexed { index, rawBitmap ->
                val compressed = compressor.compressBitmap(rawBitmap, config.compression)
                val (pageW, pageH) = resolveDimensions(compressed, config.pageSize)
                val pageInfo = PdfDocument.PageInfo.Builder(pageW, pageH, index + 1).create()
                val page = document.startPage(pageInfo)

                val canvas = page.canvas
                canvas.drawColor(Color.WHITE)

                val margin = config.margins.marginPt
                val availW = (pageW - margin * 2).coerceAtLeast(1)
                val availH = (pageH - margin * 2).coerceAtLeast(1)
                val scale = min(availW.toFloat() / compressed.width, availH.toFloat() / compressed.height)

                val drawW = (compressed.width * scale).roundToInt()
                val drawH = (compressed.height * scale).roundToInt()
                val left = margin + (availW - drawW) / 2
                val top = margin + (availH - drawH) / 2

                canvas.drawBitmap(
                    compressed,
                    null,
                    Rect(left, top, left + drawW, top + drawH),
                    null
                )
                document.finishPage(page)
                compressed.recycle()
            }

            FileOutputStream(outputFile).use { stream ->
                document.writeTo(stream)
            }
        } finally {
            document.close()
        }

        if (config.password.isNotBlank()) {
            securityEngine.encryptPdfFile(outputFile, config.password)
        }
        outputFile
    }

    private fun resolveDimensions(bitmap: Bitmap, preset: PageSizePreset): Pair<Int, Int> {
        return when (preset) {
            PageSizePreset.A4, PageSizePreset.LETTER -> {
                if (bitmap.width > bitmap.height) preset.heightPt to preset.widthPt
                else preset.widthPt to preset.heightPt
            }
            PageSizePreset.AUTO -> {
                val maxW = 595
                val scale = maxW.toFloat() / bitmap.width.coerceAtLeast(1)
                maxW to (bitmap.height * scale).roundToInt().coerceAtLeast(100)
            }
        }
    }
}
