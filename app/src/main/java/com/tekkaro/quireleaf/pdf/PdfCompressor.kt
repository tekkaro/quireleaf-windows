package com.tekkaro.quireleaf.pdf

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import com.tekkaro.quireleaf.domain.model.CompressionLevel
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Downscales and JPEG-compresses page bitmaps to match user-selected PDF size presets.
 */
class PdfCompressor {

    fun compressBitmap(source: Bitmap, level: CompressionLevel): Bitmap {
        val maxDim = level.maxDimensionPx
        val longest = max(source.width, source.height)
        val scaled = if (longest > maxDim) {
            val ratio = maxDim.toFloat() / longest
            Bitmap.createScaledBitmap(
                source,
                (source.width * ratio).roundToInt().coerceAtLeast(1),
                (source.height * ratio).roundToInt().coerceAtLeast(1),
                true
            )
        } else {
            source
        }

        val stream = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, level.jpegQuality, stream)
        val bytes = stream.toByteArray()
        if (scaled !== source) scaled.recycle()
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            ?: source.copy(Bitmap.Config.ARGB_8888, false)
    }
}
