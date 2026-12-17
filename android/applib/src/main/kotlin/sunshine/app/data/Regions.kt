package sunshine.app.data

import android.content.ContentValues
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteException
import sunshine.app.platform.Platform
import sunshine.core.Bounds
import sunshine.core.LatLon
import sunshine.core.TileKey
import sunshine.core.ViewArea
import sunshine.core.regionElevationTiles
import sunshine.core.regionMapTiles
import sunshine.core.viewBounds

/**
 * An offline region (REG-3 to REG-6): the map view when `Settings` was opened ([area]; its centre is
 * the region's name, REG-6), its bounds, when it was added, its tiles in all and those stored or
 * known to be missing (the progress of REG-5), the bytes of its tiles, and when its download ended
 * (null while it is not complete). Ids grow with each region added; the list shows the newest first.
 */
data class Region(
    val id: Long,
    val area: ViewArea,
    val bounds: Bounds,
    val addedMs: Long,
    val tilesTotal: Int,
    val tilesDone: Int,
    val bytes: Long,
    val completedMs: Long?
) {
    /** Whether its download has ended: every tile is kept or known not to be published (REG-5). */
    val complete: Boolean get() = completedMs != null

    /**
     * Its progress in whole percent (REG-5): the tiles stored or known to be missing over all its
     * tiles, rounded down, and 100 only when it is complete (a region that lacks one tile reads 99).
     */
    val percent: Int
        get() = when {
            complete -> 100
            tilesTotal <= 0 -> 0
            else -> minOf(99, (tilesDone.toLong() * 100 / tilesTotal).toInt())
        }
}

/** One tile of a region, at its [position] in the download's order (map tiles first, REG-4), and whether it is [done]. */
data class RegionTile(val position: Int, val kind: TileKind, val key: TileKey, val done: Boolean)

/**
 * The regions' records (`regions.db`: area, zooms, state, counts, bytes, completion date) and their
 * tile lists (REG-4), with their claims in the [TileStore]. Called on `Tasks.io`.
 *
 * The database is `noBackupFilesDir/regions.db` in the layout of the harness's `StoredFormats`
 * (user_version 1): a row of `region` per region, with its area (centre, zoom, size in pt), its
 * bounds, when it was added, its tiles in all and done, their bytes and when its download ended
 * (null until then); a row of `region_tile` per tile in the download's order, the map tiles of
 * zooms 6 to 17 and then the elevation tiles with their margins (package 16's lists), `done` 1 once
 * the tile is kept or known not to be published. Each done tile is claimed by its region in the
 * tiles' index, so that it is never trimmed (REG-7); [remove] releases the claims, and the tiles
 * that no other region claims become browsed tiles (REG-6).
 *
 * Every member is thread-safe; a failure of the database is a result (null, false or nothing),
 * never an exception. After [close] the members do nothing.
 */
class Regions(private val platform: Platform, private val tiles: TileStore) : AppService {
    private val lock = Any()
    private var db: SQLiteDatabase? = null
    private var closed = false

    /** Every region, the newest first; empty where the database cannot be read. */
    fun all(): List<Region> = read(emptyList()) { db ->
        db.rawQuery("SELECT $COLUMNS FROM region ORDER BY id DESC", null).use { c ->
            val out = ArrayList<Region>(c.count)
            while (c.moveToNext()) out.add(regionAt(c))
            out
        }
    }

    /** The region [id], or null where it is not there. */
    fun region(id: Long): Region? = read(null) { db ->
        db.rawQuery("SELECT $COLUMNS FROM region WHERE id = ?", arrayOf(id.toString())).use { c ->
            if (c.moveToFirst()) regionAt(c) else null
        }
    }

    /**
     * Adds a region of [area], added at [addedMs], with the next id (the newest at the top of the
     * list, REG-3) and its tiles in the download's order, none of them done; null where it cannot be
     * written. The database gives the id and never gives a removed region's id again
     * (`AUTOINCREMENT`), so that what the list hides or a late answer marks is only that region.
     */
    fun add(area: ViewArea, addedMs: Long): Region? {
        val bounds = viewBounds(area)
        val list = tileList(bounds)
        return read(null) { db ->
            db.beginTransaction()
            try {
                val row = ContentValues().apply {
                    put("center_lat", area.center.lat)
                    put("center_lon", area.center.lon)
                    put("zoom", area.zoom)
                    put("width_pt", area.widthPt)
                    put("height_pt", area.heightPt)
                    put("south", bounds.south)
                    put("west", bounds.west)
                    put("north", bounds.north)
                    put("east", bounds.east)
                    put("added_ms", addedMs)
                    put("tiles_total", list.size)
                    put("tiles_done", 0)
                    put("bytes", 0L)
                    putNull("completed_ms")
                }
                val id = db.insertOrThrow("region", null, row)
                db.compileStatement(
                    "INSERT INTO region_tile (region_id, position, kind, z, x, y, done) VALUES (?, ?, ?, ?, ?, ?, 0)"
                ).use { insert ->
                    list.forEachIndexed { i, (kind, key) ->
                        insert.bindLong(1, id)
                        insert.bindLong(2, i.toLong())
                        insert.bindString(3, kindName(kind))
                        insert.bindLong(4, key.z.toLong())
                        insert.bindLong(5, key.x.toLong())
                        insert.bindLong(6, key.y.toLong())
                        insert.executeInsert()
                    }
                }
                db.setTransactionSuccessful()
                Region(id, area, bounds, addedMs, list.size, 0, 0L, null)
            } finally {
                db.endTransaction()
            }
        }
    }

    /** The tiles of region [regionId] in the download's order; empty where it is not there or cannot be read. */
    fun tiles(regionId: Long): List<RegionTile> = read(emptyList()) { db ->
        db.rawQuery(
            "SELECT position, kind, z, x, y, done FROM region_tile WHERE region_id = ? ORDER BY position",
            arrayOf(regionId.toString())
        ).use { c ->
            val out = ArrayList<RegionTile>(c.count)
            while (c.moveToNext()) {
                out.add(RegionTile(c.getInt(0), kindOf(c.getString(1)), TileKey(c.getInt(2), c.getInt(3), c.getInt(4)), c.getInt(5) != 0))
            }
            out
        }
    }

    /** Every region's done tiles as its claims (REG-7), for an index of the tiles built again; empty where they cannot be read. */
    fun doneTiles(): List<RegionClaim> = read(emptyList()) { db ->
        db.rawQuery("SELECT region_id, kind, z, x, y FROM region_tile WHERE done = 1", null).use { c ->
            val out = ArrayList<RegionClaim>(c.count)
            while (c.moveToNext()) {
                val key = TileKey(c.getInt(2), c.getInt(3), c.getInt(4))
                out.add(RegionClaim(c.getLong(0), kindOf(c.getString(1)), key))
            }
            out
        }
    }

    /**
     * Counts the tile at [position] of region [regionId] as done, with its [bytes] (0 for one that is
     * not published), once: a tile already done changes nothing. True where it is counted now.
     */
    fun markDone(regionId: Long, position: Int, bytes: Long): Boolean = read(false) { db ->
        db.beginTransaction()
        try {
            val changed = db.compileStatement(
                "UPDATE region_tile SET done = 1 WHERE region_id = ? AND position = ? AND done = 0"
            ).use { update ->
                update.bindLong(1, regionId)
                update.bindLong(2, position.toLong())
                update.executeUpdateDelete()
            }
            if (changed > 0) {
                db.compileStatement("UPDATE region SET tiles_done = tiles_done + 1, bytes = bytes + ? WHERE id = ?").use { update ->
                    update.bindLong(1, bytes)
                    update.bindLong(2, regionId)
                    update.executeUpdateDelete()
                }
            }
            db.setTransactionSuccessful()
            changed > 0
        } finally {
            db.endTransaction()
        }
    }

    /** Region [regionId]'s download ended at [atMs] (REG-5); a region that ended before keeps its date. True where it is written. */
    fun complete(regionId: Long, atMs: Long): Boolean = read(false) { db ->
        db.compileStatement("UPDATE region SET completed_ms = ? WHERE id = ? AND completed_ms IS NULL").use { update ->
            update.bindLong(1, atMs)
            update.bindLong(2, regionId)
            update.executeUpdateDelete()
        }
        true
    }

    /**
     * Removes region [regionId] (REG-6): its record and tile list go, then its claims, so that its
     * tiles that no other region claims become browsed tiles, trimmed to the limit (REG-7). False
     * where the record could not be removed; then nothing has changed.
     */
    fun remove(regionId: Long): Boolean {
        val removed = read(false) { db ->
            db.beginTransaction()
            try {
                db.delete("region_tile", "region_id = ?", arrayOf(regionId.toString()))
                db.delete("region", "id = ?", arrayOf(regionId.toString()))
                db.setTransactionSuccessful()
                true
            } finally {
                db.endTransaction()
            }
        }
        if (removed) tiles.release(regionId)
        return removed
    }

    override fun close() {
        synchronized(lock) {
            closed = true
            try {
                db?.close()
            } catch (_: RuntimeException) {
                // Closing what may already be broken: nothing to keep.
            }
            db = null
        }
    }

    // --- the database ---------------------------------------------------------------------------------------

    /** Runs [block] on the open database under the lock; [fallback] where it cannot be had or fails. */
    private fun <T> read(fallback: T, block: (SQLiteDatabase) -> T): T = synchronized(lock) {
        val open = open() ?: return fallback
        try {
            block(open)
        } catch (_: SQLiteException) {
            fallback
        } catch (_: IllegalStateException) {
            fallback
        }
    }

    /** The database, opened at the first use with the tables of `StoredFormats`; null once closed or where it cannot be opened. Under [lock]. */
    private fun open(): SQLiteDatabase? {
        if (closed) return null
        db?.let { return it }
        return try {
            platform.storage.database(REGIONS_DB, noBackup = true).also { opened ->
                for (sql in SCHEMA) opened.execSQL(sql)
                if (opened.version == 0) opened.version = VERSION
                db = opened
            }
        } catch (_: SQLiteException) {
            null
        } catch (_: IllegalStateException) {
            null
        }
    }

    private fun regionAt(c: android.database.Cursor): Region = Region(
        id = c.getLong(0),
        area = ViewArea(LatLon(c.getDouble(1), c.getDouble(2)), c.getDouble(3), c.getDouble(4), c.getDouble(5)),
        bounds = Bounds(c.getDouble(6), c.getDouble(7), c.getDouble(8), c.getDouble(9)),
        addedMs = c.getLong(10),
        tilesTotal = c.getInt(11),
        tilesDone = c.getInt(12),
        bytes = c.getLong(13),
        completedMs = if (c.isNull(14)) null else c.getLong(14)
    )

    companion object {
        /** The database's file in `noBackupFilesDir` (`StoredFormats`). */
        const val REGIONS_DB = "regions.db"
        private const val VERSION = 1
        private const val COLUMNS =
            "id, center_lat, center_lon, zoom, width_pt, height_pt, south, west, north, east, added_ms, tiles_total, tiles_done, bytes, completed_ms"

        /** The tables of `StoredFormats` (the harness writes and reads the same). */
        private val SCHEMA = listOf(
            "CREATE TABLE IF NOT EXISTS region (id INTEGER PRIMARY KEY AUTOINCREMENT, center_lat REAL NOT NULL, " +
                "center_lon REAL NOT NULL, zoom REAL NOT NULL, width_pt REAL NOT NULL, height_pt REAL NOT NULL, " +
                "south REAL NOT NULL, west REAL NOT NULL, north REAL NOT NULL, east REAL NOT NULL, added_ms INTEGER NOT NULL, " +
                "tiles_total INTEGER NOT NULL, tiles_done INTEGER NOT NULL, bytes INTEGER NOT NULL, completed_ms INTEGER)",
            "CREATE TABLE IF NOT EXISTS region_tile (region_id INTEGER NOT NULL, position INTEGER NOT NULL, kind TEXT NOT NULL, " +
                "z INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, done INTEGER NOT NULL, PRIMARY KEY (region_id, position))"
        )

        /** The tiles of a region of [bounds] in the download's order: its map tiles, then its elevation tiles (REG-4, package 16). */
        fun tileList(bounds: Bounds): List<Pair<TileKind, TileKey>> = regionMapTiles(bounds).map { TileKind.MAP to it }.toList() +
            regionElevationTiles(bounds).map { TileKind.ELEVATION to it }.toList()

        /** The kind's name in the database (`map`, `elevation`), as the tiles' folders name it. */
        fun kindName(kind: TileKind): String = if (kind == TileKind.MAP) "map" else "elevation"

        private fun kindOf(name: String): TileKind = if (name == "map") TileKind.MAP else TileKind.ELEVATION
    }
}
