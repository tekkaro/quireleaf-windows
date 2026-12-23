package com.tekkaro.quireleaf.imaging

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.PointF
import com.tekkaro.quireleaf.domain.model.DocumentQuad
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * Offline Sobel gradient & luminance-contrast bounding quad detector.
 */
class EdgeDetector {

    fun detectQuad(bitmap: Bitmap): DocumentQuad {
        val targetW = 160
        val scale = targetW.toFloat() / bitmap.width.coerceAtLeast(1)
        val targetH = (bitmap.height * scale).toInt().coerceAtLeast(16)
        val scaled = Bitmap.createScaledBitmap(bitmap, targetW, targetH, true)

        val luma = IntArray(targetW * targetH)
        val pixels = IntArray(targetW * targetH)
        scaled.getPixels(pixels, 0, targetW, 0, 0, targetW, targetH)
        for (i in pixels.indices) {
            val c = pixels[i]
            luma[i] = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000
        }

        // Compute Sobel gradient magnitude on inner grid
        var minX = targetW
        var maxX = 0
        var minY = targetH
        var maxY = 0
        var strongCount = 0

        for (y in 2 until targetH - 2) {
            for (x in 2 until targetW - 2) {
                val gx = -luma[(y - 1) * targetW + (x - 1)] + luma[(y - 1) * targetW + (x + 1)] -
                    2 * luma[y * targetW + (x - 1)] + 2 * luma[y * targetW + (x + 1)] -
                    luma[(y + 1) * targetW + (x - 1)] + luma[(y + 1) * targetW + (x + 1)]
                val gy = -luma[(y - 1) * targetW + (x - 1)] - 2 * luma[(y - 1) * targetW + x] -
                    luma[(y - 1) * targetW + (x + 1)] +
                    luma[(y + 1) * targetW + (x - 1)] + 2 * luma[(y + 1) * targetW + x] +
                    luma[(y + 1) * targetW + (x + 1)]

                val mag = abs(gx) + abs(gy)
                if (mag > 140 && luma[y * targetW + x] > 120) {
                    minX = min(minX, x)
                    maxX = max(maxX, x)
                    minY = min(minY, y)
                    maxY = max(maxY, y)
                    strongCount++
                }
            }
        }

        if (scaled !== bitmap) scaled.recycle()

        if (strongCount < 25 || (maxX - minX) < targetW * 0.25f || (maxY - minY) < targetH * 0.25f) {
            return DocumentQuad()
        }

        val left = (minX.toFloat() / targetW).coerceIn(0.03f, 0.45f)
        val right = (maxX.toFloat() / targetW).coerceIn(0.55f, 0.97f)
        val top = (minY.toFloat() / targetH).coerceIn(0.03f, 0.45f)
        val bottom = (maxY.toFloat() / targetH).coerceIn(0.55f, 0.97f)

        return DocumentQuad(
            topLeft = PointF(left, top),
            topRight = PointF(right, top),
            bottomRight = PointF(right, bottom),
            bottomLeft = PointF(left, bottom)
        )
    }
}
