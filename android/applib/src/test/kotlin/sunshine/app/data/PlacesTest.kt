package sunshine.app.data

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.test.core.app.ApplicationProvider
import java.io.File
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.platform.AndroidStorage
import sunshine.core.LatLon
import sunshine.core.Place

/**
 * Saved places and answers (FIND-5, design D4.6) on the app's real storage under Robolectric, in
 * the layout of the harness's `StoredFormats`: what the harness writes is read, what the app saves
 * is what the harness reads, once per map object, within the limits, and removed by `Clear saved
 * places` (CFG-2) through the platform's storage.
 */
@RunWith(RobolectricTestRunner::class)
class PlacesTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val tasks = QueuedTasks()
    private val clock = FakeClock()
    private val storage = TestStorage()
    private val platform = NetPlatform(clock = clock, tasks = tasks, storageOrNull = storage)
    private val opened = ArrayList<Places>()
    private val interlaken = LatLon(46.6863, 7.8632)
    private val bias = LatLon(46.7, 7.9)

    /** The app's storage, with files that cannot be removed. */
    private inner class TestStorage : AndroidStorage(context) {
        val undeletable = HashSet<String>()
        val deleted = ArrayList<String>()

        override fun delete(file: File): Boolean {
            deleted += file.name
            if (file.name in undeletable) return false
            return super.delete(file)
        }
    }

    private val dbFile: File get() = File(context.noBackupFilesDir, Places.PLACES_DB)

    @After
    fun close() {
        opened.forEach { it.close() }
    }

    /** The places of a graph built now, read into memory. */
    private fun places(): Places = Places(platform).also {
        opened += it
        tasks.runAll()
        assertTrue(it.loaded)
    }

    private fun feature(
        obj: String,
        lat: Double,
        lon: Double,
        name: String?,
        city: String? = "Grindelwald",
        street: String? = null
    ): Map<String, Any?> {
        val properties = linkedMapOf<String, Any?>(
            "osm_type" to obj.substring(0, 1),
            "osm_id" to obj.substring(1).toLong(),
            "osm_key" to "natural",
            "osm_value" to "peak",
            "name" to name,
            "street" to street,
            "city" to city,
            "state" to "Bern",
            "countrycode" to "CH"
        )
        return linkedMapOf(
            "type" to "Feature",
            "geometry" to linkedMapOf("type" to "Point", "coordinates" to listOf(lon, lat)),
            "properties" to properties
        )
    }

    private fun body(features: List<Map<String, Any?>>): String =
        JSONObject(linkedMapOf("type" to "FeatureCollection", "features" to features)).toString()

    private fun save(
        places: Places,
        text: String,
        features: List<Map<String, Any?>>,
        receivedMs: Long = clock.now,
        at: LatLon = bias
    ): Boolean {
        var saved: Boolean? = null
        places.save(text, at, features, body(features), receivedMs) { saved = it }
        tasks.runAll()
        return saved ?: error("the save did not end")
    }

    private fun matches(places: Places, typed: String, center: LatLon = interlaken): List<Place> {
        var found: List<Place>? = null
        places.matches(typed, center) { found = it }
        tasks.runAll()
        return found ?: error("the matching did not end")
    }

    private fun answer(places: Places, text: String, at: LatLon = bias): SavedAnswer? {
        var found: SavedAnswer? = null
        var ended = false
        places.answer(text, at) {
            found = it
            ended = true
        }
        tasks.runAll()
        assertTrue(ended)
        return found
    }

    private fun clear(places: Places): Boolean {
        var ok: Boolean? = null
        places.clear { ok = it }
        tasks.runAll()
        return ok ?: error("the removal did not end")
    }

    private fun <T> read(block: (SQLiteDatabase) -> T): T =
        SQLiteDatabase.openDatabase(dbFile.path, null, SQLiteDatabase.OPEN_READONLY).use(block)

    private fun rows(sql: String, vararg args: String): List<List<String?>> = read { db ->
        db.rawQuery(sql, args).use { c ->
            val out = ArrayList<List<String?>>()
            while (c.moveToNext()) out += (0 until c.columnCount).map { c.getString(it) }
            out
        }
    }

    /** Writes places and one answer as the harness's `StoredFormats.saveAnswers` writes them (step 36). */
    private fun writeAsHarness(text: String, receivedMs: Long, features: List<Map<String, Any?>>, extra: Int = 0) {
        val distinct = features.associateBy { keyOf(it) }
        val keys = distinct.keys.toList()
        dbFile.parentFile!!.mkdirs()
        SQLiteDatabase.openOrCreateDatabase(dbFile, null).use { db ->
            db.execSQL(
                "CREATE TABLE IF NOT EXISTS place (object TEXT PRIMARY KEY, title TEXT NOT NULL, feature TEXT NOT NULL, saved_ms INTEGER NOT NULL)"
            )
            db.execSQL(
                "CREATE TABLE IF NOT EXISTS answer (id INTEGER PRIMARY KEY, text TEXT NOT NULL, bias_lat REAL NOT NULL, " +
                    "bias_lon REAL NOT NULL, received_ms INTEGER NOT NULL, body TEXT NOT NULL, UNIQUE (text, bias_lat, bias_lon))"
            )
            db.execSQL(
                "CREATE TABLE IF NOT EXISTS answer_place (answer_id INTEGER NOT NULL, position INTEGER NOT NULL, object TEXT NOT NULL, " +
                    "PRIMARY KEY (answer_id, position))"
            )
            db.version = 1
            db.beginTransaction()
            try {
                val place = db.compileStatement("INSERT OR REPLACE INTO place (object, title, feature, saved_ms) VALUES (?, ?, ?, ?)")
                for ((key, f) in distinct) {
                    @Suppress("UNCHECKED_CAST")
                    val title = (f["properties"] as Map<String, Any?>)["name"] as String
                    place.bindString(1, key)
                    place.bindString(2, title)
                    place.bindString(3, JSONObject(f).toString())
                    place.bindLong(4, receivedMs)
                    place.executeInsert()
                }
                for (i in 1..extra) {
                    val f = feature("N${900_000 + i}", 46.0, 8.0, "Generated place $i")
                    place.bindString(1, "N${900_000 + i}")
                    place.bindString(2, "Generated place $i")
                    place.bindString(3, JSONObject(f).toString())
                    place.bindLong(4, receivedMs - (extra - i + 1) * 1000L)
                    place.executeInsert()
                }
                val answer = db.compileStatement(
                    "INSERT OR REPLACE INTO answer (text, bias_lat, bias_lon, received_ms, body) VALUES (?, ?, ?, ?, ?)"
                )
                answer.bindString(1, text)
                answer.bindDouble(2, bias.lat)
                answer.bindDouble(3, bias.lon)
                answer.bindLong(4, receivedMs)
                answer.bindString(5, body(features))
                val id = answer.executeInsert()
                val link = db.compileStatement("INSERT INTO answer_place (answer_id, position, object) VALUES (?, ?, ?)")
                keys.forEachIndexed { i, k ->
                    link.bindLong(1, id)
                    link.bindLong(2, i.toLong())
                    link.bindString(3, k)
                    link.executeInsert()
                }
                db.setTransactionSuccessful()
            } finally {
                db.endTransaction()
            }
        }
    }

    @Suppress("UNCHECKED_CAST")
    private fun keyOf(f: Map<String, Any?>): String = (f["properties"] as Map<String, Any?>).let { "${it["osm_type"]}${it["osm_id"]}" }

    private val eiger = feature("N31664302", 46.57763, 8.00547, "Eiger")
    private val eigerstrasse = feature("W2", 46.68377, 7.84393, "Eigerstrasse", city = "Interlaken")
    private val nameless = feature("N3", 46.6, 7.9, null)

    @Test
    fun thePlacesThatTheHarnessSavedAreReadAtTheStartAndMatchByTheStartOfAWord() {
        writeAsHarness("eiger", clock.now - 86_400_000L, listOf(eiger, eigerstrasse))
        val places = places()
        assertEquals(listOf("Eigerstrasse", "Eiger"), matches(places, "eig").map { it.title })
        assertEquals(listOf("Eigerstrasse", "Eiger"), matches(places, "EIGER").map { it.title })
        assertEquals(emptyList<String>(), matches(places, "iger").map { it.title })
        assertEquals("peak · Grindelwald, Bern, CH", sunshine.core.secondLine(matches(places, "eiger").last()))
    }

    @Test
    fun beforeThePlacesAreReadNothingMatchesAndTheListenerHearsWhenTheyAre() {
        writeAsHarness("eiger", clock.now, listOf(eiger))
        val places = Places(platform).also { opened += it }
        var heard = 0
        places.listen { heard++ }
        assertFalse(places.loaded)
        var found: List<Place>? = null
        places.matches("eig", interlaken) { found = it }
        tasks.runAll()
        assertEquals(1, heard)
        assertTrue(places.loaded)
        // The matching started before the places were read, on what was in memory then.
        assertEquals(emptyList<Place>(), found)
        assertEquals(listOf("Eiger"), matches(places, "eig").map { it.title })
    }

    @Test
    fun anAnswerIsSavedWithItsPlacesOncePerMapObjectInTheHarnesssLayout() {
        val places = places()
        var heard = 0
        places.listen { heard++ }
        val features = listOf(eiger, nameless, eigerstrasse, eiger)
        assertTrue(save(places, "eig", features, receivedMs = 5_000L))
        assertEquals(1, heard)
        assertEquals(
            listOf(listOf("N31664302", "Eiger", "5000"), listOf("W2", "Eigerstrasse", "5000")),
            rows("SELECT object, title, saved_ms FROM place ORDER BY object")
        )
        assertEquals(
            listOf(listOf("eig", "46.7", "7.9", "5000", body(features))),
            rows("SELECT text, bias_lat, bias_lon, received_ms, body FROM answer")
        )
        assertEquals(
            listOf(listOf("0", "N31664302"), listOf("1", "W2")),
            rows("SELECT position, object FROM answer_place ORDER BY position")
        )
        assertEquals(1, read { it.version })
        // The feature is kept whole, so a later read gives the same place.
        val reread = places()
        assertEquals(matches(places, "eig").map { it.key to it.title }, matches(reread, "eig").map { it.key to it.title })
        assertEquals(matches(places, "eig").map { secondLineOf(it) }, matches(reread, "eig").map { secondLineOf(it) })
    }

    private fun secondLineOf(p: Place) = sunshine.core.secondLine(p)

    @Test
    fun aPlaceSavedAgainIsSavedThenAndANewerAnswerReplacesTheOlder() {
        val places = places()
        save(places, "eig", listOf(eiger, eigerstrasse), receivedMs = 1_000L)
        save(places, "eiger", listOf(eiger), receivedMs = 2_000L)
        assertEquals(listOf(listOf("N31664302", "2000"), listOf("W2", "1000")), rows("SELECT object, saved_ms FROM place ORDER BY object"))
        save(places, "eig", listOf(eigerstrasse), receivedMs = 3_000L)
        assertEquals(listOf(listOf("eig", "3000"), listOf("eiger", "2000")), rows("SELECT text, received_ms FROM answer ORDER BY text"))
        assertEquals(
            listOf(listOf("eig", "0", "W2"), listOf("eiger", "0", "N31664302")),
            rows("SELECT a.text, p.position, p.object FROM answer_place p JOIN answer a ON a.id = p.answer_id ORDER BY a.text, p.position")
        )
        assertEquals(2, matches(places, "eig").size)
    }

    @Test
    fun anEmptyAnswerIsSavedToo() {
        val places = places()
        assertTrue(save(places, "zzz", emptyList(), receivedMs = 1_000L))
        val saved = answer(places, "zzz")
        assertNotNull(saved)
        assertEquals(1_000L, saved!!.receivedMs)
        assertEquals(emptyList<Place>(), saved.places)
    }

    @Test
    fun aSavedAnswerIsFoundByItsTextAndItsBiasAndListedAsAFreshOne() {
        writeAsHarness("eiger", 7_000L, listOf(eiger, eigerstrasse, eiger))
        val places = places()
        val saved = answer(places, "eiger")!!
        assertEquals(7_000L, saved.receivedMs)
        // Photon's order, the same object once (merged by name within 300 m).
        assertEquals(listOf("Eiger", "Eigerstrasse"), saved.places.map { it.title })
        assertNull(answer(places, "eiger", LatLon(46.6, 7.9)))
        assertNull(answer(places, "eige"))
        // The bias as the step writes it, a double, is found by the rounded bias the app computes.
        assertNotNull(answer(places, "eiger", sunshine.core.roundedBias(LatLon(46.6863, 7.8632))))
    }

    @Test
    fun theMatchesAreTheNearestFirstOneOfTheSameNameWithin300mAtMostTen() {
        val places = places()
        val near = (1..12).map { i -> feature("N${100 + i}", 46.6863 + i * 0.01, 7.8632, "Hotel $i") }
        val twins =
            listOf(
                feature("N201", 46.70, 7.8632, "Bahnhof"),
                feature("N202", 46.701, 7.8632, "Bahnhöf"),
                feature("N203", 46.80, 7.8632, "Bahnhof")
            )
        save(places, "hotel", near)
        save(places, "bahnhof", twins)
        assertEquals((1..10).map { "Hotel $it" }, matches(places, "hot").map { it.title })
        // The second is 111 m from the first and of the same name ignoring accents; the third is 11 km away.
        assertEquals(listOf("N201", "N203"), matches(places, "bahn").map { it.key })
    }

    @Test
    fun manyNearObjectsOfOneNameMadeOneDoNotKeepTheFartherMatchesOffTheList() {
        val places = places()
        // 25 map objects named Hotel within 30 m of the centre: one entry (FIND-4).
        val same = (0 until 25).map { i -> feature("N${300 + i}", 46.6863 + i * 0.00001, 7.8632, "Hotel") }
        // 12 other hotels, 1 km apart, all farther away.
        val farther = (1..12).map { i -> feature("N${400 + i}", 46.6863 + i * 0.01, 7.8632, "Hotel $i") }
        save(places, "hotel", same + farther)
        assertEquals(listOf("Hotel") + (1..9).map { "Hotel $it" }, matches(places, "hotel").map { it.title })
    }

    @Test
    fun beyondTheLimitTheSavedPlacesSavedLongestAgoAreRemoved() {
        // 20 000 places saved before: the generated ones of step 258, then the Eiger.
        writeAsHarness("eiger", 100_000_000L, listOf(eiger), extra = Places.MAX_PLACES - 1)
        val places = places()
        assertEquals(Places.MAX_PLACES.toString(), rows("SELECT COUNT(*) FROM place").single().single())
        assertEquals(
            listOf("Generated place 1"),
            matches(places, "generated place 1", LatLon(46.0, 8.0)).map { it.title }.filter {
                it ==
                    "Generated place 1"
            }
        )
        save(places, "eigerstrasse", listOf(eigerstrasse, feature("W3", 46.6, 7.9, "Eigerplatz")), receivedMs = 200_000_000L)
        assertEquals(Places.MAX_PLACES.toString(), rows("SELECT COUNT(*) FROM place").single().single())
        assertEquals(emptyList<List<String?>>(), rows("SELECT object FROM place WHERE title IN ('Generated place 1', 'Generated place 2')"))
        assertEquals(1, rows("SELECT object FROM place WHERE title = 'Generated place 3'").size)
        // In memory too: the removed ones match no more.
        val generated = matches(places, "generated", LatLon(46.0, 8.0))
        assertTrue(generated.isNotEmpty())
        assertEquals(
            emptyList<String>(),
            matches(places, "generated place 1", LatLon(46.0, 8.0)).filter {
                it.title == "Generated place 1"
            }.map { it.title }
        )
        assertEquals(
            listOf("Eigerplatz", "Eigerstrasse"),
            matches(places, "eigerp").map { it.title } + matches(places, "eigers").map { it.title }
        )
    }

    @Test
    fun beyondTheLimitTheAnswersReceivedLongestAgoAreRemoved() {
        val places = places()
        // Make the tables, then fill them with as many answers as the limit allows.
        save(places, "first", listOf(eiger), receivedMs = 1L)
        SQLiteDatabase.openDatabase(dbFile.path, null, SQLiteDatabase.OPEN_READWRITE).use { db ->
            db.beginTransaction()
            try {
                val answer = db.compileStatement(
                    "INSERT INTO answer (text, bias_lat, bias_lon, received_ms, body) VALUES (?, 46.8, 8.2, ?, '')"
                )
                for (i in 2..Places.MAX_ANSWERS) {
                    answer.bindString(1, "generated $i")
                    answer.bindLong(2, 1_000L + i)
                    answer.executeInsert()
                }
                db.setTransactionSuccessful()
            } finally {
                db.endTransaction()
            }
        }
        assertEquals(Places.MAX_ANSWERS.toString(), rows("SELECT COUNT(*) FROM answer").single().single())
        save(places, "newest", listOf(eigerstrasse), receivedMs = 10_000_000L)
        assertEquals(Places.MAX_ANSWERS.toString(), rows("SELECT COUNT(*) FROM answer").single().single())
        assertEquals(emptyList<List<String?>>(), rows("SELECT text FROM answer WHERE text = 'first'"))
        assertEquals(emptyList<List<String?>>(), rows("SELECT object FROM answer_place WHERE answer_id NOT IN (SELECT id FROM answer)"))
        assertNull(answer(places, "first"))
        assertNotNull(answer(places, "newest"))
        // The places stay: only answers beyond the limit go.
        assertEquals(listOf("Eigerstrasse", "Eiger"), matches(places, "eiger").map { it.title })
    }

    @Test
    fun clearingRemovesTheDatabaseAndEverySavedPlaceAndAnswer() {
        writeAsHarness("eiger", 7_000L, listOf(eiger))
        val places = places()
        var heard = 0
        places.listen { heard++ }
        assertTrue(clear(places))
        assertEquals(1, heard)
        assertFalse(dbFile.exists())
        assertTrue(Places.PLACES_DB in storage.deleted)
        assertEquals(emptyList<Place>(), matches(places, "eig"))
        assertNull(answer(places, "eiger"))
        // Saving goes on in a new database.
        assertTrue(save(places, "eiger", listOf(eiger)))
        assertEquals(listOf("Eiger"), matches(places, "eig").map { it.title })
        assertEquals(1, rows("SELECT object FROM place").size)
    }

    @Test
    fun whereTheDatabaseCannotBeRemovedEverySavedPlaceStays() {
        writeAsHarness("eiger", 7_000L, listOf(eiger))
        val places = places()
        storage.undeletable += Places.PLACES_DB
        assertFalse(clear(places))
        assertTrue(dbFile.exists())
        assertEquals(listOf("Eiger"), matches(places, "eig").map { it.title })
        assertNotNull(answer(places, "eiger"))
        // The next removal works (step 41 makes one fail).
        storage.undeletable.clear()
        assertTrue(clear(places))
        assertEquals(emptyList<Place>(), matches(places, "eig"))
    }

    @Test
    fun aSaveBegunBeforeAClearSavesNothingAfterIt() {
        val places = places()
        var saved: Boolean? = null
        places.save("eiger", bias, listOf(eiger), body(listOf(eiger)), 1_000L) { saved = it }
        places.clear {}
        tasks.runAll()
        assertEquals(false, saved)
        assertEquals(emptyList<Place>(), matches(places, "eig"))
    }

    @Test
    fun aDatabaseThatCannotBeOpenedSavesAndFindsNothingAndSearchGoesOn() {
        dbFile.parentFile!!.mkdirs()
        dbFile.mkdirs() // a folder where the database should be: it cannot be opened
        val places = places()
        assertFalse(save(places, "eiger", listOf(eiger)))
        assertEquals(emptyList<Place>(), matches(places, "eig"))
        assertNull(answer(places, "eiger"))
    }

    @Test
    fun aCancelledCallAnswersNothing() {
        val places = places()
        save(places, "eiger", listOf(eiger))
        var called = false
        places.matches("eig", interlaken) { called = true }.cancel()
        places.answer("eiger", bias) { called = true }.cancel()
        tasks.runAll()
        assertFalse(called)
    }
}
