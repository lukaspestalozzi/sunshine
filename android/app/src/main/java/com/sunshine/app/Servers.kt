package com.sunshine.app

import java.nio.ByteBuffer
import java.nio.ByteOrder

/** The servers of tiles (SRC-1) with their limits (NETW-4, NETW-6). */
enum class Server(val type: String, val limits: Limits) {
    MAP("png", Limits(inProgress = 20, silenceSeconds = 10)) {
        /** From the signature to the last block with its checksum. */
        override fun isPicture(data: ByteArray): Boolean {
            val text = String(data, Charsets.ISO_8859_1)
            return text.startsWith("\u0089PNG\r\n\u001a\n") && "IEND\u00aeB`\u0082" in text
        }
    },
    ELEVATION("webp", Limits(inProgress = 5, silenceSeconds = 20)) {
        /** The file says its length, less the first 8 bytes. */
        override fun isPicture(data: ByteArray): Boolean {
            if (data.size < 12) return false
            val header = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN)
            val (riff, length, webp) = List(3) { header.getInt() }
            return riff == 0x46464952 && webp == 0x50424557 && data.size >= length + 8
        }
    };

    /** Whether the server's answer is a whole picture. One that isn't readable is a failure (NETW-6), and is not kept. */
    abstract fun isPicture(data: ByteArray): Boolean
}
