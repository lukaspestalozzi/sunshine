package sunshine.harness.world

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.test.core.app.ApplicationProvider
import java.io.File
import java.io.IOException
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import sunshine.harness.app.FaultyStorage
import sunshine.harness.app.HarnessApplication
import sunshine.harness.app.WorldStorageView
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.Scenario
import sunshine.harness.run.StoredWord

/** The stored formats that the definitions write and read, and the faults of the app's storage (steps 38, 41, 61, 219, 248). */
@RunWith(RobolectricTestRunner::class)
@Config(application = HarnessApplication::class)
class StorageTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val world =
        World(
            Scenario(
                "storage: test", "storage", "test", emptyList(), "storage.feature", 1,
                rule = null, isCase = false, timing = false, emulator = false, failsWith = null, jvmShards = null, steps = emptyList()
            )
        )
    private lateinit var storage: FaultyStorage
    private val key = TileKeyH(12, 2137, 1445)

    @Before
    fun start() {
        storage = FaultyStorage(context, WorldStorageView(world))
        world.clock.s.set(1_766_000_000_000L)
    }

    @Test
    fun aKeptTileIsItsFileAndItsRowInTheIndex() {
        val body = byteArrayOf(1, 2, 3, 4)
        StoredFormats.writeTile(
            context,
            StoredFormats.ELEVATION,
            key,
            StoredFormats.TileAnswer(body, mapOf("Cache-Control" to "max-age=60")),
            1000L
        )
        val file = File(context.noBackupFilesDir, "tiles/elevation/12/2137/1445")
        assertArrayEquals(body, file.readBytes())
        val row = StoredFormats.tileRow(context, StoredFormats.ELEVATION, key)!!
        assertFalse(row.notPublished)
        assertEquals(4L, row.size)
        assertEquals(1000L, row.receivedMs)
        assertEquals("max-age=60", JSONObject(row.headers).getString("cache-control"))
        assertEquals(4L, StoredFormats.tileBytes(context, StoredFormats.ELEVATION))
        assertEquals(0L, StoredFormats.tileBytes(context, StoredFormats.MAP))
        assertEquals(StoredFormats.ELEVATION to key, StoredFormats.tileOf(context, file))
        assertNull(StoredFormats.tileOf(context, File(context.noBackupFilesDir, "places.db")))
        SQLiteDatabase.openDatabase(File(context.noBackupFilesDir, "tiles.db").path, null, SQLiteDatabase.OPEN_READONLY).use {
            assertEquals(StoredFormats.VERSION, it.version)
        }
    }

    @Test
    fun aTileNotPublishedHasARowAndNoFile() {
        StoredFormats.writeTile(context, StoredFormats.MAP, key, StoredFormats.TileAnswer(null, emptyMap()), 5L)
        assertFalse(StoredFormats.tileFile(context, StoredFormats.MAP, key).exists())
        assertTrue(StoredFormats.tileRow(context, StoredFormats.MAP, key)!!.notPublished)
        assertNull(StoredFormats.tileRow(context, StoredFormats.ELEVATION, key))
    }

    @Test
    fun answersAndPlacesAreSavedInOneTransactionAndCounted() {
        val eiger = StoredFormats.Place("N31664302", "Eiger", JSONObject().put("type", "Feature"))
        val answer = StoredFormats.Answer("eiger", 46.8, 8.2, StoredFormats.featureCollection(emptyList()), listOf(eiger), 10L)
        val generated = (1..20_000).map {
            StoredFormats.Place("N${9_000_000_000L + it}", "Generated place $it", JSONObject()) to it.toLong()
        }
        val started = System.nanoTime()
        StoredFormats.saveAnswers(context, listOf(answer), generated)
        val seconds = (System.nanoTime() - started) / 1e9
        assertTrue("20 000 places in $seconds s", seconds < 10)
        assertEquals(20_001, StoredFormats.placeCount(context, null))
        assertEquals(1, StoredFormats.placeCount(context, "Eiger"))
        assertEquals(listOf("eiger"), StoredFormats.answerTexts(context))
        // The same text and bias again replaces the answer and its links.
        StoredFormats.saveAnswers(context, listOf(answer))
        assertEquals(listOf("eiger"), StoredFormats.answerTexts(context))
    }

    @Test
    fun nothingStoredReadsAsEmptyAndCreatesNoDatabase() {
        assertEquals(0, StoredFormats.placeCount(context, null))
        assertTrue(StoredFormats.answerTexts(context).isEmpty())
        assertNull(StoredFormats.tileRow(context, StoredFormats.MAP, key))
        assertFalse(File(context.noBackupFilesDir, "places.db").exists())
        assertFalse(File(context.noBackupFilesDir, "tiles.db").exists())
    }

    @Test
    fun regionsGetTheNextId() {
        assertEquals(1L, StoredFormats.nextRegionId(context))
        val region = StoredFormats.Region(
            46.7, 7.9, 17.0, 400.0, 800.0, 46.69, 7.89, 46.71, 7.91, 1L, 4L, null,
            listOf(Triple(StoredFormats.MAP, key, true), Triple(StoredFormats.ELEVATION, key, false))
        )
        StoredFormats.writeRegion(context, 1L, region)
        assertEquals(2L, StoredFormats.nextRegionId(context))
        StoredFormats.writeRegion(context, 2L, region)
        SQLiteDatabase.openDatabase(File(context.noBackupFilesDir, "regions.db").path, null, SQLiteDatabase.OPEN_READWRITE).use { db ->
            db.delete("region", "id = 2", null)
        }
        assertEquals("a removed region's id is not given again", 3L, StoredFormats.nextRegionId(context))
    }

    @Test
    fun aFullStorageWritesNothing() {
        val target = File(context.noBackupFilesDir, "tiles/map/1/0/0")
        storage.writeWhole(target, byteArrayOf(1))
        world.storage.condition = StorageCondition.FULL
        try {
            storage.writeWhole(target, byteArrayOf(2, 2))
            fail("a full storage writes nothing")
        } catch (e: IOException) {
            assertTrue(e.message!!.contains("No space left"))
        }
        assertArrayEquals(byteArrayOf(1), target.readBytes())
        world.storage.condition = StorageCondition.LOW
        storage.writeWhole(target, byteArrayOf(3))
        assertArrayEquals(byteArrayOf(3), target.readBytes())
    }

    @Test
    fun theReadsOfKeptTilesAreRecordedWithS() {
        val tile = StoredFormats.tileFile(context, StoredFormats.MAP, key)
        storage.writeWhole(tile, byteArrayOf(9))
        val other = File(context.filesDir, "other")
        storage.writeWhole(other, byteArrayOf(9))
        world.clock.s.set(1_766_000_005_000L)
        assertArrayEquals(byteArrayOf(9), storage.readWhole(tile))
        storage.readWhole(other)
        assertNull(storage.readWhole(StoredFormats.tileFile(context, StoredFormats.ELEVATION, key)))
        assertEquals(listOf(WorldStorage.TileRead(StoredFormats.MAP, key, 1_766_000_005_000L)), world.storage.reads)
    }

    @Test
    fun theNextRemovalOfTheSavedPlacesFailsOnce() {
        StoredFormats.saveAnswers(context, listOf(StoredFormats.Answer("a", 1.0, 2.0, "{}", emptyList(), 1L)))
        val db = File(context.noBackupFilesDir, StoredFormats.PLACES_DB)
        val other = File(context.filesDir, "x").apply { writeText("x") }
        world.storage.failNextRemoval(StoredWord.SAVED_PLACES)
        assertTrue(storage.delete(other))
        assertFalse(storage.delete(db))
        assertTrue(db.exists())
        assertTrue(storage.delete(db))
        assertFalse(db.exists())
    }

    @Test
    fun theNextRemovalOfBrowsedTilesLeavesOne() {
        val keys = listOf(TileKeyH(13, 1, 1), TileKeyH(13, 1, 2), TileKeyH(13, 2, 1))
        for (k in keys) storage.writeWhole(StoredFormats.tileFile(context, StoredFormats.MAP, k), byteArrayOf(1))
        world.storage.failNextRemoval(StoredWord.BROWSED_TILES)
        assertFalse(storage.delete(File(context.noBackupFilesDir, "tiles")))
        assertEquals(1, keys.count { StoredFormats.tileFile(context, StoredFormats.MAP, it).exists() })
        assertTrue(storage.delete(File(context.noBackupFilesDir, "tiles")))
        assertEquals(0, keys.count { StoredFormats.tileFile(context, StoredFormats.MAP, it).exists() })
        // A removal file by file: the first one stays.
        for (k in keys) storage.writeWhole(StoredFormats.tileFile(context, StoredFormats.MAP, k), byteArrayOf(1))
        world.storage.failNextRemoval(StoredWord.BROWSED_TILES)
        val results = keys.map { storage.delete(StoredFormats.tileFile(context, StoredFormats.MAP, it)) }
        assertEquals(listOf(false, true, true), results)
    }

    @Test
    fun anArmedEndStopsTheWriteAfterPartOfItAndLeavesTheOldFile() {
        val tile = StoredFormats.tileFile(context, StoredFormats.MAP, key)
        storage.writeWhole(tile, byteArrayOf(1, 1))
        var cut = 0
        world.storage.armTileEnd(StoredFormats.MAP, key, powerLoss = false) { cut++ }
        try {
            storage.writeWhole(tile, ByteArray(100) { 7 })
            fail("the write ends with the process")
        } catch (e: FaultyStorage.ProcessEnded) {
            assertTrue(e.message!!.contains("50 bytes"))
        }
        assertEquals(1, cut)
        assertArrayEquals(byteArrayOf(1, 1), tile.readBytes())
        val partial = tile.parentFile!!.listFiles()!!.single { it.name.endsWith(".partial") }
        assertEquals(50L, partial.length())
        // It fires once: the next write is whole.
        storage.writeWhole(tile, byteArrayOf(5))
        assertArrayEquals(byteArrayOf(5), tile.readBytes())
    }

    @Test
    fun aPowerLossLosesWhatWasNotSynced() {
        val tile = StoredFormats.tileFile(context, StoredFormats.ELEVATION, key)
        world.storage.armTileEnd(StoredFormats.ELEVATION, key, powerLoss = true) {}
        try {
            storage.writeWhole(tile, ByteArray(100))
            fail("the write ends with the power")
        } catch (e: FaultyStorage.ProcessEnded) {
            assertTrue(e.message!!.contains("0 bytes"))
        }
        assertFalse(tile.exists())
        assertTrue(world.storage.armedEnds.isEmpty())
    }
}
