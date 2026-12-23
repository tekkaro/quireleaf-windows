package com.tekkaro.quireleaf.pdf

import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Pure Kotlin Standard PDF 1.4 RC4-128 Password Security Handler (ISO 32000-1 Section 7.6.3).
 * Encrypts Android PdfDocument output completely offline without external native dependencies.
 */
class PdfSecurityEngine {

    private val pdfPadding = byteArrayOf(
        0x28, 0xBF.toByte(), 0x4E, 0x5E, 0x4E, 0x75, 0x8A.toByte(), 0x41,
        0x64, 0x00, 0x4E, 0x56, 0xFF.toByte(), 0xFA.toByte(), 0x01, 0x08,
        0x2E, 0x2E, 0x00, 0xB6.toByte(), 0xD0.toByte(), 0x68, 0x3E, 0x80.toByte(),
        0x2F, 0x0C, 0xA9.toByte(), 0xFE.toByte(), 0x64, 0x53, 0x69, 0x7A
    )

    fun encryptPdfFile(pdfFile: File, userPassword: String): File {
        val pwd = userPassword.trim()
        if (pwd.isEmpty() || !pdfFile.exists()) return pdfFile

        val raw = pdfFile.readBytes()
        val encrypted = encryptPdfBytes(raw, pwd)
        pdfFile.writeBytes(encrypted)
        return pdfFile
    }

    fun encryptPdfBytes(rawPdf: ByteArray, userPassword: String): ByteArray {
        val rng = SecureRandom()
        val docId = ByteArray(16).also { rng.nextBytes(it) }
        val pValue = -4
        val pBytes = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putInt(pValue).array()

        val paddedOwner = ByteArray(32).also { rng.nextBytes(it) }
        val paddedUser = padPassword(userPassword)

        var ownerDigest = md5(paddedOwner)
        repeat(50) { ownerDigest = md5(ownerDigest) }
        var oEntry = rc4(ownerDigest, paddedUser)
        for (k in 1..19) {
            val tmpKey = ByteArray(16) { idx -> (ownerDigest[idx].toInt() xor k).toByte() }
            oEntry = rc4(tmpKey, oEntry)
        }

        val keyInput = ByteArray(84)
        System.arraycopy(paddedUser, 0, keyInput, 0, 32)
        System.arraycopy(oEntry, 0, keyInput, 32, 32)
        System.arraycopy(pBytes, 0, keyInput, 64, 4)
        System.arraycopy(docId, 0, keyInput, 68, 16)
        var fileKey = md5(keyInput)
        repeat(50) { fileKey = md5(fileKey) }

        val uInput = ByteArray(48)
        System.arraycopy(pdfPadding, 0, uInput, 0, 32)
        System.arraycopy(docId, 0, uInput, 32, 16)
        var uHash = rc4(fileKey, md5(uInput))
        for (k in 1..19) {
            val tmpKey = ByteArray(16) { idx -> (fileKey[idx].toInt() xor k).toByte() }
            uHash = rc4(tmpKey, uHash)
        }
        val uEntry = ByteArray(32)
        System.arraycopy(uHash, 0, uEntry, 0, 16)

        val text = String(rawPdf, Charsets.ISO_8859_1)
        val trailerIdx = text.lastIndexOf("trailer")
        if (trailerIdx == -1) return rawPdf

        val trailerStr = text.substring(trailerIdx)
        val rootRef = Regex("""/Root\s+(\d+\s+\d+\s+R)""").find(trailerStr)?.groupValues?.get(1)
            ?: return rawPdf
        val infoRef = Regex("""/Info\s+(\d+\s+\d+\s+R)""").find(trailerStr)?.groupValues?.get(1)

        val xrefIdx = text.lastIndexOf("xref")
        val bodyEnd = if (xrefIdx != -1) xrefIdx else trailerIdx
        val bodyStr = text.substring(0, bodyEnd)

        val objRegex = Regex("""(\d+)\s+(\d+)\s+obj\b""")
        val outObjects = mutableListOf<Triple<Int, Int, ByteArray>>()
        var maxObjNum = 0
        var searchFrom = 0

        while (true) {
            val match = objRegex.find(bodyStr, searchFrom) ?: break
            val objNum = match.groupValues[1].toInt()
            val genNum = match.groupValues[2].toInt()
            if (objNum > maxObjNum) maxObjNum = objNum

            val contentStart = match.range.last + 1
            val endObjIdx = bodyStr.indexOf("endobj", contentStart)
            if (endObjIdx == -1) break

            val objBytes = rawPdf.copyOfRange(contentStart, endObjIdx)
            val objKey = computeObjectKey(fileKey, objNum, genNum)
            val objStr = String(objBytes, Charsets.ISO_8859_1)
            val streamWordIdx = objStr.indexOf("stream")

            val encryptedBody = if (streamWordIdx != -1) {
                val header = encryptNonStreamStrings(objBytes.copyOfRange(0, streamWordIdx), objKey)
                var streamStart = streamWordIdx + 6
                if (streamStart + 1 < objBytes.size && objBytes[streamStart] == '\r'.code.toByte() &&
                    objBytes[streamStart + 1] == '\n'.code.toByte()
                ) {
                    streamStart += 2
                } else if (streamStart < objBytes.size && (objBytes[streamStart] == '\n'.code.toByte() ||
                        objBytes[streamStart] == '\r'.code.toByte())
                ) {
                    streamStart += 1
                }

                val endStreamIdx = objStr.lastIndexOf("endstream")
                var streamEnd = if (endStreamIdx > streamStart) endStreamIdx else objBytes.size
                if (streamEnd > streamStart && objBytes[streamEnd - 1] == '\n'.code.toByte()) streamEnd--
                if (streamEnd > streamStart && objBytes[streamEnd - 1] == '\r'.code.toByte()) streamEnd--

                val encPayload = rc4(objKey, objBytes.copyOfRange(streamStart, streamEnd))
                val baos = ByteArrayOutputStream()
                baos.write(header)
                baos.write("stream\n".toByteArray(Charsets.ISO_8859_1))
                baos.write(encPayload)
                baos.write("\nendstream\n".toByteArray(Charsets.ISO_8859_1))
                baos.toByteArray()
            } else {
                encryptNonStreamStrings(objBytes, objKey)
            }

            outObjects.add(Triple(objNum, genNum, encryptedBody))
            searchFrom = endObjIdx + 6
        }

        val encryptObjNum = maxObjNum + 1
        val encryptDict = "\n<<\n/Filter /Standard\n/V 2\n/R 3\n/Length 128\n/P $pValue\n" +
            "/O <${oEntry.toHex()}>\n/U <${uEntry.toHex()}>\n>>\n"
        outObjects.add(Triple(encryptObjNum, 0, encryptDict.toByteArray(Charsets.ISO_8859_1)))

        val pdfOut = ByteArrayOutputStream()
        pdfOut.write("%PDF-1.4\n".toByteArray(Charsets.ISO_8859_1))
        val offsets = mutableMapOf<Int, Pair<Int, Int>>()

        for ((num, gen, body) in outObjects) {
            offsets[num] = pdfOut.size() to gen
            pdfOut.write("$num $gen obj".toByteArray(Charsets.ISO_8859_1))
            pdfOut.write(body)
            pdfOut.write("\nendobj\n".toByteArray(Charsets.ISO_8859_1))
        }

        val xrefStart = pdfOut.size()
        val total = encryptObjNum + 1
        val xrefSb = StringBuilder("xref\n0 $total\n0000000000 65535 f \n")
        for (i in 1 until total) {
            val entry = offsets[i]
            if (entry != null) {
                xrefSb.append(String.format("%010d %05d n \n", entry.first, entry.second))
            } else {
                xrefSb.append("0000000000 00000 f \n")
            }
        }
        val docIdHex = docId.toHex()
        val infoLine = if (infoRef != null) "/Info $infoRef\n" else ""
        xrefSb.append(
            "trailer\n<<\n/Size $total\n/Root $rootRef\n$infoLine/Encrypt $encryptObjNum 0 R\n" +
                "/ID [<$docIdHex> <$docIdHex>]\n>>\nstartxref\n$xrefStart\n%%EOF\n"
        )
        pdfOut.write(xrefSb.toString().toByteArray(Charsets.ISO_8859_1))
        return pdfOut.toByteArray()
    }

    private fun encryptNonStreamStrings(header: ByteArray, objKey: ByteArray): ByteArray {
        val out = ByteArrayOutputStream()
        var i = 0
        while (i < header.size) {
            val b = header[i].toInt() and 0xFF
            // Skip PDF comments (%)
            if (b == 0x25) {
                while (i < header.size && header[i] != '\n'.code.toByte() && header[i] != '\r'.code.toByte()) {
                    out.write(header[i++].toInt() and 0xFF)
                }
                continue
            }
            // Literal string (...)
            if (b == 0x28) {
                var depth = 1
                val start = i + 1
                i++
                while (i < header.size && depth > 0) {
                    val cur = header[i].toInt() and 0xFF
                    if (cur == 0x5C) {
                        i += 2
                        continue
                    }
                    if (cur == 0x28) depth++
                    else if (cur == 0x29) depth--
                    i++
                }
                val endIdx = if (depth == 0) i - 1 else i
                if (endIdx >= start) {
                    val rawInner = header.copyOfRange(start, endIdx)
                    val plain = decodePdfLiteralString(rawInner)
                    val cipher = rc4(objKey, plain)
                    out.write(escapePdfLiteralString(cipher))
                } else {
                    out.write(0x28)
                }
                continue
            }
            // Hex string <...> (skip dictionary delimiters << >>)
            if (b == 0x3C && (i + 1 >= header.size || (header[i + 1].toInt() and 0xFF) != 0x3C)) {
                val start = i + 1
                i++
                while (i < header.size && (header[i].toInt() and 0xFF) != 0x3E) {
                    i++
                }
                val rawInner = header.copyOfRange(start, i)
                if (i < header.size) i++ // skip '>'
                val plain = decodePdfHexString(rawInner)
                val cipher = rc4(objKey, plain)
                out.write("<${cipher.toHex()}>".toByteArray(Charsets.ISO_8859_1))
                continue
            }
            if (b == 0x3C && i + 1 < header.size && (header[i + 1].toInt() and 0xFF) == 0x3C) {
                out.write(0x3C)
                out.write(0x3C)
                i += 2
                continue
            }
            out.write(b)
            i++
        }
        return out.toByteArray()
    }

    private fun escapePdfLiteralString(bytes: ByteArray): ByteArray {
        val out = ByteArrayOutputStream()
        out.write(0x28) // '('
        for (rawByte in bytes) {
            val b = rawByte.toInt() and 0xFF
            when (b) {
                0x28, 0x29, 0x5C -> {
                    out.write(0x5C)
                    out.write(b)
                }
                0x0D -> {
                    out.write(0x5C)
                    out.write(0x72)
                }
                0x0A -> {
                    out.write(0x5C)
                    out.write(0x6E)
                }
                else -> out.write(b)
            }
        }
        out.write(0x29) // ')'
        return out.toByteArray()
    }

    private fun decodePdfLiteralString(raw: ByteArray): ByteArray {
        val out = ByteArrayOutputStream()
        var i = 0
        while (i < raw.size) {
            val b = raw[i].toInt() and 0xFF
            if (b != 0x5C) {
                out.write(b)
                i++
                continue
            }
            i++
            if (i >= raw.size) break
            val esc = raw[i].toInt() and 0xFF
            when {
                esc == 0x6E -> out.write(0x0A)
                esc == 0x72 -> out.write(0x0D)
                esc == 0x74 -> out.write(0x09)
                esc == 0x62 -> out.write(0x08)
                esc == 0x66 -> out.write(0x0C)
                esc in 0x30..0x37 -> {
                    var octVal = esc - 0x30
                    if (i + 1 < raw.size && (raw[i + 1].toInt() and 0xFF) in 0x30..0x37) {
                        i++
                        octVal = (octVal shl 3) or ((raw[i].toInt() and 0xFF) - 0x30)
                    }
                    if (i + 1 < raw.size && (raw[i + 1].toInt() and 0xFF) in 0x30..0x37) {
                        i++
                        octVal = (octVal shl 3) or ((raw[i].toInt() and 0xFF) - 0x30)
                    }
                    out.write(octVal and 0xFF)
                }
                esc == 0x0D && i + 1 < raw.size && (raw[i + 1].toInt() and 0xFF) == 0x0A -> {
                    i++ // CRLF line continuation
                }
                esc == 0x0A || esc == 0x0D -> {
                    // line continuation
                }
                else -> out.write(esc)
            }
            i++
        }
        return out.toByteArray()
    }

    private fun decodePdfHexString(raw: ByteArray): ByteArray {
        val hex = StringBuilder()
        for (rawByte in raw) {
            val c = (rawByte.toInt() and 0xFF).toChar()
            if (c in '0'..'9' || c in 'a'..'f' || c in 'A'..'F') {
                hex.append(c)
            }
        }
        if (hex.length % 2 == 1) hex.append('0')
        val out = ByteArray(hex.length / 2)
        for (idx in out.indices) {
            out[idx] = hex.substring(idx * 2, idx * 2 + 2).toInt(16).toByte()
        }
        return out
    }

    private fun computeObjectKey(fileKey: ByteArray, objNum: Int, genNum: Int): ByteArray {
        val input = ByteArray(fileKey.size + 5)
        System.arraycopy(fileKey, 0, input, 0, fileKey.size)
        input[fileKey.size] = (objNum and 0xFF).toByte()
        input[fileKey.size + 1] = ((objNum shr 8) and 0xFF).toByte()
        input[fileKey.size + 2] = ((objNum shr 16) and 0xFF).toByte()
        input[fileKey.size + 3] = (genNum and 0xFF).toByte()
        input[fileKey.size + 4] = ((genNum shr 8) and 0xFF).toByte()
        return md5(input)
    }

    private fun padPassword(password: String): ByteArray {
        val bytes = password.toByteArray(Charsets.UTF_8)
        val out = ByteArray(32)
        val len = minOf(32, bytes.size)
        System.arraycopy(bytes, 0, out, 0, len)
        if (len < 32) {
            System.arraycopy(pdfPadding, 0, out, len, 32 - len)
        }
        return out
    }

    private fun md5(data: ByteArray): ByteArray = MessageDigest.getInstance("MD5").digest(data)

    private fun rc4(key: ByteArray, data: ByteArray): ByteArray {
        val s = IntArray(256) { it }
        var j = 0
        for (i in 0..255) {
            j = (j + s[i] + (key[i % key.size].toInt() and 0xFF)) and 0xFF
            val tmp = s[i]
            s[i] = s[j]
            s[j] = tmp
        }
        val out = ByteArray(data.size)
        var i = 0
        j = 0
        for (k in data.indices) {
            i = (i + 1) and 0xFF
            j = (j + s[i]) and 0xFF
            val tmp = s[i]
            s[i] = s[j]
            s[j] = tmp
            val keyStream = s[(s[i] + s[j]) and 0xFF]
            out[k] = ((data[k].toInt() and 0xFF) xor keyStream).toByte()
        }
        return out
    }

    private fun ByteArray.toHex(): String = joinToString("") { "%02x".format(it) }
}
