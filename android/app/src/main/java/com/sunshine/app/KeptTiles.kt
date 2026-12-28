package com.sunshine.app

import java.util.concurrent.TimeUnit
import okhttp3.CacheControl
import okhttp3.Headers

/** Where a tile came from: whether a request was needed for it. */
enum class Origin {
    NETWORK,
    STORAGE,
}

sealed interface TileAnswer {
    class Tile(val data: ByteArray, val origin: Origin) : TileAnswer

    /** The server has no such tile: a 404, and nothing else (NETW-6). */
    data object NotPublished : TileAnswer

    data object Unavailable : TileAnswer
}

/**
 * Gives the tiles of a server: from the [store] where it may, else through the server's gate (REG-1, NETW-5). The store
 * belongs to the gate's thread, and all answers come on it.
 */
class KeptTiles(
    private val gate: Gate,
    private val server: Server,
    private val address: String,
    private val store: TileStore,
    private val isOnline: () -> Boolean,
) {
    /** Gets a tile. [answer] is called once, unless the request is dropped. */
    fun get(id: TileId, answer: (TileAnswer) -> Unit): Gate.Request =
        gate.ask { request ->
            val kept = store.find(id)
            if (kept != null && (System.currentTimeMillis() < kept.freshUntil || !isOnline())) {
                answer(kept.answer(Origin.STORAGE))
            } else {
                // Without a kept tile the server is asked offline, too, in case the phone is wrong about its network.
                request.send(message(id, kept)) { said ->
                    val tile = said?.let { read(it, kept) }
                    if (tile != null) store.keep(id, tile)
                    if (!request.isDropped) answer(tile?.answer(Origin.NETWORK) ?: kept?.answer(Origin.STORAGE) ?: TileAnswer.Unavailable)
                }
            }
        }

    /** Keeps at most this much from now on. */
    fun limit(bytes: Long) =
        gate.execute {
            store.limitBytes = bytes
            shrink()
        }

    /** In steps, so that tiles can be had in between. */
    private fun shrink() {
        if (store.shrink()) gate.execute(::shrink)
    }

    /** Removes all kept tiles. [answer] is called with whether that worked. */
    fun clear(answer: (Boolean) -> Unit) = gate.execute { answer(store.clear()) }

    /** Asks for a tile whose time has run out with a condition. */
    private fun message(id: TileId, kept: KeptTile?): okhttp3.Request.Builder {
        val message = okhttp3.Request.Builder().url("$address/${id.z}/${id.x}/${id.y}.${server.type}")
        if (kept?.etag != null) message.header("If-None-Match", kept.etag)
        else if (kept?.lastModified != null) message.header("If-Modified-Since", kept.lastModified)
        return message
    }

    /** What the server says about the tile, or nothing for a failure (NETW-6). */
    private fun read(said: Answer, kept: KeptTile?): KeptTile? {
        val etag = said.headers["ETag"]
        val lastModified = said.headers["Last-Modified"]
        val freshUntil = freshUntil(said.headers)
        return when (said.status) {
            200 -> if (server.isPicture(said.body)) KeptTile(said.body, freshUntil, etag, lastModified) else null
            304 -> kept?.let { KeptTile(it.data, freshUntil, etag ?: it.etag, lastModified ?: it.lastModified) }
            404 -> KeptTile(null, freshUntil, null, null)
            else -> null
        }
    }

    /** NETW-5 */
    private fun freshUntil(headers: Headers): Long {
        val now = System.currentTimeMillis()
        val maxAge = CacheControl.parse(headers).maxAgeSeconds
        if (maxAge >= 0) return now + TimeUnit.SECONDS.toMillis(maxAge - (headers["Age"]?.toLongOrNull() ?: 0))
        if (headers["Expires"] == null) return now + DEFAULT_FRESH_MS
        // What is no date, such as 0, is in the past (RFC 9111).
        return headers.getDate("Expires")?.time ?: now
    }

    private companion object {
        /** NETW-5: how long a tile is fresh when the server says nothing. */
        val DEFAULT_FRESH_MS = TimeUnit.DAYS.toMillis(7)
    }
}
