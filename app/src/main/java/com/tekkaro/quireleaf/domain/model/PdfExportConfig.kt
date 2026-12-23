package com.tekkaro.quireleaf.domain.model

enum class DocumentFolder(val label: String) {
    OFFICE("Office"),
    INVOICE("Invoice"),
    ID_KYC("ID & KYC"),
    PERSONAL("Personal")
}

enum class PageSizePreset(val label: String, val widthPt: Int, val heightPt: Int) {
    A4("A4", 595, 842),
    LETTER("Letter", 612, 792),
    AUTO("Auto / Fit", 0, 0)
}

enum class MarginPreset(val label: String, val marginPt: Int) {
    NONE("None (0 mm)", 0),
    NARROW("Narrow (8 mm)", 22),
    STANDARD("Standard (16 mm)", 45)
}

enum class CompressionLevel(val label: String, val jpegQuality: Int, val maxDimensionPx: Int) {
    HIGH("High Quality", 92, 2400),
    BALANCED("Balanced", 78, 1750),
    COMPACT("Compact", 56, 1280)
}

data class PdfExportConfig(
    val title: String = "QuireLeaf_Scan",
    val folder: DocumentFolder = DocumentFolder.OFFICE,
    val pageSize: PageSizePreset = PageSizePreset.A4,
    val margins: MarginPreset = MarginPreset.NARROW,
    val compression: CompressionLevel = CompressionLevel.BALANCED,
    val password: String = ""
)
