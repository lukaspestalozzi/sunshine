package com.sunshine.app

import android.content.ContentValues
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteException
import java.io.File

/** A tile of a server. */
data class TileId(val z: Int, val x: Int, val y: Int)

/**
 * A tile as the server gave it (NETW-5).
 *
 * @property data nothing for a tile that is not published
 * @property freshUntil in ms since 1970, in UTC
 */
class KeptTile(val data: ByteArray?, val freshUntil: Long, val etag: String?, val lastModified: String?) {
    /** What it means for the app. */
    fun answer(origin: Origin) = if (data == null) TileAnswer.NotPublished else TileAnswer.Tile(data, origin)
}

/**
 * The tiles of one server that the phone keeps (REG-1, KEEP-1, KEEP-2). It belongs to the thread of the server's gate.
 * The iPhone has the same store in `TileStore.swift`.
 *
 * A database that fails never stops the app: a tile that can't be read is not kept, and one that can't be written is
 * used without being kept.
 */
class TileStore(private val file: File, limitBytes: Long) {
    /** What is beyond a lower one goes with [shrink]. */
    var limitBytes = limitBytes

    private var database: SQLiteDatabase? = null
    /** The bytes of all tiles. */
    private var size = 0L
    /** Counts the uses, so that the tile with the lowest number is the least recently used one. */
    private var uses = 0L

    /** The tile, if it is kept. It then counts as used. */
    fun find(id: TileId): KeptTile? {
        val (row, tile) =
            attempt { database ->
                database.rawQuery("SELECT rowid, fresh_until, etag, last_modified, data FROM tile $WHERE", id.key).use {
                    if (it.moveToFirst()) it.getLong(0) to KeptTile(it.getBlob(4), it.getLong(1), it.getString(2), it.getString(3))
                    else null
                }
            } ?: return null
        // On a full phone this fails, and the tile is there all the same.
        attempt { it.execSQL("UPDATE tile SET used = ? WHERE rowid = ?", arrayOf(++uses, row)) }
        return tile
    }

    /**
     * Keeps a tile in place of the one before, and removes the least recently used ones beyond the limit (REG-7).
     *
     * Each statement stands for itself: when one fails, the store is right as it is then.
     */
    fun keep(id: TileId, tile: KeptTile) {
        attempt { database ->
            // The rows of a table begin at 1.
            val (replaced, replacedBytes) = database.tile("SELECT rowid, size FROM tile $WHERE", *id.key) ?: Place(0, 0)
            val more = (tile.data?.size ?: 0) - replacedBytes
            database.makeRoom(more, replaced)
            val values =
                ContentValues().apply {
                    put("z", id.z)
                    put("x", id.x)
                    put("y", id.y)
                    put("size", tile.data?.size ?: 0)
                    put("used", ++uses)
                    put("fresh_until", tile.freshUntil)
                    put("etag", tile.etag)
                    put("last_modified", tile.lastModified)
                    put("data", tile.data)
                }
            database.replaceOrThrow("tile", null, values)
            size += more
        }
    }

    /**
     * Removes some of the tiles that are beyond the limit.
     *
     * @return whether there are more of them
     */
    fun shrink(): Boolean =
        attempt { database ->
            if (size <= limitBytes) return@attempt false
            if (database.makeRoom()) return@attempt true
            // Only then the file gets smaller.
            database.rawQuery("PRAGMA wal_checkpoint(TRUNCATE)", null).use { it.moveToFirst() }
            false
        } ?: false

    /**
     * Removes all tiles with their file, so that it also works on a full phone and with a damaged file.
     *
     * @return whether no tile is left
     */
    fun clear(): Boolean {
        database?.close()
        database = null
        SQLiteDatabase.deleteDatabase(file)
        return !file.exists()
    }

    private data class Place(val row: Long, val size: Long)

    /**
     * Removes the least recently used tiles, until so many more bytes have room, but only so many that nobody waits long.
     *
     * @return whether it has to go on
     */
    private fun SQLiteDatabase.makeRoom(more: Long = 0, spared: Long = 0): Boolean {
        repeat(MOST_AT_ONCE) {
            if (size + more <= limitBytes) return false
            val (oldest, bytes) = tile("SELECT rowid, size FROM tile WHERE rowid != ? ORDER BY used LIMIT 1", "$spared") ?: return false
            execSQL("DELETE FROM tile WHERE rowid = ?", arrayOf(oldest))
            size -= bytes
        }
        return size + more > limitBytes
    }

    private fun SQLiteDatabase.tile(query: String, vararg key: String): Place? =
        rawQuery(query, key).use { if (it.moveToFirst()) Place(it.getLong(0), it.getLong(1)) else null }

    private fun <T> attempt(use: (SQLiteDatabase) -> T): T? =
        try {
            use(database ?: open().also { database = it })
        } catch (_: SQLiteException) {
            // Android closes and removes a database that is damaged. The next use begins a new one.
            if (database?.isOpen == false) database = null
            null
        }

    private fun open(): SQLiteDatabase {
        file.parentFile!!.mkdirs()
        val how =
            SQLiteDatabase.OpenParams.Builder()
                .addOpenFlags(SQLiteDatabase.CREATE_IF_NECESSARY or SQLiteDatabase.ENABLE_WRITE_AHEAD_LOGGING)
                // A tile that is lost with the phone's power costs a request.
                .setSynchronousMode("NORMAL")
                .build()
        val database = SQLiteDatabase.openDatabase(file, how)
        try {
            for (statement in TABLES) database.execSQL(statement)
            database.rawQuery("SELECT total(size), max(used) FROM tile", null).use {
                it.moveToFirst()
                size = it.getLong(0)
                uses = it.getLong(1)
            }
        } catch (e: SQLiteException) {
            database.close()
            throw e
        }
        return database
    }

    private companion object {
        const val WHERE = "WHERE z = ? AND x = ? AND y = ?"

        const val MOST_AT_ONCE = 100

        /** The data come last, so that a search doesn't read them. */
        val TABLES =
            listOf(
                """
                CREATE TABLE IF NOT EXISTS tile (
                    z INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL,
                    size INTEGER NOT NULL, used INTEGER NOT NULL, fresh_until INTEGER NOT NULL,
                    etag TEXT, last_modified TEXT, data BLOB
                )
                """,
                "CREATE UNIQUE INDEX IF NOT EXISTS tile_id ON tile (z, x, y)",
                "CREATE INDEX IF NOT EXISTS tile_used ON tile (used, size)",
            )

        val TileId.key
            get() = arrayOf("$z", "$x", "$y")
    }
}
