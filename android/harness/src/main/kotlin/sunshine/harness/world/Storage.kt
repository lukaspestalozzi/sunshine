package sunshine.harness.world

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import org.json.JSONArray
import org.json.JSONObject
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.JsonObject
import sunshine.harness.run.StoredWord

/**
 * What the world puts into the app's storage before a launch (STEPS.md 4.5: steps 33 to 43, 207,
 * 257, 258) and the storage's conditions (low, full, refused, failing). By default (4.1) the
 * storage is a fresh install: nothing stored, storage available and not low, with enough free space.
 *
 * It also holds what `FaultyStorage` (the app's storage in a scenario run) needs: the condition
 * (step 38), the removals that fail next (step 41), the armed ends of a write (steps 61 and 219,
 * which package 08 arms and triggers through [armEnd]), and each read of a kept tile from the
 * device's storage with its instant of S (step 248, STEPS.md 4.6 item 12).
 */
class WorldStorage {
    /** The storage's condition: available and not low by default. */
    @Volatile var condition: StorageCondition = StorageCondition.AVAILABLE

    private val lock = Any()
    private val storedList = ArrayList<String>()
    private val readList = ArrayList<TileRead>()
    private val failing = HashSet<StoredWord>()
    private val ends = ArrayList<ArmedEnd>()

    /** Records that a step stored [what] (for a failure's artifacts). */
    fun store(what: String) {
        synchronized(lock) { storedList.add(what) }
    }

    /** What the steps stored, in order. */
    val stored: List<String> get() = synchronized(lock) { storedList.toList() }

    /** One read of a kept tile from the device's storage (step 248). */
    data class TileRead(val kind: String, val key: TileKeyH, val atMs: Long)

    /** Records a read of the kept tile [key] of [kind] (`map` or `elevation`) at S = [atMs]. */
    fun recordRead(kind: String, key: TileKeyH, atMs: Long) {
        synchronized(lock) { readList.add(TileRead(kind, key, atMs)) }
    }

    /** Every read of a kept tile, in order. */
    val reads: List<TileRead> get() = synchronized(lock) { readList.toList() }

    /** The next removal of [what] fails (step 41): the saved places stay, or some browsed tiles stay. */
    fun failNextRemoval(what: StoredWord) {
        synchronized(lock) { failing.add(what) }
    }

    /** True once after [failNextRemoval] of [what]: this removal fails. */
    fun takeRemovalFailure(what: StoredWord): Boolean = synchronized(lock) { failing.remove(what) }

    /**
     * An armed end (steps 61, 219; KEEP-2): during the app's next write of a file that [matches],
     * after part of it is written (with [powerLoss], what was not yet synced is lost: nothing of
     * it), the write stops, [onCut] runs on the writing thread (package 08 ends the process there,
     * or posts the end), and the write throws.
     */
    class ArmedEnd(val what: String, val powerLoss: Boolean, val matches: (File) -> Boolean, val onCut: () -> Unit)

    /** Arms [end]; it fires once. */
    fun armEnd(end: ArmedEnd) {
        synchronized(lock) { ends.add(end) }
    }

    /** Arms the end of the app's next write of the kept tile [key] of [kind] (`map` or `elevation`). */
    fun armTileEnd(kind: String, key: TileKeyH, powerLoss: Boolean, onCut: () -> Unit) {
        val path = StoredFormats.tilePath(kind, key)
        armEnd(ArmedEnd("the $kind tile ${key.z}/${key.x}/${key.y}", powerLoss, { it.path.endsWith(path) }, onCut))
    }

    /** The ends armed and not fired yet. */
    val armedEnds: List<ArmedEnd> get() = synchronized(lock) { ends.toList() }

    /**
     * What a restart of the device carries (change emulator-driver, stage 5): what the
     * scenario stored and the reads of kept tiles. A storage condition, a removal armed to fail or
     * an armed end of the process is not carried: it fails by name.
     */
    fun carry(): Map<String, Any?> = synchronized(lock) {
        when {
            condition != StorageCondition.AVAILABLE -> throw IllegalStateException("the storage's condition ${condition.name.lowercase()}")
            failing.isNotEmpty() -> throw IllegalStateException("a removal armed to fail")
            ends.isNotEmpty() -> throw IllegalStateException("an armed end of the process")
        }
        linkedMapOf(
            "stored" to storedList.toList(),
            "reads" to readList.map { linkedMapOf("kind" to it.kind, "z" to it.key.z, "x" to it.key.x, "y" to it.key.y, "atMs" to it.atMs) }
        )
    }

    /** The next phase takes up what [carry] gave. */
    fun resume(carried: JsonObject) {
        synchronized(lock) {
            storedList.addAll(carried.list("stored").map { it as String })
            for (r in carried.objects(
                "reads"
            )) {
                readList.add(TileRead(r.string("kind"), TileKeyH(r.int("z"), r.int("x"), r.int("y")), r.long("atMs")))
            }
        }
    }

    /** The armed end that a write of [target] fires, which this call takes, or null. */
    fun takeEnd(target: File): ArmedEnd? = synchronized(lock) {
        val end = ends.firstOrNull { it.matches(target) } ?: return null
        ends.remove(end)
        end
    }
}

/** The storage's condition (step 38): sufficient, low, or full. */
enum class StorageCondition { AVAILABLE, LOW, FULL }

/**
 * The app's own storage formats beside its settings (design D4.6, D4.7, D9 gap 6), which the
 * definitions write before a launch (steps 36, 37, 257, 258: STEPS.md 4.5) and read for their
 * checks (177 to 180), from the device's files and databases, never from the app's memory. The
 * app's `TileStore` (package 17), `Places` (package 24) and `Regions` (package 30) keep exactly
 * this layout; a change to it changes this object in the same commit.
 *
 * **Kept tiles** (D9 gap 6) in `noBackupFilesDir`: each tile's body is the file
 * `tiles/<kind>/<z>/<x>/<y>` (`kind` is `map` or `elevation`), written whole; the index is the
 * database `tiles.db` (user_version 1):
 *
 * ```sql
 * tile(kind TEXT, z INTEGER, x INTEGER, y INTEGER, not_published INTEGER, size INTEGER,
 *      received_ms INTEGER, last_used_ms INTEGER, headers TEXT, PRIMARY KEY (kind, z, x, y))
 * claim(region_id INTEGER, kind TEXT, z INTEGER, x INTEGER, y INTEGER, PRIMARY KEY (region_id, kind, z, x, y))
 * ```
 *
 * A tile that the server did not publish (404) has a row with `not_published` 1 and no file.
 * `headers` is a JSON object of the answer's headers, names in lower case. Times are ms of S.
 *
 * **Saved places and answers** (D4.6) in `noBackupFilesDir/places.db` (user_version 1):
 *
 * ```sql
 * place(object TEXT PRIMARY KEY, title TEXT, feature TEXT, saved_ms INTEGER)
 * answer(id INTEGER PRIMARY KEY, text TEXT, bias_lat REAL, bias_lon REAL, received_ms INTEGER, body TEXT,
 *        UNIQUE (text, bias_lat, bias_lon))
 * answer_place(answer_id INTEGER, position INTEGER, object TEXT, PRIMARY KEY (answer_id, position))
 * recent(position INTEGER PRIMARY KEY, kind TEXT, value TEXT)
 * ```
 *
 * `object` is the map object as `osm_type` and `osm_id` (`N31664302`); `feature` the result's
 * GeoJSON feature; `text` the text as NETW-7 sends it; the bias the rounded map centre; `body` the
 * answer's GeoJSON `FeatureCollection`; `answer_place` links an answer to its places that were not
 * dropped (FIND-4), in the answer's order; `recent` holds the recent entries of FIND-8, the most
 * recent at position 0, `kind` `text` with the text as `value`, or `place` with the place as a JSON
 * object (`key`, `title`, `kind`, `place`, `region`, `countrycode`, `lat`, `lon`, `extent`).
 *
 * **Offline regions** in `noBackupFilesDir/regions.db` (user_version 1):
 *
 * ```sql
 * region(id INTEGER PRIMARY KEY AUTOINCREMENT, center_lat REAL, center_lon REAL, zoom REAL, width_pt REAL, height_pt REAL,
 *        south REAL, west REAL, north REAL, east REAL, added_ms INTEGER, tiles_total INTEGER,
 *        tiles_done INTEGER, bytes INTEGER, completed_ms INTEGER)
 * region_tile(region_id INTEGER, position INTEGER, kind TEXT, z INTEGER, x INTEGER, y INTEGER, done INTEGER,
 *             PRIMARY KEY (region_id, position))
 * ```
 *
 * An `id` is never given again once its region was removed (`AUTOINCREMENT`, its counter in
 * `sqlite_sequence`). `completed_ms` is null while the download has not ended; `region_tile` lists the region's tiles
 * in the order of its download, `done` 1 for each tile stored or known not to be published; each
 * done tile is claimed by the region in `tiles.db`.
 */
object StoredFormats {
    const val TILES = "tiles"
    const val TILES_DB = "tiles.db"
    const val PLACES_DB = "places.db"
    const val REGIONS_DB = "regions.db"
    const val VERSION = 1
    const val MAP = "map"
    const val ELEVATION = "elevation"

    private val TILE_TABLES = listOf(
        "CREATE TABLE IF NOT EXISTS tile (kind TEXT NOT NULL, z INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, " +
            "not_published INTEGER NOT NULL, size INTEGER NOT NULL, received_ms INTEGER NOT NULL, last_used_ms INTEGER NOT NULL, " +
            "headers TEXT NOT NULL, PRIMARY KEY (kind, z, x, y))",
        "CREATE TABLE IF NOT EXISTS claim (region_id INTEGER NOT NULL, kind TEXT NOT NULL, z INTEGER NOT NULL, " +
            "x INTEGER NOT NULL, y INTEGER NOT NULL, PRIMARY KEY (region_id, kind, z, x, y))"
    )
    private val PLACE_TABLES = listOf(
        "CREATE TABLE IF NOT EXISTS place (object TEXT PRIMARY KEY, title TEXT NOT NULL, feature TEXT NOT NULL, saved_ms INTEGER NOT NULL)",
        "CREATE TABLE IF NOT EXISTS answer (id INTEGER PRIMARY KEY, text TEXT NOT NULL, bias_lat REAL NOT NULL, " +
            "bias_lon REAL NOT NULL, received_ms INTEGER NOT NULL, body TEXT NOT NULL, UNIQUE (text, bias_lat, bias_lon))",
        "CREATE TABLE IF NOT EXISTS answer_place (answer_id INTEGER NOT NULL, position INTEGER NOT NULL, object TEXT NOT NULL, " +
            "PRIMARY KEY (answer_id, position))",
        "CREATE TABLE IF NOT EXISTS recent (position INTEGER PRIMARY KEY, kind TEXT NOT NULL, value TEXT NOT NULL)"
    )
    private val REGION_TABLES = listOf(
        "CREATE TABLE IF NOT EXISTS region (id INTEGER PRIMARY KEY AUTOINCREMENT, center_lat REAL NOT NULL, center_lon REAL NOT NULL, " +
            "zoom REAL NOT NULL, width_pt REAL NOT NULL, height_pt REAL NOT NULL, south REAL NOT NULL, west REAL NOT NULL, " +
            "north REAL NOT NULL, east REAL NOT NULL, added_ms INTEGER NOT NULL, tiles_total INTEGER NOT NULL, " +
            "tiles_done INTEGER NOT NULL, bytes INTEGER NOT NULL, completed_ms INTEGER)",
        "CREATE TABLE IF NOT EXISTS region_tile (region_id INTEGER NOT NULL, position INTEGER NOT NULL, kind TEXT NOT NULL, " +
            "z INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, done INTEGER NOT NULL, PRIMARY KEY (region_id, position))"
    )

    /** The path of a kept tile's file below `noBackupFilesDir`. */
    fun tilePath(kind: String, key: TileKeyH): String = "$TILES/$kind/${key.z}/${key.x}/${key.y}"

    /** The kept tile's file. */
    fun tileFile(context: Context, kind: String, key: TileKeyH): File = File(context.noBackupFilesDir, tilePath(kind, key))

    /** The kind and key of a kept tile's [file], or null for any other file. */
    fun tileOf(context: Context, file: File): Pair<String, TileKeyH>? {
        val root = File(context.noBackupFilesDir, TILES).absolutePath + File.separator
        val path = file.absolutePath
        if (!path.startsWith(root)) return null
        val parts = path.removePrefix(root).split(File.separatorChar)
        if (parts.size != 4 || (parts[0] != MAP && parts[0] != ELEVATION)) return null
        val numbers = parts.drop(1).map { it.toIntOrNull() ?: return null }
        return parts[0] to TileKeyH(numbers[0], numbers[1], numbers[2])
    }

    // --- writing (before a launch) -----------------------------------------------------------------

    /** A tile as the server answered it: its body, or null for "not published"; its headers. */
    class TileAnswer(val body: ByteArray?, val headers: Map<String, String>)

    /** Keeps a tile as the app's `TileStore` does: the file written whole, then its row. */
    fun writeTile(context: Context, kind: String, key: TileKeyH, answer: TileAnswer, receivedMs: Long, claimBy: Long? = null) {
        val file = tileFile(context, kind, key)
        val body = answer.body
        if (body != null) writeWhole(file, body) else file.delete()
        val headers = JSONObject()
        for ((name, value) in answer.headers) headers.put(name.lowercase(), value)
        open(context, TILES_DB, TILE_TABLES).use { db ->
            val row = ContentValues().apply {
                put("kind", kind)
                put("z", key.z)
                put("x", key.x)
                put("y", key.y)
                put("not_published", if (body == null) 1 else 0)
                put("size", body?.size ?: 0)
                put("received_ms", receivedMs)
                put("last_used_ms", receivedMs)
                put("headers", headers.toString())
            }
            db.insertWithOnConflict("tile", null, row, SQLiteDatabase.CONFLICT_REPLACE)
            if (claimBy != null) claim(db, claimBy, kind, key)
        }
    }

    private fun claim(db: SQLiteDatabase, regionId: Long, kind: String, key: TileKeyH) {
        val row = ContentValues().apply {
            put("region_id", regionId)
            put("kind", kind)
            put("z", key.z)
            put("x", key.x)
            put("y", key.y)
        }
        db.insertWithOnConflict("claim", null, row, SQLiteDatabase.CONFLICT_IGNORE)
    }

    /** One saved place: its map object, title and GeoJSON feature. */
    class Place(val obj: String, val title: String, val feature: JSONObject)

    /** One saved answer: its text as NETW-7 sends it, its bias, its body, and its places that were not dropped. */
    class Answer(
        val text: String,
        val biasLat: Double,
        val biasLon: Double,
        val body: String,
        val places: List<Place>,
        val receivedMs: Long
    )

    /** Saves answers and their places as `Places` does, all in one transaction; places saved at [Answer.receivedMs]. */
    fun saveAnswers(context: Context, answers: List<Answer>, extraPlaces: List<Pair<Place, Long>> = emptyList()) {
        open(context, PLACES_DB, PLACE_TABLES).use { db ->
            db.beginTransaction()
            try {
                val place = db.compileStatement("INSERT OR REPLACE INTO place (object, title, feature, saved_ms) VALUES (?, ?, ?, ?)")
                fun savePlace(p: Place, atMs: Long) {
                    place.bindString(1, p.obj)
                    place.bindString(2, p.title)
                    place.bindString(3, p.feature.toString())
                    place.bindLong(4, atMs)
                    place.executeInsert()
                }
                for ((p, atMs) in extraPlaces) savePlace(p, atMs)
                val clear = db.compileStatement(
                    "DELETE FROM answer_place WHERE answer_id = (SELECT id FROM answer WHERE text = ? AND bias_lat = ? AND bias_lon = ?)"
                )
                val answer = db.compileStatement(
                    "INSERT OR REPLACE INTO answer (text, bias_lat, bias_lon, received_ms, body) VALUES (?, ?, ?, ?, ?)"
                )
                val link = db.compileStatement("INSERT INTO answer_place (answer_id, position, object) VALUES (?, ?, ?)")
                for (a in answers) {
                    clear.bindString(1, a.text)
                    clear.bindDouble(2, a.biasLat)
                    clear.bindDouble(3, a.biasLon)
                    clear.executeUpdateDelete()
                    answer.bindString(1, a.text)
                    answer.bindDouble(2, a.biasLat)
                    answer.bindDouble(3, a.biasLon)
                    answer.bindLong(4, a.receivedMs)
                    answer.bindString(5, a.body)
                    val id = answer.executeInsert()
                    a.places.forEachIndexed { i, p ->
                        savePlace(p, a.receivedMs)
                        link.bindLong(1, id)
                        link.bindLong(2, i.toLong())
                        link.bindString(3, p.obj)
                        link.executeInsert()
                    }
                }
                db.setTransactionSuccessful()
            } finally {
                db.endTransaction()
            }
        }
    }

    /** One region's record as `Regions` keeps it; [tiles] in the download's order with whether each is done. */
    class Region(
        val centerLat: Double,
        val centerLon: Double,
        val zoom: Double,
        val widthPt: Double,
        val heightPt: Double,
        val south: Double,
        val west: Double,
        val north: Double,
        val east: Double,
        val addedMs: Long,
        val bytes: Long,
        val completedMs: Long?,
        val tiles: List<Triple<String, TileKeyH, Boolean>>
    )

    /**
     * The id that the next region gets (the newest at the top of the list, REG-3): one more than any
     * id the table ever had, as `AUTOINCREMENT` gives it, so that no removed region's id comes again.
     */
    fun nextRegionId(context: Context): Long = open(context, REGIONS_DB, REGION_TABLES).use { db ->
        db.rawQuery(
            "SELECT MAX(COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'region'), 0), COALESCE(MAX(id), 0)) + 1 FROM region",
            null
        ).use { c ->
            c.moveToFirst()
            c.getLong(0)
        }
    }

    /** Writes [region] as number [id]. */
    fun writeRegion(context: Context, id: Long, region: Region) {
        open(context, REGIONS_DB, REGION_TABLES).use { db ->
            db.beginTransaction()
            try {
                val row = ContentValues().apply {
                    put("id", id)
                    put("center_lat", region.centerLat)
                    put("center_lon", region.centerLon)
                    put("zoom", region.zoom)
                    put("width_pt", region.widthPt)
                    put("height_pt", region.heightPt)
                    put("south", region.south)
                    put("west", region.west)
                    put("north", region.north)
                    put("east", region.east)
                    put("added_ms", region.addedMs)
                    put("tiles_total", region.tiles.size)
                    put("tiles_done", region.tiles.count { it.third })
                    put("bytes", region.bytes)
                    if (region.completedMs != null) put("completed_ms", region.completedMs) else putNull("completed_ms")
                }
                db.insertOrThrow("region", null, row)
                val tile = db.compileStatement(
                    "INSERT INTO region_tile (region_id, position, kind, z, x, y, done) VALUES (?, ?, ?, ?, ?, ?, ?)"
                )
                region.tiles.forEachIndexed { i, (kind, key, done) ->
                    tile.bindLong(1, id)
                    tile.bindLong(2, i.toLong())
                    tile.bindString(3, kind)
                    tile.bindLong(4, key.z.toLong())
                    tile.bindLong(5, key.x.toLong())
                    tile.bindLong(6, key.y.toLong())
                    tile.bindLong(7, if (done) 1 else 0)
                    tile.executeInsert()
                }
                db.setTransactionSuccessful()
            } finally {
                db.endTransaction()
            }
        }
    }

    // --- reading (the checks) ------------------------------------------------------------------------

    /** What the index holds of one kept tile. */
    data class TileRow(val notPublished: Boolean, val size: Long, val receivedMs: Long, val headers: String)

    /** The index's row of a kept tile, or null. */
    fun tileRow(context: Context, kind: String, key: TileKeyH): TileRow? = read(context, TILES_DB) { db ->
        db.rawQuery(
            "SELECT not_published, size, received_ms, headers FROM tile WHERE kind = ? AND z = ? AND x = ? AND y = ?",
            arrayOf(kind, key.z.toString(), key.x.toString(), key.y.toString())
        ).use { c -> if (c.moveToFirst()) TileRow(c.getInt(0) != 0, c.getLong(1), c.getLong(2), c.getString(3)) else null }
    }

    /** The bytes of every kept tile of [kind] on the device: the sum of their files' sizes. */
    fun tileBytes(context: Context, kind: String): Long {
        val root = File(context.noBackupFilesDir, "$TILES/$kind")
        if (!root.isDirectory) return 0
        return root.walkTopDown().filter { it.isFile && tileOf(context, it) != null }.sumOf { it.length() }
    }

    /** The number of saved places, or of those titled [title]. */
    fun placeCount(context: Context, title: String?): Int = read(context, PLACES_DB) { db ->
        val c = if (title == null) {
            db.rawQuery("SELECT COUNT(*) FROM place", null)
        } else {
            db.rawQuery("SELECT COUNT(*) FROM place WHERE title = ?", arrayOf(title))
        }
        c.use {
            it.moveToFirst()
            it.getInt(0)
        }
    } ?: 0

    /** The texts of the saved answers. */
    fun answerTexts(context: Context): List<String> = read(context, PLACES_DB) { db ->
        db.rawQuery("SELECT text FROM answer ORDER BY id", null).use { c ->
            val texts = ArrayList<String>()
            while (c.moveToNext()) texts.add(c.getString(0))
            texts
        }
    } ?: emptyList()

    // --- the database's and the file's means ---------------------------------------------------------

    /** Opens or creates the database [name] in `noBackupFilesDir` with [tables], at [VERSION]. */
    private fun open(context: Context, name: String, tables: List<String>): SQLiteDatabase {
        val file = File(context.noBackupFilesDir, name)
        file.parentFile?.mkdirs()
        val db = SQLiteDatabase.openOrCreateDatabase(file, null)
        for (sql in tables) db.execSQL(sql)
        if (db.version == 0) db.version = VERSION
        return db
    }

    /**
     * Runs [query] on the database [name]; null when the database does not exist or lacks a table.
     * Opened for writing, never created: after a process end in the middle of a write (step 61) the
     * database has a hot rollback journal, which a read-only connection cannot roll back
     * (`SQLITE_READONLY_ROLLBACK`); the app's own next open rolls it back, and so does this one, so
     * the step reads what the app will find. [query] itself only reads.
     */
    private fun <T> read(context: Context, name: String, query: (SQLiteDatabase) -> T): T? {
        val file = File(context.noBackupFilesDir, name)
        if (!file.isFile) return null
        val db = SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READWRITE)
        return db.use {
            try {
                query(it)
            } catch (e: android.database.sqlite.SQLiteException) {
                if (e.message?.contains("no such table") == true) null else throw e
            }
        }
    }

    /** Writes [bytes] to [target] whole: a temporary file beside it, synced, renamed over it. */
    fun writeWhole(target: File, bytes: ByteArray) {
        val folder = target.absoluteFile.parentFile ?: throw IOException("no folder for $target")
        if (!folder.isDirectory && !folder.mkdirs()) throw IOException("cannot create $folder")
        val temporary = File(folder, ".${target.name}.harness.partial")
        FileOutputStream(temporary).use { out ->
            out.write(bytes)
            out.fd.sync()
        }
        if (!temporary.renameTo(target)) throw IOException("cannot rename $temporary to $target")
    }

    /** A GeoJSON `FeatureCollection` of [features]. */
    fun featureCollection(features: List<JSONObject>): String =
        JSONObject().put("type", "FeatureCollection").put("features", JSONArray(features)).toString()
}
