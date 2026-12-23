package com.tekkaro.quireleaf.domain.model

import android.graphics.PointF
import java.io.File

enum class DocumentFilter(val label: String) {
    ORIGINAL("Original"),
    CRISP_BW("Crisp B&W"),
    HIGH_CONTRAST("High Contrast"),
    GRAYSCALE("Grayscale")
}

enum class StampColor(val hex: Int) {
    EMERALD(0xFF065F46.toInt()),
    CRIMSON(0xFFB91C1C.toInt()),
    NAVY(0xFF0F172A.toInt())
}

data class PageSignature(
    val signatureFile: File,
    val xNorm: Float = 0.72f,
    val yNorm: Float = 0.84f,
    val widthNorm: Float = 0.28f
)

data class PageStamp(
    val text: String,
    val color: StampColor = StampColor.CRIMSON,
    val diagonalWatermark: Boolean = false,
    val xNorm: Float = 0.76f,
    val yNorm: Float = 0.16f
)

data class DocumentQuad(
    val topLeft: PointF = PointF(0.08f, 0.08f),
    val topRight: PointF = PointF(0.92f, 0.08f),
    val bottomRight: PointF = PointF(0.92f, 0.92f),
    val bottomLeft: PointF = PointF(0.08f, 0.92f)
)

data class ScanPage(
    val id: String,
    val sourceFile: File,
    val processedFile: File? = null,
    val quad: DocumentQuad = DocumentQuad(),
    val filter: DocumentFilter = DocumentFilter.HIGH_CONTRAST,
    val rotationDegrees: Int = 0,
    val signature: PageSignature? = null,
    val stamp: PageStamp? = null
)
