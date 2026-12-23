package com.tekkaro.quireleaf.imaging

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import com.tekkaro.quireleaf.domain.model.DocumentQuad
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Performs 4-point perspective warp (deskew) using Android Matrix.setPolyToPoly
 * and applies optional 90-degree page rotations offline.
 */
class PerspectiveWarper {

    fun warpAndRotate(
        source: Bitmap,
        quad: DocumentQuad,
        rotationDegrees: Int = 0
    ): Bitmap {
        val w = source.width.toFloat()
        val h = source.height.toFloat()

        val src = floatArrayOf(
            quad.topLeft.x * w, quad.topLeft.y * h,
            quad.topRight.x * w, quad.topRight.y * h,
            quad.bottomRight.x * w, quad.bottomRight.y * h,
            quad.bottomLeft.x * w, quad.bottomLeft.y * h
        )

        val topWidth = hypot((src[2] - src[0]).toDouble(), (src[3] - src[1]).toDouble())
        val bottomWidth = hypot((src[4] - src[6]).toDouble(), (src[5] - src[7]).toDouble())
        val leftHeight = hypot((src[6] - src[0]).toDouble(), (src[7] - src[1]).toDouble())
        val rightHeight = hypot((src[4] - src[2]).toDouble(), (src[5] - src[3]).toDouble())

        val outW = max(topWidth, bottomWidth).roundToInt().coerceIn(64, 2800)
        val outH = max(leftHeight, rightHeight).roundToInt().coerceIn(64, 2800)

        val dst = floatArrayOf(
            0f, 0f,
            outW.toFloat(), 0f,
            outW.toFloat(), outH.toFloat(),
            0f, outH.toFloat()
        )

        val matrix = Matrix()
        val polyOk = matrix.setPolyToPoly(src, 0, dst, 0, 4)

        val warped = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(warped)
        val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
        if (polyOk) {
            canvas.drawBitmap(source, matrix, paint)
        } else {
            val scaleMatrix = Matrix().apply {
                setScale(outW / w.coerceAtLeast(1f), outH / h.coerceAtLeast(1f))
            }
            canvas.drawBitmap(source, scaleMatrix, paint)
        }

        val normalizedRot = ((rotationDegrees % 360) + 360) % 360
        if (normalizedRot == 0) return warped

        val rotMatrix = Matrix().apply { postRotate(normalizedRot.toFloat()) }
        val rotated = Bitmap.createBitmap(warped, 0, 0, warped.width, warped.height, rotMatrix, true)
        if (rotated !== warped) warped.recycle()
        return rotated
    }
}
