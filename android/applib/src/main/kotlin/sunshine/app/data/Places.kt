package sunshine.app.data

import android.content.ContentValues
import android.database.sqlite.SQLiteDatabase
import java.io.File
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.LatLon
import sunshine.core.Place
import sunshine.core.RecentEntry
import sunshine.core.SEARCH_LIMIT
import sunshine.core.foldTitle
import sunshine.core.mergeSameNames
import sunshine.core.nearestMatches
import sunshine.core.placesOf
import sunshine.core.resultsOf
import sunshine.core.withRecent

/** A saved answer (FIND-5): when it was received, in ms of the app's clock, and its places as the list shows them. */
class SavedAnswer(val receivedMs: Long, val places: List<Place>)

/**
 * Saved places, saved answers (FIND-5, design D4.6) and the recent entries (FIND-8): the database
 * `places.db` in `noBackupFilesDir` (PRIVACY-3, KEEP-1), in the layout of the harness's
 * `StoredFormats` (tables `place`, `answer`, `answer_place` and `recent`), with every saved place also in memory with its folded
 * title, so that the matching of a changed text reads no storage (BUDGET-4: 20 000 places within
 * 50 ms).
 *
 * - **Places.** Every result of an answer that FIND-4 does not drop is saved as a place, once per
 *   map object (`osm_type` and `osm_id`): a later answer that holds it saves it again as saved
 *   then. A saved place matches when every typed word starts a word of its title, in any order,
 *   ignoring case and accents ([matches]).
 * - **Answers.** Every answer is saved, empty ones included, by its text as NETW-7 sends it and
 *   its bias, with its body (the GeoJSON `FeatureCollection`), so that a reused answer is shown as
 *   a fresh one is ([answer]). A newer answer to the same text and bias replaces the older one.
 * - **Recent entries** (FIND-8): at most 5, the most recent first, in memory ([recents]) and in
 *   the table `recent`, which each [record] writes again whole. They are kept as saved places are,
 *   and [clear] removes them with the places.
 * - **Limits.** At most [MAX_PLACES] places and [MAX_ANSWERS] answers; beyond that, the ones saved
 *   longest ago are removed. Otherwise saved data stays until [clear].
 * - **Storage that fails.** Search works without it: a database that cannot be opened or written
 *   saves nothing and finds nothing saved, and the app goes on.
 *
 * Reads and writes run on `Tasks.io`, one at a time, each on the database opened for it and closed
 * after it, so that no connection outlives its work and a removal finds the files closed; the
 * callbacks run on the main thread. The places are read into memory once, when the graph is
 * built; [listen] hears when they change.
 */
class Places(private val platform: Platform) : AppService {
    /** One saved place in memory: its map object, its folded title and the place as the list shows it. */
    private class Entry(val key: String, val folded: String, val place: Place)

    /** The saved places as one immutable list, which the matching reads on any thread. */
    private class Snapshot(val entries: List<Entry>) {
        val folded: List<String> = entries.map { it.folded }
        val positions: List<LatLon> = entries.map { it.place.position }
    }

    private val lock = Any()
    private var closed = false

    /** The saved places by map object, the oldest saved first (io, under [lock]). */
    private val saved = LinkedHashMap<String, Entry>()

    @Volatile private var snapshot = Snapshot(emptyList())

    /** Counts each [clear] (main thread), so that a save begun before it saves nothing after it. */
    @Volatile private var generation = 0

    /** The recent entries (FIND-8), the most recent first: read with the places, changed by [record] and [clear]. */
    @Volatile var recents: List<RecentEntry> = emptyList()
        private set

    /** Counts each [record] (main thread), so that only the latest list is written. */
    @Volatile private var recorded = 0

    private val listeners = LinkedHashMap<Any, () -> Unit>()

    /** Whether the saved places have been read into memory (main thread). */
    var loaded: Boolean = false
        private set

    init {
        platform.tasks.io("places: read the saved places", { synchronized(lock) { loadAll() } }) { changed() }
    }

    /** Calls [onChange] on the main thread after the saved places in memory changed: read, saved or cleared. */
    fun listen(onChange: () -> Unit): Cancellable {
        val key = Any()
        listeners[key] = onChange
        return Cancellable { listeners.remove(key) }
    }

    /**
     * The saved places that match [typed] (FIND-5), nearest to [center] first (FIND-4), two of the
     * same name within the distance of FIND-4 made one, at most [SEARCH_LIMIT]; [done] runs on the
     * main thread unless the call is cancelled first. Matches the places in memory, on `Tasks.io`.
     */
    fun matches(typed: String, center: LatLon, done: (List<Place>) -> Unit): Cancellable {
        val places = snapshot
        return platform.tasks.io("places: match `$typed`", { matchesIn(places, typed, center) }) { result ->
            done(result.getOrElse { emptyList() })
        }
    }

    /**
     * The saved answer to [text] (as NETW-7 sends it) at [bias], with its places as an answer's
     * places are listed (FIND-4: [placesOf], in Photon's order, at most [SEARCH_LIMIT]), or null
     * where none is saved; [done] runs on the main thread unless the call is cancelled first.
     */
    fun answer(text: String, bias: LatLon, done: (SavedAnswer?) -> Unit): Cancellable =
        platform.tasks.io("places: the saved answer to `$text`", { synchronized(lock) { readAnswer(text, bias) } }) { result ->
            done(result.getOrNull())
        }

    /**
     * Saves Photon's answer to [text] (as NETW-7 sends it) at [bias], received at [receivedMs]: its
     * [features] (Photon's GeoJSON features as nested maps and lists) as places, apart from those
     * that FIND-4 drops, and the answer with [body]; then removes the oldest beyond the limits.
     * [done] runs on the main thread with whether it was saved.
     */
    fun save(
        text: String,
        bias: LatLon,
        features: List<Map<String, Any?>>,
        body: String,
        receivedMs: Long,
        done: (Boolean) -> Unit = {}
    ): Cancellable {
        val at = generation
        return platform.tasks.io(
            "places: save the answer to `$text`",
            { synchronized(lock) { at == generation && saveAnswer(text, bias, features, body, receivedMs) } }
        ) { result ->
            val ok = result.getOrElse { false }
            if (ok) changed()
            done(ok)
        }
    }

    /**
     * Removes every saved place and answer (CFG-2): the database's files are removed through the
     * platform's storage; [done] runs on the main thread with true when all are gone, false when
     * they could not be removed, and then every saved place and answer is still there.
     */
    fun clear(done: (Boolean) -> Unit) {
        generation++
        platform.tasks.io("places: clear", { synchronized(lock) { clearAll() } }) { result ->
            val ok = result.getOrElse { false }
            changed()
            done(ok)
        }
    }

    /**
     * Records [entry] as the most recent entry (FIND-8): [recents] changes at once, on the main
     * thread, and the table `recent` is written again on `Tasks.io`. Storage that fails keeps the
     * entry for this run only.
     */
    fun record(entry: RecentEntry) {
        val list = withRecent(recents, entry)
        recents = list
        val at = generation
        val turn = ++recorded
        platform.tasks.io("places: record a recent entry", {
            synchronized(lock) { if (at == generation && turn == recorded) withDatabase { writeRecents(it, list) } }
        }) {}
    }

    override fun close() {
        listeners.clear()
        synchronized(lock) { closed = true }
    }

    private fun changed() {
        loaded = true
        for (listener in listeners.values.toList()) listener()
    }

    // --- io, under the lock ---------------------------------------------------------------------

    /**
     * Runs [block] on the database, opened (its tables made where they are missing) for it and
     * closed after it; null where the database cannot be opened, read or written, or the graph is
     * closed: a database that fails saves nothing and finds nothing saved, and search goes on.
     */
    private fun <T> withDatabase(block: (SQLiteDatabase) -> T): T? {
        if (closed) return null
        val database = try {
            platform.storage.database(PLACES_DB, noBackup = true)
        } catch (_: RuntimeException) {
            return null
        }
        return try {
            for (sql in TABLES) database.execSQL(sql)
            if (database.version == 0) database.version = VERSION
            block(database)
        } catch (_: RuntimeException) {
            null
        } finally {
            database.close()
        }
    }

    private fun loadAll() {
        val rows = withDatabase { database ->
            database.rawQuery("SELECT object, feature FROM place ORDER BY saved_ms, rowid", null).use { c ->
                val read = ArrayList<Entry>(c.count.coerceAtLeast(0))
                while (c.moveToNext()) {
                    val key = c.getString(0) ?: continue
                    read += entryOf(key, c.getString(1)) ?: continue
                }
                read
            }
        } ?: return
        saved.clear()
        for (entry in rows) saved[entry.key] = entry
        publish()
        recents = withDatabase { readRecents(it) } ?: emptyList()
    }

    private fun readRecents(database: SQLiteDatabase): List<RecentEntry> =
        database.rawQuery("SELECT kind, value FROM recent ORDER BY position", null).use { c ->
            val read = ArrayList<RecentEntry>()
            while (c.moveToNext()) {
                val value = c.getString(1) ?: continue
                read += when (c.getString(0)) {
                    RECENT_TEXT -> RecentEntry.Typed(value)
                    RECENT_PLACE -> placeOfJson(value)?.let { RecentEntry.Chosen(it) } ?: continue
                    else -> continue
                }
            }
            read
        }

    private fun writeRecents(database: SQLiteDatabase, list: List<RecentEntry>) {
        database.beginTransaction()
        try {
            database.execSQL("DELETE FROM recent")
            list.forEachIndexed { i, entry ->
                val row = ContentValues().apply {
                    put("position", i)
                    when (entry) {
                        is RecentEntry.Typed -> {
                            put("kind", RECENT_TEXT)
                            put("value", entry.text)
                        }

                        is RecentEntry.Chosen -> {
                            put("kind", RECENT_PLACE)
                            put("value", jsonOfPlace(entry.place))
                        }
                    }
                }
                database.insertOrThrow("recent", null, row)
            }
            database.setTransactionSuccessful()
        } finally {
            database.endTransaction()
        }
    }

    private fun readAnswer(text: String, bias: LatLon): SavedAnswer? {
        val row = withDatabase { database ->
            database.rawQuery(
                "SELECT received_ms, body FROM answer WHERE text = ? AND bias_lat = ? AND bias_lon = ?",
                arrayOf(text, bias.lat.toString(), bias.lon.toString())
            ).use { c -> if (c.moveToFirst()) c.getLong(0) to c.getString(1) else null }
        } ?: return null
        val features = featuresOf(row.second) ?: return null
        return SavedAnswer(row.first, placesOf(features, bias).take(SEARCH_LIMIT))
    }

    private fun saveAnswer(text: String, bias: LatLon, features: List<Map<String, Any?>>, body: String, receivedMs: Long): Boolean {
        val results = features.mapNotNull { feature -> resultsOf(listOf(feature)).firstOrNull()?.let { it to feature } }
        val distinct = LinkedHashMap<String, Pair<Place, Map<String, Any?>>>()
        for (r in results) if (r.first.key !in distinct) distinct[r.first.key] = r
        val removed = withDatabase { write(it, text, bias, distinct, body, receivedMs) } ?: return false
        for ((key, r) in distinct) {
            saved.remove(key)
            saved[key] = Entry(key, foldTitle(r.first.title), r.first)
        }
        for (key in removed) saved.remove(key)
        publish()
        return true
    }

    /**
     * Writes the places and the answer in one transaction, then removes the oldest beyond the
     * limits; returns the removed places' map objects, or null where nothing was written.
     */
    private fun write(
        database: SQLiteDatabase,
        text: String,
        bias: LatLon,
        places: Map<String, Pair<Place, Map<String, Any?>>>,
        body: String,
        receivedMs: Long
    ): List<String>? {
        database.beginTransaction()
        try {
            for ((key, r) in places) {
                val row = ContentValues().apply {
                    put("object", key)
                    put("title", r.first.title)
                    put("feature", JSONObject(r.second).toString())
                    put("saved_ms", receivedMs)
                }
                database.insertWithOnConflict("place", null, row, SQLiteDatabase.CONFLICT_REPLACE)
            }
            database.execSQL(
                "DELETE FROM answer_place WHERE answer_id IN (SELECT id FROM answer WHERE text = ? AND bias_lat = ? AND bias_lon = ?)",
                arrayOf<Any>(text, bias.lat, bias.lon)
            )
            val answer = ContentValues().apply {
                put("text", text)
                put("bias_lat", bias.lat)
                put("bias_lon", bias.lon)
                put("received_ms", receivedMs)
                put("body", body)
            }
            val id = database.insertWithOnConflict("answer", null, answer, SQLiteDatabase.CONFLICT_REPLACE)
            if (id < 0) return null
            places.keys.forEachIndexed { i, key ->
                val link = ContentValues().apply {
                    put("answer_id", id)
                    put("position", i)
                    put("object", key)
                }
                database.insertWithOnConflict("answer_place", null, link, SQLiteDatabase.CONFLICT_REPLACE)
            }
            val removed = trim(database)
            database.setTransactionSuccessful()
            return removed
        } finally {
            database.endTransaction()
        }
    }

    /** Removes the places and answers saved longest ago beyond the limits; returns the removed places' map objects. */
    private fun trim(database: SQLiteDatabase): List<String> {
        val removed = ArrayList<String>()
        val places = count(database, "place")
        if (places > MAX_PLACES) {
            database.rawQuery("SELECT object FROM place ORDER BY saved_ms, rowid LIMIT ${places - MAX_PLACES}", null).use { c ->
                while (c.moveToNext()) removed += c.getString(0)
            }
            for (chunk in removed.chunked(CHUNK)) {
                database.execSQL("DELETE FROM place WHERE object IN (${chunk.joinToString(",") { "?" }})", chunk.toTypedArray())
            }
        }
        val answers = count(database, "answer")
        if (answers > MAX_ANSWERS) {
            val oldest = "SELECT id FROM answer ORDER BY received_ms, id LIMIT ${answers - MAX_ANSWERS}"
            database.execSQL("DELETE FROM answer_place WHERE answer_id IN ($oldest)")
            database.execSQL("DELETE FROM answer WHERE id IN ($oldest)")
        }
        return removed
    }

    private fun count(database: SQLiteDatabase, table: String): Int = database.rawQuery("SELECT COUNT(*) FROM $table", null).use { c ->
        c.moveToFirst()
        c.getInt(0)
    }

    private fun clearAll(): Boolean {
        if (closed) return false
        val folder = platform.storage.noBackupFiles
        // The database first: where it cannot be removed, nothing is (its journal belongs to it).
        val ok = platform.storage.delete(File(folder, PLACES_DB)) &&
            JOURNALS.all { platform.storage.delete(File(folder, PLACES_DB + it)) }
        if (ok) {
            saved.clear()
            publish()
            recents = emptyList()
        } else {
            // What stays is still saved: read it again, as it is now.
            loadAll()
        }
        return ok
    }

    private fun publish() {
        snapshot = Snapshot(saved.values.toList())
    }

    // --- pure helpers ---------------------------------------------------------------------------

    /**
     * The nearest matches, merged by name, at most [SEARCH_LIMIT] (FIND-4). Merging a list's start
     * gives the start of the whole list merged, so more of the nearest are taken until the merged ones
     * fill the list or no match is left.
     */
    private fun matchesIn(places: Snapshot, typed: String, center: LatLon): List<Place> {
        var candidates = MATCH_CANDIDATES
        while (true) {
            val nearest = nearestMatches(places.folded, places.positions, typed, center, candidates)
            val merged = mergeSameNames(nearest.map { places.entries[it].place })
            if (merged.size >= SEARCH_LIMIT || nearest.size < candidates) return merged.take(SEARCH_LIMIT)
            candidates *= 2
        }
    }

    private fun entryOf(key: String, feature: String?): Entry? {
        val map = try {
            mapOf(JSONObject(feature ?: return null))
        } catch (_: JSONException) {
            return null
        }
        val place = resultsOf(listOf(map)).firstOrNull() ?: return null
        return Entry(key, foldTitle(place.title), place)
    }

    /** A recent place (FIND-8) as the JSON object of the table `recent`: the parts that the list shows and FIND-7 uses. */
    private fun jsonOfPlace(p: Place): String = JSONObject().apply {
        put("key", p.key)
        put("title", p.title)
        put("kind", p.kind)
        p.place?.let { put("place", it) }
        p.region?.let { put("region", it) }
        p.countryCode?.let { put("countrycode", it) }
        put("lat", p.position.lat)
        put("lon", p.position.lon)
        p.extent?.let { e -> put("extent", JSONArray().apply { e.forEach { put(it) } }) }
    }.toString()

    /** What [jsonOfPlace] wrote, or null where it cannot be read. */
    private fun placeOfJson(text: String): Place? = try {
        val o = JSONObject(text)
        Place(
            key = o.getString("key"),
            title = o.getString("title"),
            kind = o.getString("kind"),
            place = o.optString("place").takeIf { o.has("place") },
            region = o.optString("region").takeIf { o.has("region") },
            countryCode = o.optString("countrycode").takeIf { o.has("countrycode") },
            position = LatLon(o.getDouble("lat"), o.getDouble("lon")),
            extent = o.optJSONArray("extent")?.let { a -> DoubleArray(a.length()) { a.getDouble(it) } }
        )
    } catch (_: JSONException) {
        null
    }

    /** The features of a saved answer's body, or null where it is no `FeatureCollection`. */
    private fun featuresOf(body: String?): List<Map<String, Any?>>? = try {
        val features = JSONObject(body ?: return null).optJSONArray("features") ?: return null
        (0 until features.length()).mapNotNull { (features.opt(it) as? JSONObject)?.let(::mapOf) }
    } catch (_: JSONException) {
        null
    }

    private fun mapOf(o: JSONObject): Map<String, Any?> {
        val map = LinkedHashMap<String, Any?>()
        for (name in o.keys()) map[name] = valueOf(o.opt(name))
        return map
    }

    private fun valueOf(v: Any?): Any? = when (v) {
        null, JSONObject.NULL -> null
        is JSONObject -> mapOf(v)
        is JSONArray -> List(v.length()) { valueOf(v.opt(it)) }
        else -> v
    }

    companion object {
        /** The most places and answers kept (FIND-5). */
        const val MAX_PLACES = 20_000
        const val MAX_ANSWERS = 20_000

        /** The database, in `noBackupFilesDir` (D4.6), and the files that SQLite may keep beside it. */
        const val PLACES_DB = "places.db"
        private val JOURNALS = listOf("-journal", "-wal", "-shm")
        private const val VERSION = 1

        /** The kinds of a row of the table `recent` (FIND-8). */
        private const val RECENT_TEXT = "text"
        private const val RECENT_PLACE = "place"

        /** How many of the nearest matches are merged by name first; doubled while the merged ones are fewer than [SEARCH_LIMIT]. */
        private const val MATCH_CANDIDATES = 2 * SEARCH_LIMIT

        /** Map objects removed per statement (SQLite's limit of bound arguments is far above). */
        private const val CHUNK = 500

        /** The tables of the harness's `StoredFormats` (D4.6). */
        private val TABLES = listOf(
            "CREATE TABLE IF NOT EXISTS place (object TEXT PRIMARY KEY, title TEXT NOT NULL, feature TEXT NOT NULL, " +
                "saved_ms INTEGER NOT NULL)",
            "CREATE TABLE IF NOT EXISTS answer (id INTEGER PRIMARY KEY, text TEXT NOT NULL, bias_lat REAL NOT NULL, " +
                "bias_lon REAL NOT NULL, received_ms INTEGER NOT NULL, body TEXT NOT NULL, UNIQUE (text, bias_lat, bias_lon))",
            "CREATE TABLE IF NOT EXISTS answer_place (answer_id INTEGER NOT NULL, position INTEGER NOT NULL, " +
                "object TEXT NOT NULL, PRIMARY KEY (answer_id, position))",
            "CREATE TABLE IF NOT EXISTS recent (position INTEGER PRIMARY KEY, kind TEXT NOT NULL, value TEXT NOT NULL)"
        )
    }
}
