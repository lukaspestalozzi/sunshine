package com.sunshine.app

import android.content.ContentValues
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import java.io.File

/**
 * A tile as the server gave it (NETW-5).
 *
 * @property data nothing for a tile that is not published
 * @property freshUntil in ms since 1970, in UTC
 * @property isOfRegion whether a region needs it
 */
class KeptTile(
    val data: ByteArray?,
    val freshUntil: Long,
    val etag: String?,
    val lastModified: String?,
    val isOfRegion: Boolean = false,
) {
    /** What it means for the app. */
    fun answer(origin: Origin) = if (data == null) TileAnswer.NotPublished else TileAnswer.Tile(data, origin)
}

/** How far a removal in steps has come. */
enum class Step {
    MORE,
    DONE,
    FAILED,
}

/**
 * The tiles of one server that the phone keeps (REG-1, KEEP-1, KEEP-2). It belongs to the thread of the server's gate.
 * The iPhone has the same store in `TileStore.swift`.
 *
 * On a failure, a tile that can't be read is not kept, and one that can't be written is used without being kept.
 *
 * @param opened called each time the file is opened, also when a new one takes the place of a damaged one
 */
class TileStore(file: File, limitBytes: Long, private val opened: () -> Unit = {}) {
    /** For the tiles that no region needs (REG-7). What is beyond a lower one goes with [shrink]. */
    var limitBytes = limitBytes

    /** The regions that need tiles. */
    private var regions = listOf<RegionTiles>()
    /** How many tiles of each region are there or known to be missing, by its id. */
    val counts = mutableMapOf<Long, Int>()

    private val database =
        Database(file) { database ->
            for (statement in TABLES) database.execSQL(statement)
            browsedBytes = database.number("SELECT total(size) FROM tile WHERE used < $OF_REGION")
            regionBytes = database.number("SELECT total(size) FROM tile WHERE used >= $OF_REGION")
            val last = database.number("SELECT max(used) FROM tile WHERE used < $OF_REGION")
            uses = maxOf(FIRST_USE, last, database.number("SELECT max(used) FROM tile") - OF_REGION)
            count(database)
            opened()
        }
    /** The bytes of the tiles that no region needs, and of the others. */
    private var browsedBytes = 0L
    private var regionBytes = 0L
    /** Counts the uses, so that the tile with the lowest number is the least recently used one. */
    private var uses = FIRST_USE
    /** The last use of the marked tile up to which [releaseStrays] has come. */
    private var checkedUse = OF_REGION - 1

    /** The bytes of all tiles, once the file is open. */
    val bytes
        get() = browsedBytes + regionBytes

    /** The tile, if it is kept. It then counts as used. */
    fun find(id: TileId): KeptTile? {
        val (row, tile) =
            database.attempt { database ->
                database.rawQuery("SELECT rowid, used, fresh_until, etag, last_modified, data FROM tile $WHERE", id.key).use {
                    if (!it.moveToFirst()) return@use null
                    it.getLong(0) to KeptTile(it.getBlob(5), it.getLong(2), it.getString(3), it.getString(4), it.getLong(1) >= OF_REGION)
                }
            } ?: return null
        // On a full phone this fails, and the tile is there all the same.
        database.attempt { it.execSQL("UPDATE tile SET used = ? WHERE rowid = ?", arrayOf(nextUse(tile.isOfRegion), row)) }
        return tile
    }

    /**
     * Keeps a tile in place of the one before, and removes the least recently used ones beyond the limit (REG-7).
     *
     * Each statement stands for itself: when one fails, the store is right as it is then.
     *
     * @return whether it is kept
     */
    fun keep(id: TileId, tile: KeptTile): Boolean =
        database.attempt { database ->
            val replaced = database.row("SELECT rowid, size, used FROM tile $WHERE", *id.key)
            val isOfRegion = regions.any { id in it }
            val size = (tile.data?.size ?: 0).toLong()
            // The rows of a table begin at 1.
            if (!isOfRegion) database.makeRoom(limitBytes - size + (replaced?.browsedSize ?: 0), spared = replaced?.id ?: 0)
            val values =
                ContentValues().apply {
                    put("z", id.z)
                    put("x", id.x)
                    put("y", id.y)
                    put("size", size)
                    put("used", nextUse(isOfRegion))
                    put("fresh_until", tile.freshUntil)
                    put("etag", tile.etag)
                    put("last_modified", tile.lastModified)
                    put("data", tile.data)
                }
            database.replaceOrThrow("tile", null, values)
            if (replaced != null) book(-replaced.size, replaced.isOfRegion)
            else for (region in regions) if (id in region) counts.merge(region.id, 1, Int::plus)
            book(size, isOfRegion)
            true
        } ?: false

    /** Removes some of the tiles that are beyond the limit. */
    fun shrink(): Step = shrink(limitBytes)

    /** Removes some of the tiles that no region needs, all of them in the end. */
    fun clear(): Step {
        if (regions.isNotEmpty()) return shrink(NOTHING)
        // Without regions, this also works on a full phone and with a damaged file.
        if (!database.clear()) return Step.FAILED
        browsedBytes = 0
        regionBytes = 0
        return Step.DONE
    }

    /** From now on, these regions need tiles. Those of a region that is gone stay marked until [release]. */
    fun need(regions: List<RegionTiles>) {
        this.regions = regions
        database.attempt(::count)
    }

    /** Whether a tile is there, or known to be missing. */
    fun has(id: TileId): Boolean = database.attempt { it.number("SELECT count(*) FROM tile $WHERE", *id.key) > 0 } ?: false

    /** What is there of a column, in bytes, and which of its tiles aren't. */
    class Column(val missing: List<TileId>, val bytes: Long)

    /** Looks at a column that a region needs. What is there stays from now on. Gives nothing on a failure. */
    fun claim(column: TileRange): Column? =
        database.attempt { database ->
            val rows =
                database.rawQuery("SELECT y, size, used FROM tile $WITHIN", column.key).use {
                    buildList { while (it.moveToNext()) add(it.row()) }
                }
            val browsed = rows.sumOf { it.browsedSize }
            if (rows.any { !it.isOfRegion }) {
                database.execSQL("UPDATE tile SET used = used + $OF_REGION $WITHIN AND used < $OF_REGION", column.key)
                book(-browsed, isOfRegion = false)
                book(browsed, isOfRegion = true)
            }
            val there = rows.map { it.id.toInt() }.toSet()
            Column((column.north..column.south).filter { it !in there }.map { TileId(column.z, column.west, it) }, rows.sumOf { it.size })
        }

    /** What is there of a column stays from now on, as long as this region needs it. Says whether that worked. */
    fun mark(id: Long, column: TileRange): Boolean = id in counts && claim(column) != null

    /**
     * No region that is gone needs a column any more. What no other region needs either counts for the limit from now on.
     *
     * @return whether that worked
     */
    fun release(column: TileRange): Boolean =
        database.attempt { database ->
            val others = regions.flatMap { it.ranges }.filter { it.z == column.z && column.west in it.west..it.east }
            val which = "$WITHIN AND used >= $OF_REGION" + others.joinToString("") { " AND y NOT BETWEEN ${it.north} AND ${it.south}" }
            val released = database.number("SELECT total(size) FROM tile $which", *column.key)
            database.execSQL("UPDATE tile SET used = used - $OF_REGION $which", column.key)
            book(-released, isOfRegion = true)
            book(released, isOfRegion = false)
            true
        } ?: false

    /**
     * Releases some of the tiles that are marked although no region needs them: the list of regions couldn't be written, and
     * the next start didn't know the region any more.
     */
    fun releaseStrays(): Step =
        database.attempt { database ->
            val marked =
                database.rawQuery("SELECT used, z, x, y FROM tile WHERE used > ? ORDER BY used LIMIT $MOST_AT_ONCE", arrayOf("$checkedUse")).use {
                    buildList { while (it.moveToNext()) add(it.getLong(0) to TileId(it.getInt(1), it.getInt(2), it.getInt(3))) }
                }
            for ((use, id) in marked) {
                if (regions.none { id in it } && !release(TileRange(id.z, id.x, id.y, id.x, id.y))) return@attempt Step.FAILED
                checkedUse = use
            }
            if (marked.size < MOST_AT_ONCE) Step.DONE else Step.MORE
        } ?: Step.FAILED

    /** What was done until now also outlasts a loss of the phone's power, and a file with less in it gets smaller. */
    fun settle() {
        database.attempt { database -> database.rawQuery("PRAGMA wal_checkpoint(TRUNCATE)", null).use { it.moveToFirst() } }
    }

    /** @property id its number, or that of its tile in the column */
    private class Row(val id: Long, val size: Long, val isOfRegion: Boolean) {
        val browsedSize
            get() = if (isOfRegion) 0 else size
    }

    private fun nextUse(isOfRegion: Boolean) = ++uses + if (isOfRegion) OF_REGION else 0

    private fun count(database: SQLiteDatabase) {
        counts.clear()
        for (one in regions) counts[one.id] = one.ranges.sumOf { database.number("SELECT count(*) FROM tile $WITHIN", *it.key) }.toInt()
    }

    private fun book(bytes: Long, isOfRegion: Boolean) {
        if (isOfRegion) regionBytes += bytes else browsedBytes += bytes
    }

    private fun shrink(limit: Long): Step =
        database.attempt { database ->
            if (browsedBytes <= limit) return@attempt Step.DONE
            if (database.makeRoom(limit)) return@attempt Step.MORE
            // Some may lie in a region that is just being marked.
            count(database)
            settle()
            Step.DONE
        } ?: Step.FAILED

    /**
     * Removes the least recently used tiles that no region needs, until they are within a limit, but only so many that nobody
     * waits long.
     *
     * @return whether it has to go on
     */
    private fun SQLiteDatabase.makeRoom(limit: Long, spared: Long = 0): Boolean {
        repeat(MOST_AT_ONCE) {
            if (browsedBytes <= limit) return false
            val oldest =
                row("SELECT rowid, size, used FROM tile WHERE used < $OF_REGION AND rowid != ? ORDER BY used LIMIT 1", "$spared")
                    ?: return false
            execSQL("DELETE FROM tile WHERE rowid = ?", arrayOf(oldest.id))
            browsedBytes -= oldest.size
        }
        return browsedBytes > limit
    }

    private fun SQLiteDatabase.row(query: String, vararg key: String): Row? =
        rawQuery(query, key).use { if (it.moveToFirst()) it.row() else null }

    private fun Cursor.row() = Row(getLong(0), getLong(1), getLong(2) >= OF_REGION)

    private fun SQLiteDatabase.number(query: String, vararg key: String): Long =
        rawQuery(query, key).use {
            it.moveToFirst()
            it.getLong(0)
        }

    private companion object {
        const val WHERE = "WHERE z = ? AND x = ? AND y = ?"
        const val WITHIN = "WHERE z = ? AND x BETWEEN ? AND ? AND y BETWEEN ? AND ?"

        const val MOST_AT_ONCE = 100

        /** Less than the size of no tile at all, so that those that aren't published go, too. */
        const val NOTHING = -1L

        /**
         * The last use of a tile that a region needs is this much higher. So they come after all others, and the limit finds
         * what it may remove without looking at them.
         */
        const val OF_REGION = 1L shl 62

        /**
         * A number with as many bytes as those of regions: the phone then changes one in its place, and doesn't write the
         * whole tile again. Up to 0.13, the uses were counted from 1.
         */
        const val FIRST_USE = 1L shl 61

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

        val TileRange.key
            get() = arrayOf("$z", "$west", "$east", "$north", "$south")
    }
}
