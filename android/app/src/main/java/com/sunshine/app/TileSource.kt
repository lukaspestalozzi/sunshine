package com.sunshine.app

import java.nio.ByteBuffer
import java.nio.ByteOrder

/** The servers of tiles (SRC-1) with their limits (NETW-4, NETW-6). */
enum class Server(val limits: Limits) {
    OPEN_TOPO_MAP(Limits(inProgress = 20, timeoutSeconds = 10)),
    MAPTERHORN(Limits(inProgress = 5, timeoutSeconds = 20)),
    SWISSTOPO(Limits(inProgress = 20, timeoutSeconds = 10, rate = Rate(count = 900, seconds = 60))),
}

/**
 * The kinds of tiles, by the page's names for them (`app/src/platform/port.ts`).
 *
 * @property isPicture whether the server's answer is a whole picture. One that isn't readable is a failure (NETW-6), and is not
 *   kept.
 * @property isInRegions whether a region holds such tiles (REG-4)
 * @property freshDays how long a tile is fresh, where that is not for the server to say. Then the old one is shown at once and
 *   asked for again afterwards (NETW-5).
 */
enum class TileSource(
    val server: Server,
    val type: String,
    val isPicture: (ByteArray) -> Boolean,
    val isInRegions: Boolean = false,
    val freshDays: Long? = null,
) {
    MAP(Server.OPEN_TOPO_MAP, "png", ::isPng, isInRegions = true),
    ELEVATION(Server.MAPTERHORN, "webp", ::isWebp, isInRegions = true),
    WINTER(Server.SWISSTOPO, "jpeg", ::isJpeg, freshDays = 7),
    ROUTES(Server.SWISSTOPO, "png", ::isPng, freshDays = 7),
}

/** From the signature to the last block with its checksum. */
private fun isPng(data: ByteArray): Boolean {
    val text = String(data, Charsets.ISO_8859_1)
    return text.startsWith("\u0089PNG\r\n\u001a\n") && "IEND\u00aeB`\u0082" in text
}

/** The file says its length, less the first 8 bytes. */
private fun isWebp(data: ByteArray): Boolean {
    if (data.size < 12) return false
    val header = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN)
    val (riff, length, webp) = List(3) { header.getInt() }
    return riff == 0x46464952 && webp == 0x50424557 && data.size >= length + 8
}

/** From the first marker to the last one, with nothing behind it. A part of a file has no such end. */
private fun isJpeg(data: ByteArray): Boolean {
    val text = String(data, Charsets.ISO_8859_1)
    return text.startsWith("\u00ff\u00d8\u00ff") && text.endsWith("\u00ff\u00d9")
}
