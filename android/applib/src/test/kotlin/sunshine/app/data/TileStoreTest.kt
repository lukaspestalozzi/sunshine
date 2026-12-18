package sunshine.app.data

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.test.core.app.ApplicationProvider
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.platform.AndroidStorage
import sunshine.app.testhook.KeptTileKind
import sunshine.core.TileKey

/**
 * The kept tiles (REG-1, KEEP-1, KEEP-2, KEEP-4, REG-7, NETW-5; design D9 gap 6) on the app's real
 * storage under Robolectric, in the layout of the harness's `StoredFormats`.
 */
@RunWith(RobolectricTestRunner::class)
class TileStoreTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val hook = ReadsHook()
    private val stores = ArrayList<TileStore>()

    private val elevation = TileKey(12, 2137, 1445)
    private val map = TileKey(13, 4274, 2891)
    private val map2 = TileKey(13, 4282, 2912)
    private val map3 = TileKey(13, 4275, 2894)

    /** The app's storage, with faults that a test arms. */
    private inner class TestStorage : AndroidStorage(context) {
        /** The next write is cut after this many bytes, as the end of the process would cut it: its temporary file stays. */
        var cutAfter: Int? = null

        /** Every write fails, as on a full device. */
        var full = false

        /** Files that cannot be removed. */
        val undeletable = HashSet<File>()

        override fun writeWhole(target: File, bytes: ByteArray) {
            if (full) throw IOException("No space left on device")
            val cut = cutAfter ?: return super.writeWhole(target, bytes)
            cutAfter = null
            target.parentFile!!.mkdirs()
            val temporary = File.createTempFile(".${target.name}.", ".partial", target.parentFile)
            FileOutputStream(temporary).use { it.write(bytes, 0, cut) }
            throw IOException("the process ended")
        }

        override fun delete(file: File): Boolean = if (file in undeletable) false else super.delete(file)

        /** Runs once before the next read of a body, as another thread's work would come between. */
        var beforeRead: (() -> Unit)? = null

        override fun readWhole(file: File): ByteArray? {
            beforeRead?.also { beforeRead = null }?.invoke()
            return super.readWhole(file)
        }
    }

    private val storage = TestStorage()

    /** A store as the graph of a start makes it. */
    private fun start(regionTiles: () -> List<RegionClaim> = { emptyList() }): TileStore =
        TileStore(NetPlatform(clock = clock, storageOrNull = storage, hook = hook), regionTiles).also { stores.add(it) }

    @After
    fun closeStores() {
        stores.forEach { it.close() }
    }

    private fun answer(status: Int = 200, body: ByteArray = ByteArray(0), headers: Map<String, String> = emptyMap()) =
        Outcome.Answer(status, headers, body)

    private fun bytes(n: Int, value: Int = 7) = ByteArray(n) { value.toByte() }

    private fun file(kind: String, key: TileKey) = File(context.noBackupFilesDir, "tiles/$kind/${key.z}/${key.x}/${key.y}")

    private fun indexFile() = File(context.noBackupFilesDir, "tiles.db")

    /** The index's row of a tile, read as the harness reads it. */
    private fun row(kind: String, key: TileKey): Map<String, Any?>? =
        SQLiteDatabase.openDatabase(indexFile().path, null, SQLiteDatabase.OPEN_READONLY).use { db ->
            db.rawQuery(
                "SELECT not_published, size, received_ms, last_used_ms, headers FROM tile WHERE kind = ? AND z = ? AND x = ? AND y = ?",
                arrayOf(kind, key.z.toString(), key.x.toString(), key.y.toString())
            ).use { c ->
                if (!c.moveToFirst()) {
                    null
                } else {
                    mapOf(
                        "not_published" to c.getInt(0),
                        "size" to c.getLong(1),
                        "received_ms" to c.getLong(2),
                        "last_used_ms" to c.getLong(3),
                        "headers" to c.getString(4)
                    )
                }
            }
        }

    private fun partials(): List<File> = File(context.noBackupFilesDir, "tiles").walkTopDown().filter {
        it.isFile &&
            it.name.endsWith(".partial")
    }.toList()

    // --- writing and reading -------------------------------------------------------------------------------

    @Test
    fun aKeptTileIsItsFileAndARowInTheLayoutOfStoredFormats() {
        val store = start()
        val received = clock.now - 50_000
        assertTrue(
            store.write(
                TileKind.ELEVATION,
                elevation,
                answer(
                    body = byteArrayOf(1, 2, 3),
                    headers = mapOf(
                        "ETag" to "\"v1\"",
                        "Cache-Control" to "max-age=60"
                    )
                ),
                received
            )
        )
        assertArrayEquals(byteArrayOf(1, 2, 3), file("elevation", elevation).readBytes())
        val row = row("elevation", elevation)!!
        assertEquals(0, row["not_published"])
        assertEquals(3L, row["size"])
        assertEquals(received, row["received_ms"])
        assertEquals(received, row["last_used_ms"])
        val headers = JSONObject(row["headers"] as String)
        assertEquals("\"v1\"", headers.getString("etag"))
        assertEquals("max-age=60", headers.getString("cache-control"))
        assertEquals(2, headers.length())

        val stored = store.read(TileKind.ELEVATION, elevation)!!
        assertArrayEquals(byteArrayOf(1, 2, 3), stored.body)
        assertFalse(stored.notPublished)
        assertEquals(received, stored.receivedMs)
        assertEquals(mapOf("etag" to "\"v1\"", "cache-control" to "max-age=60"), stored.headers)
        assertTrue(stored.freshAt(clock.now))
        assertFalse(stored.freshAt(clock.now + 10_000))
    }

    @Test
    fun aReadOfAKeptBodyIsReportedToTheHookButAMissingTileIsNot() {
        val store = start()
        store.write(TileKind.MAP, map, answer(body = bytes(4)), clock.now)
        store.write(TileKind.ELEVATION, elevation, answer(404), clock.now)
        assertNull(store.read(TileKind.MAP, map2))
        assertNotNull(store.read(TileKind.ELEVATION, elevation))
        assertNotNull(store.read(TileKind.MAP, map))
        assertEquals(listOf(KeptTileKind.MAP to map), hook.reads.toList())
    }

    @Test
    fun aTileOfTheOtherKindIsAnotherTile() {
        val store = start()
        val key = TileKey(12, 2137, 1445)
        store.write(TileKind.ELEVATION, key, answer(body = byteArrayOf(1)), clock.now)
        assertNull(store.read(TileKind.MAP, key))
        assertNull(store.info(TileKind.MAP, key))
        assertFalse(file("map", key).exists())
    }

    @Test
    fun putsCountTheTilesKeptOfEachKind() {
        val store = start()
        assertEquals(0L, store.puts(TileKind.ELEVATION))
        store.write(TileKind.ELEVATION, elevation, answer(body = bytes(10)), clock.now)
        store.write(TileKind.ELEVATION, elevation, answer(404), clock.now)
        assertFalse(store.write(TileKind.ELEVATION, elevation, answer(500), clock.now))
        store.write(TileKind.MAP, map, answer(body = bytes(3)), clock.now)
        assertEquals(2L, store.puts(TileKind.ELEVATION))
        assertEquals(1L, store.puts(TileKind.MAP))
    }

    @Test
    fun a404IsKeptAsNotPublishedWithoutAFile() {
        val store = start()
        store.write(TileKind.ELEVATION, elevation, answer(body = bytes(10)), clock.now - 1000)
        assertTrue(store.write(TileKind.ELEVATION, elevation, answer(404, headers = mapOf("Cache-Control" to "max-age=600")), clock.now))
        assertFalse(file("elevation", elevation).exists())
        val row = row("elevation", elevation)!!
        assertEquals(1, row["not_published"])
        assertEquals(0L, row["size"])
        val stored = store.read(TileKind.ELEVATION, elevation)!!
        assertTrue(stored.notPublished)
        assertNull(stored.body)
        assertEquals(mapOf("cache-control" to "max-age=600"), stored.headers)
        val info = store.info(TileKind.ELEVATION, elevation)!!
        assertTrue(info.notPublished)
        assertEquals(0L, info.size)
        assertEquals(Sizes(0, 0, 0, 0), store.sizes())
    }

    @Test
    fun answersOtherThan200And404AreNotKept() {
        val store = start()
        for (status in listOf(204, 304, 403, 429, 500, 503)) {
            assertFalse(store.write(TileKind.MAP, map, answer(status, body = bytes(3)), clock.now))
        }
        assertNull(store.info(TileKind.MAP, map))
        assertFalse(file("map", map).exists())
    }

    @Test
    fun aNewAnswerReplacesTheKeptTile() {
        val store = start()
        store.write(TileKind.MAP, map, answer(body = bytes(5, 1), headers = mapOf("ETag" to "\"v1\"")), clock.now - 1000)
        store.write(
            TileKind.MAP,
            map,
            answer(body = bytes(3, 2), headers = mapOf("Last-Modified" to "Sat, 20 Dec 2025 10:00:00 GMT")),
            clock.now
        )
        val stored = store.read(TileKind.MAP, map)!!
        assertArrayEquals(bytes(3, 2), stored.body)
        assertEquals(mapOf("last-modified" to "Sat, 20 Dec 2025 10:00:00 GMT"), stored.headers)
        assertEquals(clock.now, stored.receivedMs)
        assertEquals(Sizes(3, 0, 3, 0), store.sizes())
    }

    @Test
    fun aRowWhoseFileWentAwayIsNoKeptTile() {
        val store = start()
        store.write(TileKind.MAP, map, answer(body = bytes(5)), clock.now)
        file("map", map).delete()
        assertNull(store.read(TileKind.MAP, map))
        assertNull(store.info(TileKind.MAP, map))
        assertNull(row("map", map))
        assertEquals(Sizes(0, 0, 0, 0), store.sizes())
    }

    /**
     * Has [write] run on another thread while a read is between the tile's row and its body; the
     * read waits for it at most [WRITE_WAIT_MS] (a read that holds the tile's lock keeps it waiting),
     * and the write is let finish before this returns.
     */
    private fun writeDuringTheRead(write: () -> Unit): () -> Unit {
        val written = CountDownLatch(1)
        val writer = Thread {
            write()
            written.countDown()
        }
        storage.beforeRead = {
            writer.start()
            written.await(WRITE_WAIT_MS, TimeUnit.MILLISECONDS)
        }
        return {
            writer.join(10_000)
            assertFalse("the write ended", writer.isAlive)
        }
    }

    @Test
    fun aReadDoesNotDropTheNotPublishedTileThatAWriteKeptMeanwhile() {
        val store = start()
        store.write(TileKind.MAP, map, answer(body = bytes(5, 1)), clock.now - 1000)
        val finish = writeDuringTheRead { store.write(TileKind.MAP, map, answer(404), clock.now) }
        val stored = store.read(TileKind.MAP, map)
        finish()
        if (stored != null) assertArrayEquals(bytes(5, 1), stored.body)
        val kept = store.info(TileKind.MAP, map)
        assertNotNull("the 404 that the write kept is still kept", kept)
        assertTrue(kept!!.notPublished)
        assertEquals(1, row("map", map)!!["not_published"])
    }

    @Test
    fun aReadGivesTheBodyWithItsOwnHeaders() {
        val store = start()
        store.write(TileKind.MAP, map, answer(body = bytes(5, 1), headers = mapOf("ETag" to "\"v1\"")), clock.now - 1000)
        val finish = writeDuringTheRead {
            store.write(TileKind.MAP, map, answer(body = bytes(3, 2), headers = mapOf("ETag" to "\"v2\"")), clock.now)
        }
        val stored = store.read(TileKind.MAP, map)!!
        finish()
        val version = if (stored.body!!.contentEquals(bytes(5, 1))) "\"v1\"" else "\"v2\""
        assertEquals(mapOf("etag" to version), stored.headers)
        assertEquals(mapOf("etag" to "\"v2\""), store.read(TileKind.MAP, map)!!.headers)
    }

    @Test
    fun touchMarksATileAsUsedNow() {
        val store = start()
        store.write(TileKind.MAP, map, answer(body = bytes(5)), clock.now - DAY)
        assertEquals(clock.now - DAY, store.info(TileKind.MAP, map)!!.lastUsedMs)
        store.touch(TileKind.MAP, map)
        val info = store.info(TileKind.MAP, map)!!
        assertEquals(clock.now, info.lastUsedMs)
        assertEquals(clock.now - DAY, info.receivedMs)
    }

    // --- whole or not at all (KEEP-2, REG-1) -----------------------------------------------------------------

    @Test
    fun aWriteCutAfterPartOfTheBytesKeepsNothingAndItsLeftoverGoesAtTheNextStart() {
        val store = start()
        assertTrue(store.write(TileKind.MAP, map, answer(body = bytes(10)), clock.now))
        storage.cutAfter = 50
        assertFalse(store.write(TileKind.ELEVATION, elevation, answer(body = bytes(100)), clock.now))
        assertNull(store.info(TileKind.ELEVATION, elevation))
        assertNull(store.read(TileKind.ELEVATION, elevation))
        assertFalse(file("elevation", elevation).exists())
        assertNull(row("elevation", elevation))
        assertEquals(Sizes(10, 0, 10, 0), store.sizes())
        assertEquals(1, partials().size)
        assertEquals(50L, partials().single().length())
        store.close()

        val next = start()
        assertNull(next.read(TileKind.ELEVATION, elevation))
        assertEquals(emptyList<File>(), partials())
        assertArrayEquals(bytes(10), next.read(TileKind.MAP, map)!!.body)
        assertTrue(next.write(TileKind.ELEVATION, elevation, answer(body = bytes(100)), clock.now))
        assertArrayEquals(bytes(100), next.read(TileKind.ELEVATION, elevation)!!.body)
    }

    @Test
    fun aCutRewriteLeavesTheKeptTileAsItWas() {
        val store = start()
        store.write(TileKind.MAP, map, answer(body = bytes(8, 1), headers = mapOf("ETag" to "\"v1\"")), clock.now - 1000)
        storage.cutAfter = 4
        assertFalse(store.write(TileKind.MAP, map, answer(body = bytes(8, 2), headers = mapOf("ETag" to "\"v2\"")), clock.now))
        val stored = store.read(TileKind.MAP, map)!!
        assertArrayEquals(bytes(8, 1), stored.body)
        assertEquals("\"v1\"", stored.headers["etag"])
        assertEquals(clock.now - 1000, stored.receivedMs)
    }

    @Test
    fun aFullDeviceKeepsNothing() {
        val store = start()
        storage.full = true
        assertFalse(store.write(TileKind.MAP, map, answer(body = bytes(5)), clock.now))
        assertNull(store.info(TileKind.MAP, map))
        assertFalse(file("map", map).exists())
        assertEquals(Sizes(0, 0, 0, 0), store.sizes())
        storage.full = false
        assertTrue(store.write(TileKind.MAP, map, answer(body = bytes(5)), clock.now))
    }

    // --- the start (D9 gap 6) --------------------------------------------------------------------------------

    @Test
    fun atTheStartAFileWithoutARowAndARowWithoutAFileAreDropped() {
        val first = start()
        first.write(TileKind.MAP, map, answer(body = bytes(5)), clock.now)
        first.write(TileKind.MAP, map2, answer(body = bytes(6)), clock.now)
        first.write(TileKind.ELEVATION, elevation, answer(404), clock.now)
        first.close()
        file("map", map2).delete()
        val stray = file("map", TileKey(13, 1, 2))
        stray.parentFile!!.mkdirs()
        stray.writeBytes(bytes(9))
        val other = File(context.noBackupFilesDir, "tiles/map/13/notes.txt")
        other.writeText("x")

        val next = start()
        assertEquals(Sizes(5, 0, 5, 0), next.sizes())
        assertFalse(stray.exists())
        assertFalse(other.exists())
        assertNull(row("map", map2))
        assertNull(next.info(TileKind.MAP, TileKey(13, 1, 2)))
        assertArrayEquals(bytes(5), next.read(TileKind.MAP, map)!!.body)
        assertTrue(next.read(TileKind.ELEVATION, elevation)!!.notPublished)
    }

    @Test
    fun anIndexThatCannotBeOpenedIsBuiltAgainFromTheFiles() {
        val first = start()
        first.write(TileKind.MAP, map, answer(body = bytes(5), headers = mapOf("ETag" to "\"v1\"")), clock.now)
        first.write(TileKind.ELEVATION, elevation, answer(body = bytes(7)), clock.now)
        first.close()
        indexFile().writeBytes(ByteArray(4096) { (it * 31).toByte() })
        File(context.noBackupFilesDir, "tiles.db-journal").delete()

        val next = start()
        assertEquals(Sizes(5, 7, 5, 7), next.sizes())
        val stored = next.read(TileKind.MAP, map)!!
        assertArrayEquals(bytes(5), stored.body)
        assertEquals(0L, stored.receivedMs)
        assertEquals(emptyMap<String, String>(), stored.headers)
        assertFalse(stored.freshAt(clock.now))
        assertArrayEquals(bytes(7), next.read(TileKind.ELEVATION, elevation)!!.body)
        assertEquals(0, row("map", map)!!["not_published"])
    }

    @Test
    fun anIndexThatIsNotThereIsBuiltAgainFromTheFiles() {
        val first = start()
        first.write(TileKind.MAP, map, answer(body = bytes(5)), clock.now)
        first.close()
        for (suffix in listOf("", "-journal", "-wal", "-shm")) File(context.noBackupFilesDir, "tiles.db$suffix").delete()

        val next = start()
        assertArrayEquals(bytes(5), next.read(TileKind.MAP, map)!!.body)
        assertEquals(Sizes(5, 0, 5, 0), next.sizes())
    }

    @Test
    fun anIndexBuiltAgainGetsTheRegionsClaimsBackSoTrimmingKeepsTheirTiles() {
        val first = start()
        first.write(TileKind.MAP, map, answer(body = bytes(5)), clock.now, claimBy = 1)
        first.write(TileKind.MAP, map2, answer(body = bytes(5)), clock.now)
        first.close()
        for (suffix in listOf("", "-journal", "-wal", "-shm")) File(context.noBackupFilesDir, "tiles.db$suffix").delete()

        val next = start { listOf(RegionClaim(1, TileKind.MAP, map)) }
        assertTrue(next.claimed(TileKind.MAP, map))
        assertEquals(Sizes(10, 0, 5, 0), next.sizes())
        next.trim(0)
        assertArrayEquals(bytes(5), next.read(TileKind.MAP, map)!!.body)
        assertNull(next.read(TileKind.MAP, map2))
    }

    @Test
    fun anIndexThatTheHarnessWroteIsRead() {
        // The harness writes the tables of StoredFormats without the store's own indexes (step 37).
        context.noBackupFilesDir.mkdirs()
        SQLiteDatabase.openOrCreateDatabase(indexFile(), null).use { db ->
            db.execSQL(
                "CREATE TABLE tile (kind TEXT NOT NULL, z INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, " +
                    "not_published INTEGER NOT NULL, size INTEGER NOT NULL, received_ms INTEGER NOT NULL, last_used_ms INTEGER NOT NULL, " +
                    "headers TEXT NOT NULL, PRIMARY KEY (kind, z, x, y))"
            )
            db.execSQL(
                "CREATE TABLE claim (region_id INTEGER NOT NULL, kind TEXT NOT NULL, z INTEGER NOT NULL, x INTEGER NOT NULL, " +
                    "y INTEGER NOT NULL, PRIMARY KEY (region_id, kind, z, x, y))"
            )
            db.version = 1
            db.execSQL(
                "INSERT INTO tile VALUES ('elevation', 12, 2137, 1445, 0, 3, ${clock.now - 6 * DAY}, ${clock.now - 6 * DAY}, " +
                    "'{\"etag\":\"\\\"v1\\\"\"}')"
            )
            db.execSQL("INSERT INTO tile VALUES ('map', 13, 4274, 2891, 1, 0, ${clock.now - 8 * DAY}, ${clock.now - 8 * DAY}, '{}')")
            db.execSQL("INSERT INTO claim VALUES (1, 'elevation', 12, 2137, 1445)")
        }
        file("elevation", elevation).parentFile!!.mkdirs()
        file("elevation", elevation).writeBytes(byteArrayOf(1, 2, 3))

        val store = start()
        val stored = store.read(TileKind.ELEVATION, elevation)!!
        assertArrayEquals(byteArrayOf(1, 2, 3), stored.body)
        assertEquals("\"v1\"", stored.headers["etag"])
        assertTrue(stored.freshAt(clock.now))
        val notPublished = store.read(TileKind.MAP, map)!!
        assertTrue(notPublished.notPublished)
        assertFalse(notPublished.freshAt(clock.now))
        assertTrue(store.claimed(TileKind.ELEVATION, elevation))
        assertEquals(Sizes(0, 3, 0, 0), store.sizes())
    }

    // --- revalidation (NETW-5) -------------------------------------------------------------------------------

    @Test
    fun a304MakesTheKeptTileFreshAgainWithItsHeaders() {
        val store = start()
        store.write(
            TileKind.ELEVATION,
            elevation,
            answer(body = bytes(3), headers = mapOf("ETag" to "\"v1\"", "X-Other" to "kept")),
            clock.now - 8 * DAY
        )
        val before = store.info(TileKind.ELEVATION, elevation)!!
        assertFalse(before.freshAt(clock.now))
        assertEquals(mapOf("If-None-Match" to "\"v1\""), before.validators())
        val headers = mapOf("ETag" to "\"v1\"", "Cache-Control" to "max-age=3600")
        assertTrue(store.refresh(TileKind.ELEVATION, elevation, before.validators(), headers, clock.now))
        val after = store.read(TileKind.ELEVATION, elevation)!!
        assertArrayEquals(bytes(3), after.body)
        assertEquals(clock.now, after.receivedMs)
        assertEquals(mapOf("etag" to "\"v1\"", "x-other" to "kept", "cache-control" to "max-age=3600"), after.headers)
        assertTrue(after.freshAt(clock.now + 3_599_000))
        assertFalse(after.freshAt(clock.now + 3_600_000))
        assertEquals(clock.now, store.info(TileKind.ELEVATION, elevation)!!.lastUsedMs)
    }

    @Test
    fun aRefreshOfATileThatIsNotKeptDoesNothing() {
        val store = start()
        assertFalse(store.refresh(TileKind.MAP, map, mapOf("If-None-Match" to "\"v1\""), mapOf("ETag" to "\"v1\""), clock.now))
        assertNull(store.info(TileKind.MAP, map))
    }

    @Test
    fun a304ForAnAnswerThatANewerOneReplacedMeanwhileLeavesTheNewerOneAsItIs() {
        val store = start()
        store.write(TileKind.MAP, map, answer(body = bytes(3), headers = mapOf("ETag" to "\"v1\"")), clock.now - 8 * DAY)
        // Browsing revalidates v1 ...
        val sent = store.info(TileKind.MAP, map)!!.validators()
        // ... while a region's request keeps v2, expired too.
        store.write(TileKind.MAP, map, answer(body = bytes(4), headers = mapOf("ETag" to "\"v2\"")), clock.now - 8 * DAY, claimBy = 1)
        assertFalse(store.refresh(TileKind.MAP, map, sent, mapOf("ETag" to "\"v1\"", "Cache-Control" to "max-age=3600"), clock.now))
        val kept = store.read(TileKind.MAP, map)!!
        assertArrayEquals(bytes(4), kept.body)
        assertEquals(mapOf("etag" to "\"v2\""), kept.headers)
        assertEquals(clock.now - 8 * DAY, kept.receivedMs)
        assertFalse(kept.freshAt(clock.now))
    }

    @Test
    fun theValidatorsAreTheETagElseTheLastModified() {
        assertEquals(
            mapOf("If-None-Match" to "\"v1\""),
            conditionalHeaders(
                mapOf(
                    "etag" to "\"v1\"",
                    "last-modified" to "Sat, 20 Dec 2025 10:00:00 GMT"
                )
            )
        )
        assertEquals(mapOf("If-None-Match" to "W/\"v2\""), conditionalHeaders(mapOf("ETag" to "W/\"v2\"")))
        assertEquals(
            mapOf("If-Modified-Since" to "Sat, 20 Dec 2025 10:00:00 GMT"),
            conditionalHeaders(mapOf("last-modified" to "Sat, 20 Dec 2025 10:00:00 GMT"))
        )
        assertEquals(emptyMap<String, String>(), conditionalHeaders(mapOf("cache-control" to "max-age=60")))
    }

    // --- freshness (NETW-5) ----------------------------------------------------------------------------------

    @Test
    fun aKeptTileIsFreshForItsMaxAgeAndExpiredAfterIt() {
        val now = clock.now
        val headers = mapOf("cache-control" to "max-age=60")
        assertTrue(isFresh(headers, now - 50_000, now))
        assertFalse(isFresh(headers, now - 70_000, now))
        assertTrue(isFresh(headers, now - 59_999, now))
        assertFalse(isFresh(headers, now - 60_000, now))
        assertFalse(isFresh(mapOf("cache-control" to "max-age=0"), now, now))
    }

    @Test
    fun theAnswersAgeCountsTowardsTheAge() {
        val now = clock.now
        val headers = mapOf("cache-control" to "max-age=60", "age" to "30")
        assertTrue(isFresh(headers, now - 20_000, now))
        assertFalse(isFresh(headers, now - 40_000, now))
        assertFalse(isFresh(headers, now - 30_000, now))
        assertTrue(isFresh(mapOf("cache-control" to "max-age=60", "age" to "soon"), now - 50_000, now))
    }

    @Test
    fun aMaxAgeDecidesBeforeALaterExpires() {
        val now = clock.now
        val headers = mapOf("cache-control" to "max-age=60", "expires" to "Mon, 22 Dec 2025 11:00:00 GMT")
        assertFalse(isFresh(headers, now - 90_000, now))
        assertFalse(
            isFresh(mapOf("Cache-Control" to "public, max-age=60", "Expires" to "Mon, 22 Dec 2025 11:00:00 GMT"), now - 90_000, now)
        )
    }

    @Test
    fun withoutMaxAgeATileIsFreshUntilItsExpires() {
        val now = clock.now // 2025-12-21 11:00:00 UTC
        assertTrue(isFresh(mapOf("expires" to "Sun, 21 Dec 2025 11:30:00 GMT"), now - 8 * DAY, now))
        assertFalse(isFresh(mapOf("expires" to "Sun, 21 Dec 2025 10:59:00 GMT"), now - 3_600_000, now))
        assertFalse(isFresh(mapOf("expires" to "Sun, 21 Dec 2025 11:00:00 GMT"), now - 1000, now))
        assertFalse(isFresh(mapOf("expires" to "0"), now - 1000, now))
        assertFalse(isFresh(mapOf("expires" to "never"), now - 1000, now))
    }

    @Test
    fun withoutMaxAgeAndExpiresATileIsFreshForSevenDays() {
        val now = clock.now
        assertTrue(isFresh(emptyMap(), now - 6 * DAY, now))
        assertFalse(isFresh(emptyMap(), now - 8 * DAY, now))
        assertTrue(isFresh(emptyMap(), now - 7 * DAY + 1, now))
        assertFalse(isFresh(emptyMap(), now - 7 * DAY, now))
        assertFalse(isFresh(mapOf("etag" to "\"v1\""), now - 8 * DAY, now))
    }

    @Test
    fun aMaxAgeThatCannotBeReadIsNoMaxAge() {
        assertEquals(60L, maxAgeSeconds("max-age=60"))
        assertEquals(60L, maxAgeSeconds("public, MAX-AGE = 60, must-revalidate"))
        assertEquals(60L, maxAgeSeconds("max-age=\"60\""))
        assertEquals(60L, maxAgeSeconds("max-age=abc, max-age=60"))
        assertEquals(2_147_483_648L, maxAgeSeconds("max-age=99999999999999999999999"))
        assertNull(maxAgeSeconds(null))
        assertNull(maxAgeSeconds("no-cache"))
        assertNull(maxAgeSeconds("max-age="))
        assertNull(maxAgeSeconds("max-age=-1"))
        assertNull(maxAgeSeconds("s-maxage=60"))
        val now = clock.now
        assertTrue(isFresh(mapOf("cache-control" to "max-age=abc"), now - 6 * DAY, now))
        assertFalse(isFresh(mapOf("cache-control" to "max-age=abc"), now - 8 * DAY, now))
    }

    // --- sizes (KEEP-4) --------------------------------------------------------------------------------------

    @Test
    fun theSizesCountTheTilesDataPerKindAndOfThatTheBrowsedTiles() {
        val store = start()
        store.write(TileKind.MAP, map, answer(body = bytes(716 * 1024)), clock.now)
        store.write(TileKind.MAP, map2, answer(body = bytes(716 * 1024)), clock.now)
        store.write(TileKind.ELEVATION, elevation, answer(body = bytes(400 * 1024)), clock.now)
        store.write(TileKind.ELEVATION, TileKey(12, 1, 1), answer(404), clock.now)
        store.write(TileKind.ELEVATION, TileKey(14, 8551, 5789), answer(body = bytes(400 * 1024)), clock.now, 1L)
        assertEquals(Sizes(1432L * 1024, 800L * 1024, 1432L * 1024, 400L * 1024), store.sizes())
        store.close()
        assertEquals(Sizes(1432L * 1024, 800L * 1024, 1432L * 1024, 400L * 1024), start().sizes())
    }

    @Test
    fun withoutAKeptTileTheSizesAreZero() {
        assertEquals(Sizes(0, 0, 0, 0), start().sizes())
    }

    // --- browsed tiles (REG-7) -------------------------------------------------------------------------------

    @Test
    fun theLimitIsTheStoredSettingElseItsDefault() {
        assertEquals(512L * 1024 * 1024, start().limit())
        val prefs = context.getSharedPreferences(SettingsFormat.PREFERENCES, Context.MODE_PRIVATE)
        SettingsFormat.write(prefs.edit(), SettingsFormat.toEntries(StoredSettings(browsedLimitMiB = 128))).commit()
        assertEquals(128L * 1024 * 1024, start().limit())
        val store = start()
        store.trim(256L * 1024 * 1024)
        assertEquals(256L * 1024 * 1024, store.limit())
    }

    @Test
    fun overTheLimitTheLeastRecentlyUsedBrowsedTileIsRemovedAndNoTileOfARegion() {
        // REG-7's first scenario in bytes instead of MiB: limit 128, tiles of 40, 60 and 40.
        val store = start()
        store.trim(128)
        store.write(TileKind.MAP, map, answer(body = bytes(40)), clock.now - 3 * DAY)
        store.write(TileKind.MAP, map2, answer(body = bytes(60)), clock.now - 2 * DAY)
        val region = TileKey(17, 68665, 38151)
        store.write(TileKind.MAP, region, answer(body = bytes(100)), clock.now - 30 * DAY, 7L)
        store.touch(TileKind.MAP, map)
        assertEquals(Sizes(200, 0, 100, 0), store.sizes())
        assertTrue(store.write(TileKind.MAP, map3, answer(body = bytes(40)), clock.now))
        assertNull(store.info(TileKind.MAP, map2))
        assertFalse(file("map", map2).exists())
        assertNotNull(store.read(TileKind.MAP, map))
        assertNotNull(store.read(TileKind.MAP, map3))
        assertNotNull(store.read(TileKind.MAP, region))
        assertEquals(Sizes(180, 0, 80, 0), store.sizes())
    }

    @Test
    fun mapTilesAndElevationTilesEachHaveTheLimitForThemselves() {
        val store = start()
        store.trim(128)
        store.write(TileKind.MAP, map2, answer(body = bytes(20)), clock.now - 3 * DAY)
        store.write(TileKind.ELEVATION, TileKey(12, 2145, 1192), answer(body = bytes(120)), clock.now - 2 * DAY)
        store.write(TileKind.ELEVATION, elevation, answer(body = bytes(10)), clock.now)
        assertNull(store.info(TileKind.ELEVATION, TileKey(12, 2145, 1192)))
        assertNotNull(store.info(TileKind.ELEVATION, elevation))
        assertNotNull(store.info(TileKind.MAP, map2))
        assertEquals(Sizes(20, 10, 20, 10), store.sizes())
    }

    @Test
    fun loweringTheLimitRemovesTheLeastRecentlyUsedBrowsedTilesAtOnce() {
        val store = start()
        store.write(TileKind.MAP, map2, answer(body = bytes(90)), clock.now - 3 * DAY)
        store.write(TileKind.MAP, TileKey(13, 4366, 2866), answer(body = bytes(60)), clock.now - 2 * DAY)
        assertNotNull(store.info(TileKind.MAP, map2))
        store.trim(128)
        assertNull(store.info(TileKind.MAP, map2))
        assertFalse(file("map", map2).exists())
        assertNotNull(store.info(TileKind.MAP, TileKey(13, 4366, 2866)))
    }

    @Test
    fun aTileThatCannotBeRemovedIsSkippedAndTheNextOneGoes() {
        val store = start()
        store.write(TileKind.MAP, map, answer(body = bytes(50)), clock.now - 3 * DAY)
        store.write(TileKind.MAP, map2, answer(body = bytes(50)), clock.now - 2 * DAY)
        store.write(TileKind.MAP, map3, answer(body = bytes(50)), clock.now - DAY)
        storage.undeletable.add(file("map", map))
        store.trim(100)
        assertNotNull(store.info(TileKind.MAP, map))
        assertNull(store.info(TileKind.MAP, map2))
        assertNotNull(store.info(TileKind.MAP, map3))
    }

    @Test
    fun aClaimedTileIsNeverTrimmedAndBecomesBrowsedWhenItsRegionLetsGo() {
        val store = start()
        store.trim(100)
        store.write(TileKind.MAP, map, answer(body = bytes(80)), clock.now - 3 * DAY)
        store.claim(1, TileKind.MAP, map)
        store.claim(2, TileKind.MAP, map)
        assertTrue(store.claimed(TileKind.MAP, map))
        store.write(TileKind.MAP, map2, answer(body = bytes(80)), clock.now - 2 * DAY)
        assertEquals(Sizes(160, 0, 80, 0), store.sizes())
        store.release(1)
        assertTrue(store.claimed(TileKind.MAP, map))
        assertEquals(Sizes(160, 0, 80, 0), store.sizes())
        store.release(2)
        assertFalse(store.claimed(TileKind.MAP, map))
        // Both are browsed now, 160 over 100: the least recently used goes.
        assertNull(store.info(TileKind.MAP, map))
        assertNotNull(store.info(TileKind.MAP, map2))
        assertEquals(Sizes(80, 0, 80, 0), store.sizes())
    }

    @Test
    fun aTileWrittenForARegionIsClaimedAtOnceAndNotTrimmed() {
        val store = start()
        store.trim(10)
        assertTrue(store.write(TileKind.ELEVATION, elevation, answer(body = bytes(50)), clock.now, 3L))
        assertTrue(store.claimed(TileKind.ELEVATION, elevation))
        assertNotNull(store.info(TileKind.ELEVATION, elevation))
        assertEquals(Sizes(0, 50, 0, 0), store.sizes())
    }

    @Test
    fun aBrowsedTileThatARegionTakesOverIsNoLongerBrowsed() {
        val store = start()
        store.write(TileKind.MAP, map, answer(body = bytes(30)), clock.now - 30 * DAY)
        assertEquals(Sizes(30, 0, 30, 0), store.sizes())
        store.claim(5, TileKind.MAP, map)
        assertEquals(Sizes(30, 0, 0, 0), store.sizes())
        assertTrue(store.clearBrowsed())
        assertNotNull(store.read(TileKind.MAP, map))
    }

    @Test
    fun clearBrowsedRemovesEveryBrowsedTileAndLeavesTheRegionsTiles() {
        val store = start()
        store.write(TileKind.ELEVATION, elevation, answer(body = bytes(5)), clock.now)
        store.write(TileKind.MAP, map, answer(body = bytes(5)), clock.now)
        store.write(TileKind.ELEVATION, TileKey(12, 1, 1), answer(404), clock.now)
        store.write(TileKind.MAP, TileKey(17, 68415, 46317), answer(body = bytes(5)), clock.now, 1L)
        store.write(TileKind.ELEVATION, TileKey(14, 8551, 5789), answer(body = bytes(5)), clock.now, 1L)
        assertTrue(store.clearBrowsed())
        assertNull(store.info(TileKind.ELEVATION, elevation))
        assertNull(store.info(TileKind.MAP, map))
        assertNull(store.info(TileKind.ELEVATION, TileKey(12, 1, 1)))
        assertFalse(file("elevation", elevation).exists())
        assertFalse(file("map", map).exists())
        assertNotNull(store.read(TileKind.MAP, TileKey(17, 68415, 46317)))
        assertNotNull(store.read(TileKind.ELEVATION, TileKey(14, 8551, 5789)))
        assertEquals(Sizes(5, 5, 0, 0), store.sizes())
    }

    @Test
    fun aFailedClearingSaysSoAndRemovesWhatItCan() {
        val store = start()
        store.write(TileKind.ELEVATION, elevation, answer(body = bytes(5)), clock.now)
        store.write(TileKind.MAP, map, answer(body = bytes(5)), clock.now)
        storage.undeletable.add(file("elevation", elevation))
        assertFalse(store.clearBrowsed())
        assertNotNull(store.read(TileKind.ELEVATION, elevation))
        assertNull(store.info(TileKind.MAP, map))
        assertEquals(Sizes(0, 5, 0, 5), store.sizes())
    }

    // --- after the graph closed ------------------------------------------------------------------------------

    @Test
    fun afterCloseEveryCallDoesNothing() {
        val store = start()
        store.write(TileKind.MAP, map, answer(body = bytes(5)), clock.now)
        store.close()
        assertFalse(store.write(TileKind.MAP, map2, answer(body = bytes(5)), clock.now))
        assertFalse(file("map", map2).exists())
        assertNull(store.read(TileKind.MAP, map))
        assertNull(store.info(TileKind.MAP, map))
        assertFalse(store.refresh(TileKind.MAP, map, emptyMap(), emptyMap(), clock.now))
        assertFalse(store.clearBrowsed())
        assertFalse(store.claimed(TileKind.MAP, map))
        store.touch(TileKind.MAP, map)
        store.claim(1, TileKind.MAP, map)
        store.release(1)
        store.trim(0)
        store.close()
        assertTrue(file("map", map).exists())
    }

    @Test
    fun writesFromManyThreadsAllArrive() {
        val store = start()
        val threads = (0 until 8).map { t ->
            Thread {
                for (i in 0 until 25) {
                    store.write(
                        if (i % 2 ==
                            0
                        ) {
                            TileKind.MAP
                        } else {
                            TileKind.ELEVATION
                        },
                        TileKey(14, t, i),
                        answer(body = bytes(10)),
                        clock.now
                    )
                }
            }
        }
        threads.forEach { it.start() }
        threads.forEach { it.join() }
        assertEquals(Sizes(8 * 13 * 10L, 8 * 12 * 10L, 8 * 13 * 10L, 8 * 12 * 10L), store.sizes())
        store.close()
        assertEquals(Sizes(8 * 13 * 10L, 8 * 12 * 10L, 8 * 13 * 10L, 8 * 12 * 10L), start().sizes())
    }

    private companion object {
        const val DAY = 24L * 60 * 60 * 1000
        const val WRITE_WAIT_MS = 500L
    }
}
