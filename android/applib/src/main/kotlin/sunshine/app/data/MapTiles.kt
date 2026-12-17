package sunshine.app.data

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableIntStateOf
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.TileKey

/** What the map shows of one of OpenTopoMap's tiles (VIEW-6). */
sealed interface MapTile {
    /** Not decided yet: read from storage or requested. A tile of another zoom may stand in. */
    object Loading : MapTile

    /** The tile's image, and where it came from. */
    class Image(val bitmap: Bitmap, val source: TileSource) : MapTile

    /** The server has no such tile (404): Fog. */
    object NotPublished : MapTile

    /**
     * Not available: its request failed, or the device is offline and keeps no copy. Fog, with no
     * stand-in (the website's decision 23); requested again by itself while it is needed (NETW-8),
     * and when the network returns (STATE-2).
     */
    object Failed : MapTile
}

/**
 * The map tiles of OpenTopoMap (SRC-1, design D4.7) for the map view (package 21), which says
 * with [need] which tiles it shows, reads each with [tile] and redraws when [changes] counts up.
 *
 * - **Memory**: the images of the needed tiles, and of up to [EXTRA_IMAGES] others, the least
 *   recently used out first (BUDGET-6).
 * - **Storage**: a kept tile is used while fresh, and whatever its age offline or when its
 *   request fails (NETW-5, NETW-6); a use marks it as used (REG-7).
 * - **Network**: one request a tile (NETW-3), only for needed tiles; an expired kept tile is
 *   revalidated (NETW-5), also one that memory holds: each tile in memory keeps the instant its
 *   freshness ends, and a needed one past it is revalidated while its image stays shown (review
 *   C-R11). A request that waits and is no longer needed when its turn comes is dropped unsent;
 *   one in progress completes, and its tile is kept.
 * - **Retries** (NETW-8): a tile whose request failed and that is still needed is requested again
 *   by itself after 1 s, 2 s, 4 s and so on, each gap between its requests longer than the one
 *   before, also while its kept copy is shown (review C-R12); one that is no longer needed is not.
 *   When the network returns, the needed tiles that failed or are expired are requested again at
 *   once, at least 1 s after their last request (STATE-2: within 5 s).
 *
 * Every member is called on the main thread; storage and decoding run on `Tasks.io`.
 */
class MapTiles(
    private val platform: Platform,
    private val scheduler: Scheduler,
    private val tiles: TileStore,
    private val connectivity: Connectivity,
    /** Decodes a tile's bytes, null for bytes that are no image (an unreadable answer, NETW-6); `BitmapFactory` where null. */
    private val decoder: ((ByteArray) -> Bitmap?)? = null
) : AppService {
    private class Entry(val key: TileKey) {
        var tile: MapTile = MapTile.Loading

        /** The first instant at which [tile] is no longer fresh (NETW-5); [Long.MIN_VALUE] where it has no freshness. */
        var freshUntilMs = Long.MIN_VALUE

        /** Counts each start, so that an answer of an earlier one is dropped. */
        var generation = 0

        /** A lookup or a request is in progress. */
        var busy = false
        var failures = 0
        var lastSentMs: Long? = null
        var lastGapMs = 0L
        var retry: Cancellable? = null
    }

    /** What storage or the network gave, on `Tasks.io`. */
    private sealed interface Found {
        class Shown(val kept: Kept) : Found

        class Ask(val headers: Map<String, String>, val revalidate: Boolean) : Found

        object Offline : Found
    }

    /** A kept tile as storage gives it, with the instant its freshness ends (NETW-5). */
    private class Kept(val tile: MapTile, val freshUntilMs: Long)

    /** What an answer gives: the tile to show, null for none, and whether the request failed (NETW-6, NETW-8). */
    private class Answered(val kept: Kept?, val failed: Boolean)

    private val entries = LinkedHashMap<TileKey, Entry>(INITIAL, LOAD_FACTOR, true)

    /** Whether a 200's body is a tile that decodes (NETW-6): a region download keeps only such a tile. On `Tasks.io`. */
    fun readable(bytes: ByteArray): Boolean = decode(bytes)?.also { it.recycle() } != null

    /**
     * The image of a tile's bytes ([imageChunks]); kept are the bytes as the server sent them
     * (KEEP-2). An image of another size than SRC-1's 256 px is unreadable (NETW-6); its size is
     * read from the header first, so that no pixels of it are allocated.
     */
    private fun decode(bytes: ByteArray): Bitmap? {
        val image = imageChunks(bytes)
        return decoder?.invoke(image) ?: run {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(image, 0, image.size, bounds)
            if (bounds.outWidth != TILE_PX || bounds.outHeight != TILE_PX) null else BitmapFactory.decodeByteArray(image, 0, image.size)
        }
    }
    private var needed: Map<TileKey, Int> = emptyMap()
    private var closed = false
    private val changeCount = mutableIntStateOf(0)
    private val subscription: Cancellable = connectivity.listen { networkChanged() }

    /** Counts up whenever a tile's state changes. */
    val changes: State<Int> = changeCount

    /**
     * The tiles the map shows now, the most important first. Tiles that are newly needed are read
     * or requested; those no longer needed are not requested again, and their waiting requests are
     * dropped.
     */
    fun need(keys: List<TileKey>) {
        if (closed) return
        val now = LinkedHashMap<TileKey, Int>()
        for (key in keys) now.putIfAbsent(key, now.size)
        val before = needed
        needed = now
        for (key in before.keys) {
            if (key in now) continue
            val e = entries[key] ?: continue
            e.retry?.cancel()
            e.retry = null
            if (!e.busy && e.tile !is MapTile.Image && e.tile !is MapTile.NotPublished) entries.remove(key)
        }
        for (key in now.keys) {
            val e = entries[key]
            if (e == null) {
                start(Entry(key).also { entries[key] = it })
            } else if ((e.tile is MapTile.Failed || expired(e)) && !e.busy && e.retry == null && connectivity.online.value) {
                start(e)
            }
        }
        trimMemory()
    }

    /** Whether the image or "not published" that [e] shows is past its freshness (NETW-5). */
    private fun expired(e: Entry): Boolean =
        (e.tile is MapTile.Image || e.tile is MapTile.NotPublished) && platform.clock.nowMs() >= e.freshUntilMs

    /** What the map shows of [key] now. */
    fun tile(key: TileKey): MapTile = entries[key]?.tile ?: MapTile.Loading

    /** The images held in memory now: their bytes and their number. */
    fun memory(): MemoryUse {
        var bytes = 0L
        var count = 0
        for (e in entries.values) {
            val tile = e.tile
            if (tile is MapTile.Image) {
                bytes += tile.bitmap.allocationByteCount
                count++
            }
        }
        return MemoryUse(bytes, count)
    }

    override fun close() {
        if (closed) return
        closed = true
        subscription.cancel()
        for (e in entries.values) e.retry?.cancel()
        entries.clear()
        needed = emptyMap()
    }

    // --- loading -----------------------------------------------------------------------------------------------

    private fun start(e: Entry) {
        e.retry?.cancel()
        e.retry = null
        e.busy = true
        if (e.tile is MapTile.Failed) e.tile = MapTile.Loading
        val generation = ++e.generation
        val online = connectivity.online.value
        val nowMs = platform.clock.nowMs()
        platform.tasks.io("map tile ${name(e.key)} from storage", { look(e.key, online, nowMs) }) { result ->
            if (closed || e.generation != generation) return@io
            when (val found = result.getOrThrow()) {
                is Found.Shown -> show(e, found.kept, failed = false)
                is Found.Offline -> show(e, null, failed = false)
                is Found.Ask -> ask(e, generation, found)
            }
        }
    }

    /** On `Tasks.io`: a kept tile that may be used without a request, or what to ask. */
    private fun look(key: TileKey, online: Boolean, nowMs: Long): Found {
        val info = tiles.info(TileKind.MAP, key)
        var usable = info != null
        if (info != null && (!online || info.freshAt(nowMs))) {
            val stored = fromStore(key)
            if (stored != null) return Found.Shown(stored)
            usable = false
        }
        if (!online) return Found.Offline
        return Found.Ask(if (info != null && usable) info.validators() else emptyMap(), revalidate = info != null && usable)
    }

    private fun ask(e: Entry, generation: Int, found: Found.Ask) {
        if (!connectivity.online.value) return show(e, shown(e), failed = false)
        val now = platform.clock.nowMs()
        e.lastSentMs?.let { e.lastGapMs = now - it }
        e.lastSentMs = now
        val priority = -(needed[e.key] ?: needed.size)
        scheduler.request(Server.MAP, Kind.MAP, url(e.key), found.headers, priority, needed = { stillNeeded(e, generation) }) { outcome ->
            if (closed || e.generation != generation) return@request
            val receivedMs = platform.clock.nowMs()
            platform.tasks.io("map tile ${name(e.key)} answered", { answered(e.key, outcome, receivedMs, found) }) { result ->
                if (closed || e.generation != generation) return@io
                val answered = result.getOrThrow()
                show(e, answered.kept, failed = answered.failed)
            }
        }
    }

    /** When the request's turn comes: whether the map still shows the tile; if not, the tile is left as if never asked for. */
    private fun stillNeeded(e: Entry, generation: Int): Boolean {
        if (closed || e.generation != generation) return false
        if (e.key in needed) return true
        e.busy = false
        e.generation++
        if (entries[e.key] === e && e.tile !is MapTile.Image && e.tile !is MapTile.NotPublished) entries.remove(e.key)
        return false
    }

    /** On `Tasks.io`: the tile an answer gives (NETW-5, NETW-6), and whether its request failed. */
    private fun answered(key: TileKey, outcome: Outcome, receivedMs: Long, asked: Found.Ask): Answered {
        if (outcome is Outcome.Answer) {
            when (outcome.status) {
                OK -> {
                    val bitmap = decode(outcome.body)
                    if (bitmap != null) {
                        tiles.write(TileKind.MAP, key, outcome, receivedMs)
                        val image = MapTile.Image(bitmap, TileSource.NETWORK)
                        return Answered(Kept(image, freshUntilMs(outcome.headers, receivedMs)), failed = false)
                    }
                }

                NOT_FOUND -> {
                    tiles.write(TileKind.MAP, key, outcome, receivedMs)
                    return Answered(Kept(MapTile.NotPublished, freshUntilMs(outcome.headers, receivedMs)), failed = false)
                }

                NOT_MODIFIED -> if (asked.revalidate) {
                    tiles.refresh(TileKind.MAP, key, asked.headers, outcome.headers, receivedMs)
                    fromStore(key)?.let { return Answered(it, failed = false) }
                }
            }
        }
        // A failure (NETW-6): the kept tile whatever its age, else blank; a failure either way (NETW-8).
        return Answered(fromStore(key), failed = true)
    }

    /** The kept tile, marked as used; null where none is kept or its bytes are no image. */
    private fun fromStore(key: TileKey): Kept? {
        val stored = tiles.read(TileKind.MAP, key) ?: return null
        val tile = if (stored.notPublished) {
            MapTile.NotPublished
        } else {
            MapTile.Image(decode(stored.body!!) ?: return null, TileSource.STORAGE)
        }
        tiles.touch(TileKind.MAP, key)
        return Kept(tile, stored.freshUntilMs)
    }

    /** What [e] shows now, if it shows an image or "not published", with its freshness: kept when a revalidation cannot be sent. */
    private fun shown(e: Entry): Kept? {
        val tile = e.tile
        return if (tile is MapTile.Image || tile is MapTile.NotPublished) Kept(tile, e.freshUntilMs) else null
    }

    /** Shows [kept], or Fog where it is null; [failed] where the request failed (NETW-8). */
    private fun show(e: Entry, kept: Kept?, failed: Boolean) {
        val tile = kept?.tile ?: MapTile.Failed
        e.busy = false
        e.tile = tile
        e.freshUntilMs = kept?.freshUntilMs ?: Long.MIN_VALUE
        if (failed) {
            e.failures++
            if (e.key in needed && connectivity.online.value) scheduleRetry(e)
        } else if (tile !is MapTile.Failed) {
            e.failures = 0
        }
        if (entries[e.key] == null && (e.key in needed || tile is MapTile.Image || tile is MapTile.NotPublished)) entries[e.key] = e
        changeCount.intValue++
        trimMemory()
    }

    /** A failed tile still needed is requested again after a wait of at least 1 s that grows with each failure (NETW-8). */
    private fun scheduleRetry(e: Entry) {
        val now = platform.clock.nowMs()
        var at = now + (RETRY_FIRST_MS shl (e.failures - 1).coerceIn(0, MAX_SHIFT))
        e.lastSentMs?.let { last -> at = maxOf(at, last + e.lastGapMs + 1) }
        e.retry?.cancel()
        e.retry = platform.clock.schedule(at - now, "map tile ${name(e.key)} again (NETW-8)") {
            e.retry = null
            if (!closed && e.key in needed && entries[e.key] === e && !e.busy) start(e)
        }
    }

    /**
     * When the network returns, the needed tiles that failed or are expired (NETW-5: one kept
     * offline whatever its age) are requested again, at least 1 s after their last request (STATE-2).
     */
    private fun networkChanged() {
        if (closed || !connectivity.online.value) return
        val now = platform.clock.nowMs()
        for (key in needed.keys) {
            val e = entries[key] ?: continue
            if ((e.tile !is MapTile.Failed && !expired(e)) || e.busy) continue
            e.retry?.cancel()
            e.retry = null
            val at = maxOf(now, e.lastSentMs?.let { it + RETURN_GAP_MS } ?: now)
            if (at <= now) {
                start(e)
                continue
            }
            e.retry = platform.clock.schedule(at - now, "map tile ${name(key)} after the network returned (STATE-2)") {
                e.retry = null
                if (!closed && e.key in needed && entries[e.key] === e && !e.busy) start(e)
            }
        }
    }

    /** Keeps the needed tiles and up to [EXTRA_IMAGES] others, the least recently used out first. */
    private fun trimMemory() {
        var others = entries.keys.count { it !in needed }
        if (others <= EXTRA_IMAGES) return
        val eldest = entries.entries.iterator()
        while (others > EXTRA_IMAGES && eldest.hasNext()) {
            val (key, e) = eldest.next()
            if (key in needed || e.busy) continue
            e.retry?.cancel()
            eldest.remove()
            others--
        }
    }

    companion object {
        /** The images kept beyond those the map shows (BUDGET-6): 128 tiles of 256 KiB. */
        const val EXTRA_IMAGES = 128

        /** The first wait before a failed map tile is requested again (NETW-8). */
        const val RETRY_FIRST_MS = 1_000L

        /** After the network returns, the least time since a tile's last request (NETW-8: at least 1 s). */
        const val RETURN_GAP_MS = 1_000L

        /** The size of the map's tiles in px (SRC-1). */
        private const val TILE_PX = 256

        private const val MAX_SHIFT = 30
        private const val INITIAL = 64
        private const val LOAD_FACTOR = 0.75f
        private const val OK = 200
        private const val NOT_MODIFIED = 304
        private const val NOT_FOUND = 404

        /** The request of SRC-1 for a map tile. */
        fun url(key: TileKey): String = "https://${Server.MAP.host}/${key.z}/${key.x}/${key.y}.png"

        /**
         * A PNG's chunks up to the end of its image data, then its `IEND`: what the decoder needs.
         * The chunks between the last `IDAT` and `IEND` are ancillary (text, time, private data)
         * and carry no pixel. Bytes that are no PNG, or whose chunks do not add up, are returned
         * as they are, and so is a PNG with nothing to leave out. Round 13: a tile of 40 MiB (REG-7's
         * scenario, a private chunk of zeros before `IEND`) took the platform's decoder 116 s on
         * the JVM and about as long on the emulator; its image data alone, 5 ms.
         */
        internal fun imageChunks(bytes: ByteArray): ByteArray {
            if (bytes.size < PNG_SIGNATURE.size || !PNG_SIGNATURE.indices.all { bytes[it] == PNG_SIGNATURE[it] }) return bytes
            var at = PNG_SIGNATURE.size.toLong()
            var imageEnd = -1L
            while (at + CHUNK_HEAD <= bytes.size) {
                val i = at.toInt()
                val length = ((bytes[i].toLong() and BYTE) shl 24) or ((bytes[i + 1].toLong() and BYTE) shl 16) or
                    ((bytes[i + 2].toLong() and BYTE) shl 8) or (bytes[i + 3].toLong() and BYTE)
                val type = String(bytes, i + 4, 4, Charsets.US_ASCII)
                val next = at + CHUNK_HEAD + length + CHUNK_CRC
                if (next > bytes.size) return bytes
                if (type == "IDAT") imageEnd = next
                if (type == "IEND") {
                    if (imageEnd < 0 || imageEnd == at) return bytes
                    return bytes.copyOfRange(0, imageEnd.toInt()) + bytes.copyOfRange(i, next.toInt())
                }
                at = next
            }
            return bytes
        }

        private val PNG_SIGNATURE = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)
        private const val CHUNK_HEAD = 8
        private const val CHUNK_CRC = 4
        private const val BYTE = 0xFFL

        private fun name(key: TileKey): String = "${key.z}/${key.x}/${key.y}"
    }
}
