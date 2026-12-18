package sunshine.app.data

import android.content.ContentValues
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteException
import java.io.File
import java.io.IOException
import java.util.concurrent.atomic.AtomicLongArray
import org.json.JSONException
import org.json.JSONObject
import sunshine.app.platform.Platform
import sunshine.app.testhook.KeptTileKind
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

    /** Whether it is fresh at [nowMs] (NETW-5). */
    fun freshAt(nowMs: Long): Boolean = isFresh(headers, receivedMs, nowMs)

    /** The first instant at which it is no longer fresh (NETW-5). */
    val freshUntilMs: Long get() = freshUntilMs(headers, receivedMs)
}

/** What the index holds of a kept tile, without reading its body. */
class StoredInfo(val notPublished: Boolean, val size: Long, val headers: Map<String, String>, val receivedMs: Long, val lastUsedMs: Long) {
    /** Whether it is fresh at [nowMs] (NETW-5). */
    fun freshAt(nowMs: Long): Boolean = isFresh(headers, receivedMs, nowMs)

    /** The first instant at which it is no longer fresh (NETW-5). */
    val freshUntilMs: Long get() = freshUntilMs(headers, receivedMs)

    /** The headers of a conditional request that revalidates it (NETW-5); empty when it has no validator. */
    fun validators(): Map<String, String> = conditionalHeaders(headers)
}

/** A region's claim on a tile (REG-7). */
data class RegionClaim(val regionId: Long, val kind: TileKind, val key: TileKey)

/** The space that kept tiles take, in bytes of their data: of each kind, and of that the browsed tiles (KEEP-4, REG-2, REG-7). */
data class Sizes(val map: Long, val elevation: Long, val browsedMap: Long, val browsedElevation: Long)

/**
 * The tiles kept on the device (REG-1, KEEP-1, KEEP-2, KEEP-4, REG-7; design D4.7, D9 gap 6), in the
 * layout of the harness's `StoredFormats`: each body is the file `tiles/<kind>/<z>/<x>/<y>` in
 * `noBackupFiles` (KEEP-1, PRIVACY-3), written whole (temporary file, sync, rename: KEEP-2), and the
 * index is the database `tiles.db` with a row per tile (its size, validators and headers, when it
 * was received and last used, "not published") and the claims of the regions.
 *
 * - **At the start** (the first use in a graph) a file without a row, a temporary file that a write
 *   left, and a row without its file are dropped; an index that cannot be opened, or is not there,
 *   is built again from the files, which are then kept as received at 0 and without headers
 *   (expired: fetched again when needed online, used whatever their age offline).
 * - **Browsed tiles** are those that no region claims. After each write, and after [release], each
 *   kind's browsed tiles are trimmed to the `Browsed tiles limit` of the settings (or the last
 *   [trim]'s), the least recently used first; a claimed tile is never trimmed (REG-7).
 * - **Sizes** count the tiles' data, the bodies' bytes, not the space they take (KEEP-4).
 * - A write that fails (the device is full, the process ends: REG-1, KEEP-2) keeps nothing and
 *   returns false; the tile is used anyway. After [close] every call does nothing.
 *
 * Called on `Tasks.io` or a compute thread, never on the main thread; thread-safe.
 */
class TileStore(private val platform: Platform, private val regionTiles: () -> List<RegionClaim> = { emptyList() }) : AppService {
    private val lock = Any()
    private val stripes = Array(STRIPES) { Any() }
    private var db: SQLiteDatabase? = null
    private var opened = false
    private var closed = false

    /** Bytes of all tiles and of the browsed tiles, per kind, kept up to date with the index. */
    private val total = LongArray(2)
    private val browsed = LongArray(2)

    @Volatile private var limitBytes: Long = -1

    /** The rows put so far, per kind ([puts]). */
    private val putCount = AtomicLongArray(2)

    /**
     * How many tiles of [kind] were kept so far (each row put counts, also a tile kept again): while
     * it is unchanged, a tile that [info] found not kept is still not kept. Does not wait.
     */
    fun puts(kind: TileKind): Long = putCount.get(kind.ordinal)

    /**
     * The kept tile, or null where none is kept. Its body is read from storage (step 248). The tile's
     * lock, which [write] and [remove] hold too, is held from its row to its body, so that both are
     * of one answer and a row without its file that it drops is the row it read.
     */
    fun read(kind: TileKind, key: TileKey): Stored? = synchronized(stripe(kind, key)) {
        val row = synchronized(lock) { index()?.let { row(it, kind, key) } } ?: return null
        if (row.notPublished) return Stored(null, row.headers, row.receivedMs)
        val bytes = platform.storage.readWhole(file(kind, key))
        if (bytes == null) {
            // A row without its file: the tile is not kept (D9 gap 6).
            synchronized(lock) { index()?.let { dropRow(it, kind, key) } }
            return null
        }
        platform.hook?.keptTileRead(if (kind == TileKind.MAP) KeptTileKind.MAP else KeptTileKind.ELEVATION, key, platform.clock.nowMs())
        Stored(bytes, row.headers, row.receivedMs)
    }

    /** What the index holds of the tile, without its body; null where none is kept. */
    fun info(kind: TileKind, key: TileKey): StoredInfo? = synchronized(lock) { index()?.let { row(it, kind, key) } }

    /**
     * Keeps an answer, 200 with its body or 404 as "not published", whole or not at all; false where
     * it could not be kept (REG-1) or is no such answer. [claimBy] has a region claim it at once.
     */
    fun write(kind: TileKind, key: TileKey, answer: Outcome.Answer, receivedMs: Long): Boolean = write(kind, key, answer, receivedMs, null)

    /** As [write], claimed by the region [claimBy] when it is not null (REG-7: a region's tile is never browsed). */
    fun write(kind: TileKind, key: TileKey, answer: Outcome.Answer, receivedMs: Long, claimBy: Long?): Boolean {
        if (answer.status != 200 && answer.status != NOT_FOUND) return false
        val body = if (answer.status == 200) answer.body else null
        val headers = answer.headers.entries.associate { it.key.lowercase(java.util.Locale.ROOT) to it.value }
        val written =
            synchronized(stripe(kind, key)) {
                // The index is open (and the start's tidying done) before the file is written.
                if (synchronized(lock) { index() } == null) return false
                val file = file(kind, key)
                try {
                    if (body != null) {
                        platform.storage.writeWhole(file, body)
                    } else if (!platform.storage.delete(file)) {
                        return false
                    }
                } catch (_: IOException) {
                    return false
                }
                synchronized(lock) {
                    val index = index()
                    val ok = index != null && putRow(index, kind, key, body?.size?.toLong(), headers, receivedMs, claimBy)
                    if (!ok && body != null) platform.storage.delete(file)
                    ok
                }
            }
        if (written) trimKind(kind)
        return written
    }

    /**
     * A 304 makes the kept tile fresh again (NETW-5): its headers take those of the 304, and it counts
     * as received at [receivedMs]. Only the answer that was revalidated, the one whose validators were
     * [sent]: one kept meanwhile by another request (a region's) keeps its own headers and age.
     */
    fun refresh(kind: TileKind, key: TileKey, sent: Map<String, String>, headers: Map<String, String>, receivedMs: Long): Boolean =
        synchronized(lock) {
            val index = index() ?: return false
            val row = row(index, kind, key) ?: return false
            if (row.validators() != sent) return false
            val merged = LinkedHashMap(row.headers)
            for ((name, value) in headers) merged[name.lowercase(java.util.Locale.ROOT)] = value
            val values = ContentValues().apply {
                put("headers", JSONObject(merged as Map<*, *>).toString())
                put("received_ms", receivedMs)
                put("last_used_ms", receivedMs)
            }
            guarded(false) { index.update("tile", values, WHERE_TILE, args(kind, key)) > 0 }
        }

    /** Marks a tile as used now, for the trimming of browsed tiles (REG-7). */
    fun touch(kind: TileKind, key: TileKey) {
        synchronized(lock) {
            val index = index() ?: return
            val values = ContentValues().apply { put("last_used_ms", platform.clock.nowMs()) }
            guarded(Unit) { index.update("tile", values, WHERE_TILE, args(kind, key)) }
        }
    }

    /** A region claims a tile: it is never trimmed while claimed (REG-7). */
    fun claim(regionId: Long, kind: TileKind, key: TileKey) {
        synchronized(lock) {
            val index = index() ?: return
            guarded(Unit) { addClaim(index, regionId, kind, key) }
        }
    }

    /** A region's claims end; its tiles that no other region claims become browsed tiles (REG-6), trimmed to the limit. */
    fun release(regionId: Long) {
        synchronized(lock) {
            val index = index() ?: return
            guarded(Unit) {
                index.delete("claim", "region_id = ?", arrayOf(regionId.toString()))
                recount(index)
            }
        }
        trimKind(TileKind.MAP)
        trimKind(TileKind.ELEVATION)
    }

    /** Whether a region claims the tile. */
    fun claimed(kind: TileKind, key: TileKey): Boolean = synchronized(lock) {
        index()?.let { guarded(false) { isClaimed(it, kind, key) } }
            ?: false
    }

    fun sizes(): Sizes = synchronized(lock) {
        index()
        Sizes(total[MAP], total[ELEVATION], browsed[MAP], browsed[ELEVATION])
    }

    /** The limit of each kind's browsed tiles now, in bytes (REG-7, CFG-1). */
    fun limit(): Long = synchronized(lock) {
        index()
        limitBytes
    }

    /** Trims each kind's browsed tiles to the limit, the least recently used first (REG-7); the limit holds from now on. */
    fun trim(limitBytes: Long) {
        synchronized(lock) {
            index()
            this.limitBytes = limitBytes
        }
        trimKind(TileKind.MAP)
        trimKind(TileKind.ELEVATION)
    }

    /** Removes every browsed tile, kept bodies and "not published" alike; false where some could not be removed (REG-7, step 41). */
    fun clearBrowsed(): Boolean {
        var all = true
        for (kind in TileKind.entries) {
            val keys =
                synchronized(lock) {
                    index()?.let { guarded(emptyList()) { browsedKeys(it, kind, Int.MAX_VALUE, includeNotPublished = true) } }
                }
                    ?: return false
            for ((key, _) in keys) if (!remove(kind, key)) all = false
        }
        return all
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

    // --- the index ---------------------------------------------------------------------------------------------

    private fun file(kind: TileKind, key: TileKey): File =
        File(platform.storage.noBackupFiles, "$TILES/${folder(kind)}/${key.z}/${key.x}/${key.y}")

    private fun stripe(kind: TileKind, key: TileKey): Any = stripes[Math.floorMod((key.hashCode() * 31 + kind.ordinal), STRIPES)]

    /** The open index, opened at the first use (the start, D9 gap 6); null once closed or where it cannot be had. Under [lock]. */
    private fun index(): SQLiteDatabase? {
        if (closed) return null
        if (opened) return db
        opened = true
        if (limitBytes < 0) limitBytes = settingsLimit()
        db = openIndex()
        db?.let { index ->
            guarded(Unit) {
                tidy(index)
                recount(index)
            }
        }
        return db
    }

    /** The `Browsed tiles limit` stored in the settings (CFG-1), or its default where they cannot be read (STATE-4). */
    private fun settingsLimit(): Long {
        val mib = try {
            SettingsFormat.fromEntries(platform.storage.preferences(SettingsFormat.PREFERENCES).all).browsedLimitMiB
        } catch (_: RuntimeException) {
            StoredSettings().browsedLimitMiB
        }
        return mib * MIB
    }

    /**
     * Opens the index. One that cannot be opened is deleted; one that is not there (also one that
     * SQLite replaced because it was damaged) is built again from the files (D9 gap 6).
     */
    private fun openIndex(): SQLiteDatabase? {
        val (first, had) = tryOpen() ?: run {
            for (suffix in listOf("", "-journal", "-wal", "-shm")) {
                platform.storage.delete(
                    File(
                        platform.storage.noBackupFiles,
                        TILES_DB + suffix
                    )
                )
            }
            tryOpen() ?: return null
        }
        if (!had) guarded(Unit) { rebuild(first) }
        return first
    }

    /** The open index and whether it held the tiles' table before; null where it cannot be opened. */
    private fun tryOpen(): Pair<SQLiteDatabase, Boolean>? {
        var index: SQLiteDatabase? = null
        return try {
            index = platform.storage.database(TILES_DB, noBackup = true)
            val had = index.rawQuery("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'tile'", null).use { it.moveToFirst() }
            for (sql in SCHEMA) index.execSQL(sql)
            if (index.version == 0) index.version = VERSION
            index.rawQuery("SELECT COUNT(*) FROM tile", null).use { it.moveToFirst() }
            index to had
        } catch (_: SQLiteException) {
            try {
                index?.close()
            } catch (_: RuntimeException) {
                // Closing a broken index.
            }
            null
        } catch (_: IllegalStateException) {
            null
        }
    }

    /**
     * Rows for the files that lie in the tiles' folders, without validators, as received at 0, and the
     * regions' claims on their done tiles ([regionTiles]), so that no region's tile is browsed or
     * trimmed (REG-7). A region's tile known not to be published has no file and stays unknown.
     */
    private fun rebuild(index: SQLiteDatabase) {
        index.beginTransaction()
        try {
            for ((kind, key, file) in tileFiles()) {
                putRow(index, kind, key, file.length(), emptyMap(), 0, null)
            }
            for (c in regionTiles()) {
                index.insertWithOnConflict("claim", null, claimValues(c.regionId, c.kind, c.key), SQLiteDatabase.CONFLICT_IGNORE)
            }
            index.setTransactionSuccessful()
        } finally {
            index.endTransaction()
        }
    }

    /** Drops a file without a row, a temporary file that a write left and a row without its file (D9 gap 6). */
    private fun tidy(index: SQLiteDatabase) {
        val kept = HashSet<String>()
        index.rawQuery("SELECT kind, z, x, y FROM tile WHERE not_published = 0", null).use { c ->
            while (c.moveToNext()) kept.add("${c.getString(0)}/${c.getInt(1)}/${c.getInt(2)}/${c.getInt(3)}")
        }
        val found = HashSet<String>()
        val root = File(platform.storage.noBackupFiles, TILES)
        if (root.isDirectory) {
            root.walkBottomUp().forEach { f ->
                if (!f.isFile) return@forEach
                val name = tileName(root, f)
                when {
                    name == null -> platform.storage.delete(f)
                    name !in kept -> platform.storage.delete(f)
                    else -> found.add(name)
                }
            }
        }
        val missing = kept - found
        if (missing.isEmpty()) return
        index.beginTransaction()
        try {
            for (name in missing) {
                val (kind, z, x, y) = name.split('/')
                index.delete("tile", WHERE_TILE, arrayOf(kind, z, x, y))
            }
            index.setTransactionSuccessful()
        } finally {
            index.endTransaction()
        }
    }

    /** `kind/z/x/y` of a tile's file below [root], or null for any other file. */
    private fun tileName(root: File, file: File): String? {
        val parts = file.relativeTo(root).path.split(File.separatorChar)
        if (parts.size != 4 || parts[0] !in FOLDERS) return null
        val numbers = parts.drop(1).map { it.toIntOrNull()?.takeIf { n -> n >= 0 && n.toString() == it } ?: return null }
        return "${parts[0]}/${numbers[0]}/${numbers[1]}/${numbers[2]}"
    }

    private fun tileFiles(): List<Triple<TileKind, TileKey, File>> {
        val root = File(platform.storage.noBackupFiles, TILES)
        if (!root.isDirectory) return emptyList()
        return root.walkTopDown().filter { it.isFile }.mapNotNull { f ->
            val name = tileName(root, f) ?: return@mapNotNull null
            val (kind, z, x, y) = name.split('/')
            Triple(kindOf(kind), TileKey(z.toInt(), x.toInt(), y.toInt()), f)
        }.toList()
    }

    private fun row(index: SQLiteDatabase, kind: TileKind, key: TileKey): StoredInfo? = guarded(null) {
        index.rawQuery(
            "SELECT not_published, size, headers, received_ms, last_used_ms FROM tile WHERE $WHERE_TILE",
            args(kind, key)
        ).use { c ->
            if (!c.moveToFirst()) return@use null
            StoredInfo(c.getInt(0) != 0, c.getLong(1), headers(c.getString(2)), c.getLong(3), c.getLong(4))
        }
    }

    private fun headers(json: String?): Map<String, String> = try {
        val o = JSONObject(json ?: "{}")
        o.keys().asSequence().associate { it.lowercase(java.util.Locale.ROOT) to o.optString(it) }
    } catch (_: JSONException) {
        emptyMap()
    }

    private fun isClaimed(index: SQLiteDatabase, kind: TileKind, key: TileKey): Boolean =
        index.rawQuery("SELECT 1 FROM claim WHERE $WHERE_TILE LIMIT 1", args(kind, key)).use { it.moveToFirst() }

    /** Inserts or replaces a row; [size] null for "not published". Keeps the totals. False where the index refused it. */
    private fun putRow(
        index: SQLiteDatabase,
        kind: TileKind,
        key: TileKey,
        size: Long?,
        headers: Map<String, String>,
        receivedMs: Long,
        claimBy: Long?
    ): Boolean = guarded(false) {
        val old = row(index, kind, key)?.size ?: 0
        val wasClaimed = isClaimed(index, kind, key)
        val values = ContentValues().apply {
            put("kind", folder(kind))
            put("z", key.z)
            put("x", key.x)
            put("y", key.y)
            put("not_published", if (size == null) 1 else 0)
            put("size", size ?: 0)
            put("received_ms", receivedMs)
            put("last_used_ms", receivedMs)
            put("headers", JSONObject(headers as Map<*, *>).toString())
        }
        index.insertWithOnConflict("tile", null, values, SQLiteDatabase.CONFLICT_REPLACE)
        putCount.incrementAndGet(kind.ordinal)
        if (claimBy != null) index.insertWithOnConflict("claim", null, claimValues(claimBy, kind, key), SQLiteDatabase.CONFLICT_IGNORE)
        val new = size ?: 0
        total[kind.ordinal] += new - old
        val before = if (wasClaimed) 0 else old
        val after = if (wasClaimed || claimBy != null) 0 else new
        browsed[kind.ordinal] += after - before
        true
    }

    private fun addClaim(index: SQLiteDatabase, regionId: Long, kind: TileKind, key: TileKey) {
        val wasClaimed = isClaimed(index, kind, key)
        index.insertWithOnConflict("claim", null, claimValues(regionId, kind, key), SQLiteDatabase.CONFLICT_IGNORE)
        if (!wasClaimed) browsed[kind.ordinal] -= row(index, kind, key)?.size ?: 0
    }

    private fun claimValues(regionId: Long, kind: TileKind, key: TileKey) = ContentValues().apply {
        put("region_id", regionId)
        put("kind", folder(kind))
        put("z", key.z)
        put("x", key.x)
        put("y", key.y)
    }

    private fun dropRow(index: SQLiteDatabase, kind: TileKind, key: TileKey) {
        guarded(Unit) {
            val row = row(index, kind, key) ?: return@guarded
            val claimed = isClaimed(index, kind, key)
            index.delete("tile", WHERE_TILE, args(kind, key))
            total[kind.ordinal] -= row.size
            if (!claimed) browsed[kind.ordinal] -= row.size
        }
    }

    private fun recount(index: SQLiteDatabase) {
        total.fill(0)
        browsed.fill(0)
        index.rawQuery("SELECT kind, SUM(size) FROM tile GROUP BY kind", null).use { c ->
            while (c.moveToNext()) total[kindOf(c.getString(0)).ordinal] = c.getLong(1)
        }
        index.rawQuery("SELECT kind, SUM(size) FROM tile t WHERE $NOT_CLAIMED GROUP BY kind", null).use { c ->
            while (c.moveToNext()) browsed[kindOf(c.getString(0)).ordinal] = c.getLong(1)
        }
    }

    /** Up to [limit] browsed tiles of [kind], the least recently used first, with their sizes. */
    private fun browsedKeys(index: SQLiteDatabase, kind: TileKind, limit: Int, includeNotPublished: Boolean): List<Pair<TileKey, Long>> {
        val published = if (includeNotPublished) "" else "AND not_published = 0"
        val sql = "SELECT z, x, y, size FROM tile t WHERE kind = ? $published AND $NOT_CLAIMED " +
            "ORDER BY last_used_ms, received_ms LIMIT $limit"
        return index.rawQuery(sql, arrayOf(folder(kind))).use { c ->
            val list = ArrayList<Pair<TileKey, Long>>()
            while (c.moveToNext()) list.add(TileKey(c.getInt(0), c.getInt(1), c.getInt(2)) to c.getLong(3))
            list
        }
    }

    /** Trims [kind]'s browsed tiles to the limit, the least recently used first (REG-7). */
    private fun trimKind(kind: TileKind) {
        val skipped = HashSet<TileKey>()
        while (true) {
            val batch = synchronized(lock) {
                val index = index() ?: return
                if (browsed[kind.ordinal] <= limitBytes) return
                guarded(emptyList()) { browsedKeys(index, kind, TRIM_BATCH + skipped.size, includeNotPublished = false) }
            }.filter { it.first !in skipped }
            if (batch.isEmpty()) return
            for ((key, _) in batch) {
                if (synchronized(lock) { browsed[kind.ordinal] <= limitBytes }) return
                if (!remove(kind, key)) skipped.add(key)
            }
        }
    }

    /** Removes a browsed tile, its file and then its row; false where its file stays. */
    private fun remove(kind: TileKind, key: TileKey): Boolean = synchronized(stripe(kind, key)) {
        synchronized(lock) {
            val index = index() ?: return false
            if (guarded(true) { isClaimed(index, kind, key) }) return true
            if (!platform.storage.delete(file(kind, key))) return false
            dropRow(index, kind, key)
            true
        }
    }

    /** Runs [block] on the index; a failure of the index (full, broken, closed meanwhile) gives [otherwise]. */
    private inline fun <T> guarded(otherwise: T, block: () -> T): T = try {
        block()
    } catch (_: SQLiteException) {
        otherwise
    } catch (_: IllegalStateException) {
        otherwise
    }

    private companion object {
        const val TILES = "tiles"
        const val TILES_DB = "tiles.db"
        const val VERSION = 1
        const val MAP = 0
        const val ELEVATION = 1
        const val NOT_FOUND = 404
        const val MIB = 1024L * 1024L
        const val STRIPES = 64
        const val TRIM_BATCH = 64
        val FOLDERS = setOf("map", "elevation")
        const val WHERE_TILE = "kind = ? AND z = ? AND x = ? AND y = ?"
        const val NOT_CLAIMED = "NOT EXISTS (SELECT 1 FROM claim c WHERE c.kind = t.kind AND c.z = t.z AND c.x = t.x AND c.y = t.y)"

        /** The tables of `StoredFormats` (the harness writes and reads the same), and two indexes for the claims and the trimming. */
        val SCHEMA = listOf(
            "CREATE TABLE IF NOT EXISTS tile (kind TEXT NOT NULL, z INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, " +
                "not_published INTEGER NOT NULL, size INTEGER NOT NULL, received_ms INTEGER NOT NULL, last_used_ms INTEGER NOT NULL, " +
                "headers TEXT NOT NULL, PRIMARY KEY (kind, z, x, y))",
            "CREATE TABLE IF NOT EXISTS claim (region_id INTEGER NOT NULL, kind TEXT NOT NULL, z INTEGER NOT NULL, " +
                "x INTEGER NOT NULL, y INTEGER NOT NULL, PRIMARY KEY (region_id, kind, z, x, y))",
            "CREATE INDEX IF NOT EXISTS claim_tile ON claim (kind, z, x, y)",
            "CREATE INDEX IF NOT EXISTS tile_use ON tile (kind, last_used_ms)"
        )

        fun folder(kind: TileKind): String = if (kind == TileKind.MAP) "map" else "elevation"

        fun kindOf(folder: String): TileKind = if (folder == "map") TileKind.MAP else TileKind.ELEVATION

        fun args(kind: TileKind, key: TileKey): Array<String> = arrayOf(folder(kind), key.z.toString(), key.x.toString(), key.y.toString())
    }
}

/** Seven days, the freshness of a kept answer without `max-age` and `Expires` (NETW-5). */
const val DEFAULT_FRESH_MS: Long = 7L * 24 * 60 * 60 * 1000

/**
 * Whether a kept answer with [headers] received at [receivedMs] is fresh at [nowMs] (NETW-5, RFC
 * 9111): for its `Cache-Control: max-age`, its age being the answer's `Age` plus the time since it
 * was received; else until its `Expires` (one that cannot be read is in the past); else for 7 days.
 */
fun isFresh(headers: Map<String, String>, receivedMs: Long, nowMs: Long): Boolean = nowMs < freshUntilMs(headers, receivedMs)

/**
 * The first instant at which a kept answer with [headers] received at [receivedMs] is no longer
 * fresh (NETW-5): for its `max-age`, when its age reaches it; else its `Expires` (one that cannot
 * be read is in the past, [Long.MIN_VALUE]); else 7 days after it was received. Memory holds it
 * with the tiles it decoded, so that a tile held there is revalidated once it expires.
 */
fun freshUntilMs(headers: Map<String, String>, receivedMs: Long): Long {
    val maxAge = maxAgeSeconds(header(headers, "cache-control"))
    if (maxAge != null) {
        val ageMs = (header(headers, "age")?.trim()?.toLongOrNull()?.takeIf { it >= 0 } ?: 0) * 1000
        return receivedMs + maxAge * 1000 - ageMs
    }
    val expires = header(headers, "expires")
    if (expires != null) return httpDateMs(expires) ?: Long.MIN_VALUE
    return receivedMs + DEFAULT_FRESH_MS
}

/**
 * The headers of a conditional request for a kept answer (NETW-5): `If-None-Match` with its ETag,
 * else `If-Modified-Since` with its `Last-Modified`.
 */
fun conditionalHeaders(headers: Map<String, String>): Map<String, String> {
    header(headers, "etag")?.let { return mapOf("If-None-Match" to it) }
    header(headers, "last-modified")?.let { return mapOf("If-Modified-Since" to it) }
    return emptyMap()
}

/** The seconds of the first `max-age` directive, or null where there is none that can be read. */
fun maxAgeSeconds(cacheControl: String?): Long? {
    for (part in cacheControl?.split(',') ?: return null) {
        val directive = part.trim()
        val eq = directive.indexOf('=')
        if (eq < 0 || !directive.substring(0, eq).trim().equals("max-age", ignoreCase = true)) continue
        val value = directive.substring(eq + 1).trim().removeSurrounding("\"")
        if (value.isEmpty() || !value.all { it in '0'..'9' }) continue
        return value.toLongOrNull() ?: MAX_DELTA_SECONDS
    }
    return null
}

/** RFC 9111 1.2.2: a delta-seconds too large to hold counts as 2^31. */
private const val MAX_DELTA_SECONDS = 2_147_483_648L

private fun header(headers: Map<String, String>, name: String): String? = headers.entries.firstOrNull {
    it.key.equals(name, ignoreCase = true)
}?.value
