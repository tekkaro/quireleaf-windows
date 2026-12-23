package com.tekkaro.quireleaf.imaging

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import com.tekkaro.quireleaf.domain.model.DocumentFilter

/**
 * Offline document enhancement engine supporting Original, Crisp B&W (adaptive threshold),
 * High Contrast Document, and Grayscale filters.
 */
class DocumentFilterEngine {

    fun applyFilter(source: Bitmap, filter: DocumentFilter): Bitmap {
        return when (filter) {
            DocumentFilter.ORIGINAL -> source.copy(Bitmap.Config.ARGB_8888, false)
            DocumentFilter.GRAYSCALE -> applyColorMatrix(source, ColorMatrix().apply { setSaturation(0f) })
            DocumentFilter.HIGH_CONTRAST -> applyHighContrast(source)
            DocumentFilter.CRISP_BW -> applyAdaptiveThreshold(source)
        }
    }

    private fun applyColorMatrix(source: Bitmap, matrix: ColorMatrix): Bitmap {
        val out = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            colorFilter = ColorMatrixColorFilter(matrix)
        }
        canvas.drawBitmap(source, 0f, 0f, paint)
        return out
    }

    private fun applyHighContrast(source: Bitmap): Bitmap {
        val contrast = 1.48f
        val translate = (-0.5f * contrast + 0.5f) * 255f + 16f
        val matrix = ColorMatrix(
            floatArrayOf(
                contrast, 0f, 0f, 0f, translate,
                0f, contrast, 0f, 0f, translate,
                0f, 0f, contrast, 0f, translate,
                0f, 0f, 0f, 1f, 0f
            )
        )
        return applyColorMatrix(source, matrix)
    }

    private fun applyAdaptiveThreshold(source: Bitmap): Bitmap {
        val w = source.width
        val h = source.height
        val pixels = IntArray(w * h)
        source.getPixels(pixels, 0, w, 0, 0, w, h)

        val luma = IntArray(w * h)
        val integral = LongArray((w + 1) * (h + 1))

        for (y in 0 until h) {
            var rowSum = 0L
            for (x in 0 until w) {
                val c = pixels[y * w + x]
                val yVal = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000
                luma[y * w + x] = yVal
                rowSum += yVal
                integral[(y + 1) * (w + 1) + (x + 1)] = integral[y * (w + 1) + (x + 1)] + rowSum
            }
        }

        val radius = (minOf(w, h) / 28).coerceIn(8, 24)
        val bias = 12
        val outPixels = IntArray(w * h)

        for (y in 0 until h) {
            val y1 = (y - radius).coerceAtLeast(0)
            val y2 = (y + radius).coerceAtMost(h - 1)
            for (x in 0 until w) {
                val x1 = (x - radius).coerceAtLeast(0)
                val x2 = (x + radius).coerceAtMost(w - 1)
                val count = (x2 - x1 + 1) * (y2 - y1 + 1)
                val sum = integral[(y2 + 1) * (w + 1) + (x2 + 1)] -
                    integral[y1 * (w + 1) + (x2 + 1)] -
                    integral[(y2 + 1) * (w + 1) + x1] +
                    integral[y1 * (w + 1) + x1]
                val mean = (sum / count).toInt()
                outPixels[y * w + x] = if (luma[y * w + x] < mean - bias) Color.BLACK else Color.WHITE
            }
        }

        return Bitmap.createBitmap(outPixels, w, h, Bitmap.Config.ARGB_8888)
    }
}
