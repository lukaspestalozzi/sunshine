package com.sunshine.app

/** The servers of tiles (SRC-1) with their limits (NETW-4, NETW-6). */
enum class Server(val type: String, val limits: Limits) {
    MAP("png", Limits(inProgress = 20, silenceSeconds = 10)) {
        override fun isPicture(data: ByteArray) = String(data, 0, minOf(8, data.size), Charsets.ISO_8859_1) == "\u0089PNG\r\n\u001a\n"
    },
    ELEVATION("webp", Limits(inProgress = 5, silenceSeconds = 20)) {
        override fun isPicture(data: ByteArray) =
            data.size >= 12 && String(data, 0, 4, Charsets.ISO_8859_1) == "RIFF" && String(data, 8, 4, Charsets.ISO_8859_1) == "WEBP"
    };

    /** Whether the server's answer begins as its tiles do. An answer that isn't readable is a failure (NETW-6). */
    abstract fun isPicture(data: ByteArray): Boolean
}
