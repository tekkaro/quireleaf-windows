package com.tekkaro.quireleaf.imaging

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import kotlin.math.min

/**
 * Arranges Front and Back ID card captures cleanly onto a single 1240x1754 A4 canvas
 * with optional dashed center fold/cut guide.
 */
class IdCardComposer {

    fun composeA4Sheet(
        frontBitmap: Bitmap,
        backBitmap: Bitmap,
        includeCutGuide: Boolean = true
    ): Bitmap {
        val sheetW = 1240
        val sheetH = 1754
        val sheet = Bitmap.createBitmap(sheetW, sheetH, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(sheet)
        canvas.drawColor(Color.WHITE)

        val slotW = sheetW * 0.68f
        val slotH = sheetH * 0.31f

        drawCard(canvas, frontBitmap, sheetW, sheetH * 0.27f, slotW, slotH, "FRONT SIDE")
        drawCard(canvas, backBitmap, sheetW, sheetH * 0.72f, slotW, slotH, "BACK SIDE")

        if (includeCutGuide) {
            val guidePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = 0xFF94A3B8.toInt()
                strokeWidth = 2.5f
                style = Paint.Style.STROKE
                pathEffect = DashPathEffect(floatArrayOf(14f, 10f), 0f)
            }
            canvas.drawLine(96f, sheetH / 2f, sheetW - 96f, sheetH / 2f, guidePaint)
        }

        return sheet
    }

    private fun drawCard(
        canvas: Canvas,
        card: Bitmap,
        sheetW: Int,
        centerY: Float,
        slotW: Float,
        slotH: Float,
        caption: String
    ) {
        val scale = min(slotW / card.width.coerceAtLeast(1), slotH / card.height.coerceAtLeast(1))
        val drawW = card.width * scale
        val drawH = card.height * scale
        val left = (sheetW - drawW) / 2f
        val top = centerY - drawH / 2f
        val rect = RectF(left, top, left + drawW, top + drawH)

        canvas.drawBitmap(card, null, rect, Paint(Paint.FILTER_BITMAP_FLAG))

        val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = 0xFFCBD5E1.toInt()
            style = Paint.Style.STROKE
            strokeWidth = 2f
        }
        canvas.drawRect(rect, borderPaint)

        val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = 0xFF64748B.toInt()
            textSize = 22f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        canvas.drawText(caption, sheetW / 2f, top - 16f, labelPaint)
    }
}
