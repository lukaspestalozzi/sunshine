package com.sunshine.app

import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * The servers of tiles (SRC-1) with their limits (NETW-4, NETW-6).
 *
 * @property freshDays how long a tile is fresh, where that is not for the server to say. Then the old one is shown at once and
 *   asked for again afterwards (NETW-5).
 */
enum class Server(val type: String, val limits: Limits, val freshDays: Long? = null) {
    MAP("png", Limits(inProgress = 20, timeoutSeconds = 10)) {
        /** From the signature to the last block with its checksum. */
        override fun isPicture(data: ByteArray): Boolean {
            val text = String(data, Charsets.ISO_8859_1)
            return text.startsWith("\u0089PNG\r\n\u001a\n") && "IEND\u00aeB`\u0082" in text
        }
    },
    ELEVATION("webp", Limits(inProgress = 5, timeoutSeconds = 20)) {
        /** The file says its length, less the first 8 bytes. */
        override fun isPicture(data: ByteArray): Boolean {
            if (data.size < 12) return false
            val header = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN)
            val (riff, length, webp) = List(3) { header.getInt() }
            return riff == 0x46464952 && webp == 0x50424557 && data.size >= length + 8
        }
    },
    WINTER("jpeg", Limits(inProgress = 20, timeoutSeconds = 10, rate = Rate(count = 900, seconds = 60)), freshDays = 7) {
        /** From the first marker to the last one, with nothing behind it. A part of a file has no such end. */
        override fun isPicture(data: ByteArray): Boolean {
            val text = String(data, Charsets.ISO_8859_1)
            return text.startsWith("\u00ff\u00d8\u00ff") && text.endsWith("\u00ff\u00d9")
        }
    };

    /** Whether the server's answer is a whole picture. One that isn't readable is a failure (NETW-6), and is not kept. */
    abstract fun isPicture(data: ByteArray): Boolean
}
