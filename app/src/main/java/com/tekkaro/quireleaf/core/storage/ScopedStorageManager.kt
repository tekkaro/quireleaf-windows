package com.tekkaro.quireleaf.core.storage

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

/**
 * Manages app-scoped directories and MediaStore PDF exports without requesting
 * broad MANAGE_EXTERNAL_STORAGE permissions, ensuring strict Google Play compliance.
 */
class ScopedStorageManager(private val context: Context) {

    val pdfDirectory: File
        get() = File(context.filesDir, "pdfs").apply { if (!exists()) mkdirs() }

    val scanPagesDirectory: File
        get() = File(context.filesDir, "scans").apply { if (!exists()) mkdirs() }

    private fun sanitizeFileComponent(raw: String, fallback: String): String =
        raw.replace(Regex("[^A-Za-z0-9._-]"), "_")
            .trimStart('.')
            .take(80)
            .ifBlank { fallback }

    private fun requireConfined(baseDir: File, target: File): File {
        val basePath = baseDir.canonicalPath
        val targetPath = target.canonicalPath
        require(targetPath.startsWith("$basePath${File.separator}")) {
            "Path escapes app-scoped storage directory"
        }
        return target
    }

    fun createPdfFile(sanitizedName: String): File {
        val safeName = sanitizeFileComponent(sanitizedName, "Scan")
        val fileName = if (safeName.endsWith(".pdf", ignoreCase = true)) safeName else "$safeName.pdf"
        var candidate = requireConfined(pdfDirectory, File(pdfDirectory, fileName))
        var counter = 1
        while (candidate.exists()) {
            val base = fileName.removeSuffix(".pdf")
            candidate = requireConfined(pdfDirectory, File(pdfDirectory, "${base}_$counter.pdf"))
            counter++
        }
        return candidate
    }

    fun createScanTempFile(prefix: String = "page", extension: String = "jpg"): File {
        val safePrefix = sanitizeFileComponent(prefix, "page")
        val safeExt = sanitizeFileComponent(extension, "jpg").lowercase()
        val unique = java.util.UUID.randomUUID().toString().take(8)
        return requireConfined(
            scanPagesDirectory,
            File(scanPagesDirectory, "${safePrefix}_${System.currentTimeMillis()}_$unique.$safeExt")
        )
    }

    fun createCameraCaptureUri(file: File): Uri = getShareUri(file)

    fun createSignatureFile(): File = createScanTempFile("sig", "png")

    fun getShareUri(file: File): Uri {
        val canonicalBase = context.filesDir.canonicalPath
        require(file.canonicalPath.startsWith("$canonicalBase${File.separator}")) {
            "Refusing to share file outside app-scoped storage"
        }
        return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
    }

    fun createShareIntent(file: File, title: String): Intent {
        val uri = getShareUri(file)
        val safeTitle = sanitizeFileComponent(title, "Document")
        return Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, safeTitle)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }

    suspend fun exportToDownloadsMediaStore(sourceFile: File, displayName: String): Uri? =
        withContext(Dispatchers.IO) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return@withContext null
            val safeDisplay = sanitizeFileComponent(displayName, "QuireLeaf_Scan")
            val cleanName = if (safeDisplay.endsWith(".pdf", true)) safeDisplay else "$safeDisplay.pdf"
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, cleanName)
                put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
                put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/QuireLeaf")
                put(MediaStore.Downloads.IS_PENDING, 1)
            }
            val resolver = context.contentResolver
            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return@withContext null
            resolver.openOutputStream(uri)?.use { out ->
                sourceFile.inputStream().use { input -> input.copyTo(out) }
            }
            values.clear()
            values.put(MediaStore.Downloads.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
            uri
        }

    fun totalUsedBytes(): Long {
        val pdfBytes = pdfDirectory.listFiles()?.sumOf { it.length() } ?: 0L
        val scanBytes = scanPagesDirectory.listFiles()?.sumOf { it.length() } ?: 0L
        return pdfBytes + scanBytes
    }
}
