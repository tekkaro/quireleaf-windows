package com.tekkaro.quireleaf.core.storage

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

/**
 * Wraps Storage Access Framework (SAF) URI copying into app-scoped storage so
 * documents and images selected via system pickers can be processed offline.
 */
class SafDocumentHelper(private val context: Context) {

    companion object {
        private const val MAX_IMPORT_BYTES = 50L * 1024L * 1024L
    }

    suspend fun copyUriToAppFile(uri: Uri, destination: File): Boolean = withContext(Dispatchers.IO) {
        runCatching {
            val basePath = context.filesDir.canonicalPath
            val destPath = destination.canonicalPath
            require(destPath.startsWith("$basePath${File.separator}")) {
                "Destination outside app-scoped storage"
            }

            context.contentResolver.openInputStream(uri)?.use { input ->
                destination.outputStream().use { output ->
                    val buffer = ByteArray(16 * 1024)
                    var totalBytes = 0L
                    while (true) {
                        val read = input.read(buffer)
                        if (read == -1) break
                        totalBytes += read
                        if (totalBytes > MAX_IMPORT_BYTES) {
                            destination.delete()
                            return@withContext false
                        }
                        output.write(buffer, 0, read)
                    }
                }
            } ?: return@withContext false
            true
        }.getOrDefault(false)
    }

    fun resolveDisplayName(uri: Uri): String {
        val rawName = context.contentResolver
            .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            ?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (index >= 0) cursor.getString(index) else null
                } else {
                    null
                }
            } ?: uri.lastPathSegment ?: "Imported_Document"

        return rawName
            .replace(Regex("[^A-Za-z0-9._-]"), "_")
            .trimStart('.')
            .take(80)
            .ifBlank { "Imported_Document" }
    }
}
