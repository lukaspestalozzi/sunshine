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
    val answer = if (data == null) TileAnswer.NotPublished else TileAnswer.Tile(data)
}

/**
 * The tiles of one server that the phone keeps (REG-1, KEEP-1, KEEP-2). It belongs to the thread of the server's gate.
 * The iPhone has the same store in `TileStore.swift`.
 *
 * A database that fails never stops the app: a tile that can't be read is not kept, and one that can't be written is
 * used without being kept.
 */
class TileStore(private val file: File, private val limitBytes: Long) {
    private var database: SQLiteDatabase? = null
    /** The bytes of all tiles. */
    private var size = 0L
    /** Counts the uses, so that the tile with the lowest number is the least recently used one. */
    private var uses = 0L

    /** The tile, if it is kept. It then counts as used. */
    fun find(id: TileId): KeptTile? =
        attempt { database ->
            val (row, tile) =
                database.rawQuery("SELECT rowid, fresh_until, etag, last_modified, data FROM tile $WHERE", id.key).use {
                    if (!it.moveToFirst()) return@attempt null
                    it.getLong(0) to KeptTile(it.getBlob(4), it.getLong(1), it.getString(2), it.getString(3))
                }
            database.execSQL("UPDATE tile SET used = ? WHERE rowid = ?", arrayOf(++uses, row))
            tile
        }

    /** Keeps a tile in place of the one before, and removes the least recently used ones beyond the limit (REG-7). */
    fun keep(id: TileId, tile: KeptTile) {
        attempt { database ->
            val bytes = tile.data?.size ?: 0
            var after = size + bytes
            database.beginTransaction()
            try {
                after -= remove(database, "SELECT rowid, size FROM tile $WHERE", id.key) { true }
                after -= remove(database, "SELECT rowid, size FROM tile ORDER BY used", null) { removed -> after - removed > limitBytes }
                val values =
                    ContentValues().apply {
                        put("z", id.z)
                        put("x", id.x)
                        put("y", id.y)
                        put("size", bytes)
                        put("used", ++uses)
                        put("fresh_until", tile.freshUntil)
                        put("etag", tile.etag)
                        put("last_modified", tile.lastModified)
                        put("data", tile.data)
                    }
                database.insertOrThrow("tile", null, values)
                database.setTransactionSuccessful()
            } finally {
                database.endTransaction()
            }
            size = after
        }
    }

    /** Removes the tiles of [query] as long as [goOn] says so for the bytes removed until then. Gives those bytes. */
    private fun remove(database: SQLiteDatabase, query: String, key: Array<String>?, goOn: (Long) -> Boolean): Long {
        var removed = 0L
        val rows = mutableListOf<Long>()
        database.rawQuery(query, key).use {
            while (goOn(removed) && it.moveToNext()) {
                rows += it.getLong(0)
                removed += it.getLong(1)
            }
        }
        for (row in rows) database.execSQL("DELETE FROM tile WHERE rowid = ?", arrayOf(row))
        return removed
    }

    private fun <T> attempt(use: (SQLiteDatabase) -> T): T? =
        try {
            use(database ?: open().also { database = it })
        } catch (_: SQLiteException) {
            // Android itself removes a database that is damaged. The next use opens it anew, or begins a new one.
            database?.close()
            database = null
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
