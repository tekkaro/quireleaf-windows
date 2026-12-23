package com.tekkaro.quireleaf.imaging

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import com.tekkaro.quireleaf.domain.model.PageSignature
import com.tekkaro.quireleaf.domain.model.PageStamp
import kotlin.math.roundToInt

/**
 * Composites handwritten signatures, boxed office stamps, and diagonal watermarks
 * onto processed document Bitmaps 100% locally.
 */
class SignatureStampRenderer {

    fun renderOverlays(
        source: Bitmap,
        signature: PageSignature? = null,
        stamp: PageStamp? = null
    ): Bitmap {
        if (signature == null && stamp == null) {
            return source.copy(Bitmap.Config.ARGB_8888, false)
        }

        val out = source.copy(Bitmap.Config.ARGB_8888, true)
        val canvas = Canvas(out)

        stamp?.let { s ->
            if (s.text.isNotBlank()) {
                drawStamp(canvas, out.width, out.height, s)
            }
        }

        signature?.let { sig ->
            if (sig.signatureFile.exists()) {
                val sigBmp = BitmapFactory.decodeFile(sig.signatureFile.absolutePath)
                if (sigBmp != null) {
                    val drawW = (out.width * sig.widthNorm).coerceAtLeast(48f)
                    val drawH = drawW * (sigBmp.height.toFloat() / sigBmp.width.coerceAtLeast(1))
                    val cx = sig.xNorm * out.width
                    val cy = sig.yNorm * out.height
                    val dest = RectF(
                        cx - drawW / 2f,
                        cy - drawH / 2f,
                        cx + drawW / 2f,
                        cy + drawH / 2f
                    )
                    canvas.drawBitmap(sigBmp, null, dest, Paint(Paint.FILTER_BITMAP_FLAG))
                    sigBmp.recycle()
                }
            }
        }

        return out
    }

    private fun drawStamp(canvas: Canvas, width: Int, height: Int, stamp: PageStamp) {
        val label = stamp.text.trim().uppercase()
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = stamp.color.hex
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }

        canvas.save()
        if (stamp.diagonalWatermark) {
            paint.textSize = (width * 0.085f).coerceAtLeast(36f)
            paint.alpha = 42
            canvas.translate(width / 2f, height / 2f)
            canvas.rotate(-30f)
            canvas.drawText(label, 0f, 0f, paint)
        } else {
            val fontSize = (width * 0.034f).coerceAtLeast(20f)
            paint.textSize = fontSize
            paint.alpha = 225

            val textBounds = Rect()
            paint.getTextBounds(label, 0, label.length, textBounds)
            val padX = fontSize * 0.65f
            val padY = fontSize * 0.42f
            val halfW = textBounds.width() / 2f + padX
            val halfH = textBounds.height() / 2f + padY

            val cx = stamp.xNorm * width
            val cy = stamp.yNorm * height
            canvas.translate(cx, cy)
            canvas.rotate(-6f)

            val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = stamp.color.hex
                style = Paint.Style.STROKE
                strokeWidth = (fontSize * 0.12f).roundToInt().coerceAtLeast(3).toFloat()
                alpha = 225
            }
            canvas.drawRect(-halfW, -halfH, halfW, halfH, strokePaint)
            canvas.drawText(label, 0f, textBounds.height() / 2f, paint)
        }
        canvas.restore()
    }
}
