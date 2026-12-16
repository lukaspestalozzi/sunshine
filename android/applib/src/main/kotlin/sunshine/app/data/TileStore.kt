package sunshine.app.data

import sunshine.app.platform.Platform
import sunshine.core.TileKey

/** The two kinds of kept tiles (REG-1). */
enum class TileKind { MAP, ELEVATION }

/**
 * A kept tile (REG-1, NETW-5): its body, or null where the server answered 404 ("not published");
 * the headers of its answer, which hold its freshness and validators; when it was received, in ms of
 * the app's clock.
 */
class Stored(val body: ByteArray?, val headers: Map<String, String>, val receivedMs: Long) {
    val notPublished: Boolean get() = body == null
}

/** The space that kept tiles take, in bytes: of each kind, and of that the browsed tiles (KEEP-4, REG-2, REG-7). */
data class Sizes(val map: Long, val elevation: Long, val browsedMap: Long, val browsedElevation: Long)

/**
 * The tiles kept on the device (REG-1, KEEP-2, KEEP-4, REG-7; design D4.7, D9 gap 6): files written
 * whole, with an index in SQLite. Called on `Tasks.io`, never on the main thread. Package 17 writes
 * the body; until then nothing is kept.
 */
class TileStore(private val platform: Platform) : AppService {
    /** The kept tile, or null where none is kept. */
    fun read(kind: TileKind, key: TileKey): Stored? = null

    /** Keeps an answer (200 or 404) whole or not at all; false where it could not be kept (REG-1). */
    fun write(kind: TileKind, key: TileKey, answer: Outcome.Answer, receivedMs: Long): Boolean = false

    /** Marks a tile as used now, for the trimming of browsed tiles (REG-7). */
    fun touch(kind: TileKind, key: TileKey) {}

    /** A region claims a tile: it is never trimmed while claimed (REG-7). */
    fun claim(regionId: Long, kind: TileKind, key: TileKey) {}

    /** A region's claims end; its tiles that no other region claims become browsed tiles (REG-6). */
    fun release(regionId: Long) {}

    fun sizes(): Sizes = Sizes(0, 0, 0, 0)

    /** Trims each kind's browsed tiles to the limit, the least recently used first (REG-7). */
    fun trim(limitBytes: Long) {}

    /** Removes every browsed tile; false where some could not be removed (REG-7, step 41). */
    fun clearBrowsed(): Boolean = true
}
