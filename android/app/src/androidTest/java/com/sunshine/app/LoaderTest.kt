package com.sunshine.app

import android.database.sqlite.SQLiteDatabase
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The regions and their loaders against the tests' own tile server, without the page. The iPhone has the same tests in
 * `LoaderTests.swift`.
 */
@RunWith(AndroidJUnit4::class)
class LoaderTest {
    private val all = InstrumentationRegistry.getInstrumentation().targetContext.noBackupFilesDir.resolve("tests")
    /** One of its own, because the regions of the last test may still write into theirs. */
    private val folder = all.resolve("${System.nanoTime()}")
    private val list = folder.resolve("regions/regions.json")
    @Volatile private var isOnline = true
    @Volatile private var isStorageLow = false
    /** The network is gone, but too short for the phone to say so. */
    @Volatile private var isLost = false
    private lateinit var tiles: Map<TileSource, KeptTiles>
    private lateinit var regions: Regions

    @Before
    fun reset() {
        all.deleteRecursively()
        TileServer.reset()
        start()
    }

    /** As the app does at its start. */
    private fun start(limit: Long = 1L shl 30) {
        val gates = Server.entries.associateWith { Gate("Tests", it.limits) }
        tiles =
            TileSource.entries.associateWith { source ->
                val address = TileServer.ADDRESSES.getValue(source)
                KeptTiles(gates.getValue(source.server), source, address, { isOnline && !isLost }) { opened ->
                    TileStore(folder.resolve("${source.name.lowercase()}.db"), limit, opened)
                }
            }
        regions = Regions(list, tiles.mapValues { it.value.loader }, { isOnline }) { isStorageLow }
    }

    private fun add(id: Long, map: List<TileRange>, heights: List<TileRange> = emptyList()) =
        regions.add(id, "$id", mapOf(TileSource.MAP to map, TileSource.ELEVATION to heights))

    private data class Shown(val id: Long, val state: String, val done: Int, val all: Int)

    private fun shown(): List<Shown> {
        val list = org.json.JSONObject(regions.content).getJSONArray("regions")
        return List(list.length()) {
            list.getJSONObject(it).run { Shown(getLong("id"), getString("state"), getInt("done"), getInt("all")) }
        }
    }

    private fun states() = shown().map { it.state }

    private fun waitFor(states: List<String>, seconds: Int = 30) = Phone.waitUntil("$states", seconds) { states() == states }

    private fun get(id: TileId, source: TileSource = TileSource.MAP): CompletableFuture<TileAnswer> =
        CompletableFuture<TileAnswer>().also { tiles.getValue(source).get(id, it::complete) }

    private fun CompletableFuture<TileAnswer>.origin() = (get(30, TimeUnit.SECONDS) as TileAnswer.Tile).origin

    private fun clearBrowsed(source: TileSource = TileSource.MAP): Boolean =
        CompletableFuture<Boolean>().also { tiles.getValue(source).clear(it::complete) }.get(30, TimeUnit.SECONDS)

    /** What the stored tiles of a kind take, as the page hears it. */
    private fun bytes(source: String) = org.json.JSONObject(regions.content).getJSONObject("bytes").getLong(source)

    private val asked
        get() = TileServer.everything().map { it.path }

    private fun List<TileServer.Entry>.together() = maxOf { one -> count { it.start <= one.start && it.end!! > one.start } }

    /** So many begin within a second, at the most. */
    private fun List<TileServer.Entry>.inASecond() =
        map { it.start }.let { all -> all.maxOf { one -> all.count { it in one until one + 950 } } }

    /** E07-REQ-11, E07-REQ-14, E07-REQ-16, E07-REQ-17, INV-4: coarse to fine, at most 2 at once and 5 in any second for each server. */
    @Test
    fun aRegionIsLoadedCoarseToFineAndWithinTheLimits() {
        TileServer.rule("delay" to 300)
        val images = listOf(TileRange(6, 33, 22, 33, 22), TileRange(7, 66, 44, 67, 45), TileRange(8, 133, 89, 135, 91))
        add(1, images, heights = listOf(TileRange(10, 533, 360, 535, 364)))
        waitFor(listOf("downloading"))
        val seen = mutableSetOf<Int>()
        Phone.waitUntil("the end") {
            seen += shown().single().done
            states() == listOf("complete")
        }
        assertEquals(Shown(1, "complete", 29, 29), shown().single())
        assertTrue("$seen", seen.size > 4)
        val (map, heights) = TileServer.log() to TileServer.elevationLog()
        assertEquals(listOf(6) + List(4) { 7 } + List(9) { 8 }, map.map { it.zoom })
        assertEquals(15, heights.map { it.path }.toSet().size)
        for (log in listOf(map, heights)) {
            assertEquals(2, log.together())
            assertTrue("${log.inASecond()}", log.inASecond() >= 4)
            assertTrue("${TileServer.aheadOfPace(log)} ms", TileServer.aheadOfPace(log) <= TileServer.HELD_BACK_MS)
        }
        val region = org.json.JSONObject(regions.content).getJSONArray("regions").getJSONObject(0)
        assertTrue(System.currentTimeMillis() - region.getLong("completedAt") < 60_000)
        assertEquals(region.getLong("bytes"), bytes("map") + bytes("elevation"))
        assertTrue(region.getLong("bytes") > 29 * 100)
    }

    /** E09-REQ-17, REG-4: a region holds no tile of swisstopo and doesn't wait for its server. */
    @Test
    fun aRegionIsCompleteWithoutSwisstopo() {
        val kinds = listOf(TileSource.WINTER, TileSource.ROUTES)
        val sizes = kinds.map { (get(TileId(12, 1, 1), it).get(30, TimeUnit.SECONDS) as TileAnswer.Tile).data.size.toLong() }
        TileServer.rule("status" to 503, "retryAfter" to "60")
        assertEquals(TileAnswer.Unavailable, get(TileId(12, 2, 1), TileSource.WINTER).get(30, TimeUnit.SECONDS))
        TileServer.rule()
        add(1, listOf(TileRange(12, 1, 1, 3, 1)), heights = listOf(TileRange(12, 1, 1, 2, 1)))
        waitFor(listOf("complete"))
        assertEquals(Shown(1, "complete", 5, 5), shown().single())
        val region = org.json.JSONObject(regions.content).getJSONArray("regions").getJSONObject(0)
        assertEquals(region.getLong("bytes"), bytes("map") + bytes("elevation"))
        val paths = listOf("/12/1/1.jpeg", "/routes/12/1/1.png", "/12/2/1.jpeg")
        assertEquals(paths, TileServer.swisstopoLog().map { it.path })
        // Another start knows the bytes before anybody asks for a tile.
        start()
        fun bytesOfSwisstopo() = kinds.map { bytes(it.name.lowercase()) }
        Phone.waitUntil("its bytes") { bytesOfSwisstopo() == sizes }
        // The same place on the winter map and of the ski routes is a browsed tile.
        assertTrue(kinds.all(::clearBrowsed))
        Phone.waitUntil("no bytes") { bytesOfSwisstopo() == listOf(0L, 0L) }
        assertEquals(listOf("complete"), states())
    }

    /** E09-REQ-17, KEEP-1: what 0.16 has kept, before there was a winter map. */
    @Test
    fun theRegionsOfAnEarlierVersionStay() {
        add(1, listOf(TileRange(12, 1, 1, 2, 1)), heights = listOf(TileRange(12, 1, 1, 1, 1)))
        waitFor(listOf("complete"))
        // The first app is still there, but it does nothing any more.
        isOnline = false
        Thread.sleep(500)
        list.writeText(
            """
            [{"id":1,"text":"1","ranges":[{"source":"map","z":12,"west":1,"north":1,"east":2,"south":1},
            {"source":"elevation","z":12,"west":1,"north":1,"east":1,"south":1}],"isDeleted":false,"completedAt":1798800000000,"bytes":10},
            {"id":2,"text":"2","ranges":[{"source":"map","z":12,"west":3,"north":1,"east":4,"south":1}],"isDeleted":false,"bytes":0}]
            """,
        )
        for (new in listOf("winter", "routes")) SQLiteDatabase.deleteDatabase(folder.resolve("$new.db"))
        TileServer.reset()
        isOnline = true
        start()
        assertEquals("At once", listOf("complete", "downloading"), states())
        waitFor(listOf("complete", "complete"))
        val first = org.json.JSONObject(regions.content).getJSONArray("regions").getJSONObject(0)
        assertEquals(1_798_800_000_000 to 10L, first.getLong("completedAt") to first.getLong("bytes"))
        assertEquals(listOf("/12/3/1.png", "/12/4/1.png"), asked.sorted())
    }

    /** E07-REQ-09, NETW-3 */
    @Test
    fun eachTileIsAskedForOnce() {
        for (x in 1..2) get(TileId(12, x, 1)).origin()
        TileServer.rule("delay" to 700)
        add(1, listOf(TileRange(12, 1, 1, 6, 1)))
        add(2, listOf(TileRange(12, 4, 1, 8, 1)))
        Phone.waitUntil("the first request of the download") { TileServer.log().size >= 3 }
        // The map asks for tiles that the download is loading, and for others that it comes to later.
        val origins = (3..8).map { get(TileId(12, it, 1)) }.map { it.origin() }
        assertEquals(List(6) { Origin.NETWORK }, origins)
        waitFor(listOf("complete", "complete"))
        assertEquals((1..8).map { "/12/$it/1.png" }, asked.sorted())
    }

    /** E07-REQ-11, NETW-6: a tile that isn't published is done, and one that fails is asked for again until it comes. */
    @Test
    fun aRegionIsCompleteOnlyWithItsLastTile() {
        TileServer.rule("path" to "^/12/3/", "status" to 500)
        add(1, listOf(TileRange(12, 1, 1, 5, 1)))
        waitFor(listOf("no server"))
        Phone.waitUntil("all others") { shown().single().done == 4 }
        TileServer.rule("status" to 404)
        waitFor(listOf("complete"), seconds = 60)
        assertEquals(TileAnswer.NotPublished, get(TileId(12, 3, 1)).get(30, TimeUnit.SECONDS))
        val times = TileServer.log().filter { it.path == "/12/3/1.png" }.map { it.start }
        assertTrue("$times", times.zipWithNext().all { (one, next) -> next - one >= 4900 })
    }

    /** E07-REQ-17, NETW-8: the server as a whole is asked again after 5 s and then after 10 s, one request at a time. */
    @Test
    fun aFailingServerIsLeftAloneForLongerAndLonger() {
        TileServer.rule("path" to "png$", "status" to 503, "delay" to 500)
        add(1, listOf(TileRange(12, 1, 1, 30, 1)), listOf(TileRange(12, 1, 1, 90, 1)))
        Phone.waitUntil("three failures", 40) { TileServer.log().size >= 4 }
        val log = TileServer.log()
        // Another one was on its way when the first one failed.
        val waits = listOf(log[2].start - log[0].end!!, log[3].start - log[2].end!!)
        assertTrue("$waits", waits[0] in 4900..8000 && waits[1] in 9900..14_000)
        assertEquals("The other server goes on", "downloading", states().single())
        TileServer.rule()
        waitFor(listOf("complete"), seconds = 90)
    }

    /** E07-REQ-17, NETW-8: an answer that was on its way doesn't end the waiting. */
    @Test
    fun aServerThatFailsNowAndThenIsLeftAloneToo() {
        TileServer.rule("path" to "^/12/1/", "delay" to 3000)
        // The server never has the second one.
        add(1, listOf(TileRange(12, 1, 1, 1, 1), TileRange(4, 5, 1, 5, 1), TileRange(13, 1, 1, 3, 1)))
        Phone.waitUntil("the third request") { TileServer.log().size >= 3 }
        val (slow, failed, next) = TileServer.log()
        assertEquals(listOf(200, 500), listOf(slow.status, failed.status))
        assertTrue(slow.end!! > failed.end!!)
        assertTrue("${next.start - failed.end}", next.start - failed.end in 4900..8000)
        regions.delete(1)
    }

    /** NETW-9: the pause that a server asks for holds the download, too. */
    @Test
    fun aPauseHoldsTheDownload() {
        TileServer.rule("status" to 429, "retryAfter" to "8")
        add(1, listOf(TileRange(12, 1, 1, 3, 1)))
        Phone.waitUntil("the refusal") { TileServer.log().firstOrNull()?.end != null }
        TileServer.rule()
        waitFor(listOf("complete"), seconds = 40)
        val (first, others) = TileServer.log().run { first() to filter { it.status == 200 } }
        assertTrue("${others.first().start - first.end!!}", others.first().start - first.end in 7500..14_000)
    }

    /** E07-REQ-18, NETW-4: what the map needs doesn't wait for the download, not even behind it. */
    @Test
    fun theMapComesFirst() {
        // Longer than a slow phone needs to begin twenty requests.
        TileServer.rule("delay" to 6000)
        add(1, listOf(TileRange(12, 1, 1, 100, 1)))
        Phone.waitUntil("the download") { TileServer.log().size == 2 }
        List(20) { get(TileId(13, it, 1)) }.forEach { assertEquals(Origin.NETWORK, it.origin()) }
        val map = TileServer.log().filter { it.zoom == 13 }
        val (starts, ends) = map.map { it.start } to map.map { it.end!! }
        assertTrue("$starts $ends", starts.max() < ends.min())
        regions.delete(1)
    }

    /** E07-REQ-15, E07-REQ-16: the download of a deleted region stops, and the next one begins. */
    @Test
    fun aDeletedRegionIsGoneAtOnceAndTheNextOneBegins() {
        TileServer.rule("delay" to 400)
        add(1, listOf(TileRange(12, 1, 1, 50, 1)))
        add(2, listOf(TileRange(12, 1, 1, 2, 1), TileRange(13, 1, 1, 3, 1)))
        add(3, listOf(TileRange(14, 1, 1, 2, 1)))
        waitFor(listOf("downloading", "waiting", "waiting"))
        Phone.waitUntil("some tiles") { shown().first().done >= 4 }
        regions.delete(1)
        waitFor(listOf("downloading", "waiting"))
        val before = TileServer.log().size
        waitFor(listOf("complete", "complete"))
        val later = TileServer.log().drop(before + 1).map { it.zoom }
        assertEquals(later.sorted(), later)
        assertTrue("$later", later.all { it >= 13 })
        // What the deleted region had loaded counts as browsed, but for the tiles of the second one.
        assertTrue(clearBrowsed())
        TileServer.reset()
        assertEquals(listOf(Origin.STORAGE, Origin.STORAGE, Origin.NETWORK), (1..3).map { get(TileId(12, it, 1)).origin() })
    }

    /** E07-REQ-19, E07-REQ-20 */
    @Test
    fun theDownloadWaitsForTheNetworkAndForStorageAndGoesOn() {
        add(1, listOf(TileRange(12, 1, 1, 30, 1)))
        add(2, listOf(TileRange(13, 1, 1, 1, 1)))
        Phone.waitUntil("some tiles") { shown().firstOrNull()?.run { done >= 5 } == true }
        isOnline = false
        regions.look()
        waitFor(listOf("no network", "waiting"))
        Thread.sleep(1500)
        var before = TileServer.log().size
        Thread.sleep(2000)
        assertEquals(before, TileServer.log().size)
        isOnline = true
        isStorageLow = true
        regions.look()
        waitFor(listOf("no storage", "waiting"))
        Thread.sleep(2000)
        assertEquals(before, TileServer.log().size)
        isStorageLow = false
        regions.look()
        waitFor(listOf("complete", "complete"))
        assertEquals(31, asked.size)
        assertEquals(31, asked.toSet().size)
    }

    /** E07-REQ-19: nobody says that the network is there again when nobody has said that it was gone. */
    @Test
    fun aLossOfTheNetworkThatNobodyNoticesStopsNothing() {
        TileServer.rule("delay" to 300)
        add(1, listOf(TileRange(12, 1, 1, 12, 1)))
        Phone.waitUntil("some tiles") { shown().firstOrNull()?.run { done >= 3 } == true }
        isLost = true
        Thread.sleep(1500)
        isLost = false
        waitFor(listOf("complete"))
        assertEquals(12, asked.size)
    }

    /** E07-REQ-19, E07-REQ-20: what the phone's storage refuses for a while, and nobody says when it does no longer. */
    @Test
    fun theDownloadGoesOnWhenTilesCanBeWrittenAgain() {
        for (x in 1..2) get(TileId(12, x, 1)).origin()
        SQLiteDatabase.openDatabase(folder.resolve("map.db").path, null, SQLiteDatabase.OPEN_READWRITE).use {
            it.execSQL("BEGIN IMMEDIATE")
            add(1, listOf(TileRange(12, 1, 1, 6, 1)))
            waitFor(listOf("no storage"))
            it.execSQL("ROLLBACK")
        }
        waitFor(listOf("complete"))
        assertEquals(6, asked.size)
    }

    /** E07-REQ-27: what is there of a region stays from the moment on that it is added, however long it waits. */
    @Test
    fun whatIsThereOfAWaitingRegionStays() {
        for (x in 1..3) get(TileId(12, x, 1)).origin()
        isOnline = false
        add(1, listOf(TileRange(13, 1, 1, 9, 1)))
        add(2, listOf(TileRange(12, 1, 1, 2, 1)))
        waitFor(listOf("no network", "waiting"))
        Phone.waitUntil("what is there") { shown().last().done == 2 }
        assertTrue(clearBrowsed())
        assertEquals(listOf(Origin.STORAGE, Origin.STORAGE, Origin.NETWORK), (1..3).map { get(TileId(12, it, 1)).origin() })
        regions.delete(2)
        waitFor(listOf("no network"))
        assertTrue(clearBrowsed())
        assertEquals(Origin.NETWORK, get(TileId(12, 1, 1)).origin())
    }

    /** E07-REQ-19, E07-REQ-28: another start goes on with what is there, and a complete region stays one. */
    @Test
    fun anotherStartGoesOn() {
        add(1, listOf(TileRange(13, 1, 1, 2, 1)))
        add(2, listOf(TileRange(12, 1, 1, 20, 1)))
        Phone.waitUntil("some tiles") { shown().getOrNull(1)?.run { done >= 5 } == true }
        // The first app is still there, but it does nothing any more.
        isOnline = false
        regions.look()
        waitFor(listOf("complete", "no network"))
        Thread.sleep(1000)
        val loaded = TileServer.log().size
        start()
        assertEquals("At once", listOf("complete", "no network"), states())
        Phone.waitUntil("what is stored") { shown()[1].done > 0 }
        assertEquals(loaded - 2, shown()[1].done)
        isOnline = true
        regions.look()
        waitFor(listOf("complete", "complete"))
        assertEquals(22, asked.size)
    }

    /** E07-REQ-26: the list couldn't be written when the second region was added, and the app has ended. */
    @Test
    fun theTilesOfARegionThatTheListHasLostAreReleasedAtTheStart() {
        add(1, listOf(TileRange(12, 1, 1, 2, 1)))
        waitFor(listOf("complete"))
        val before = list.readBytes()
        add(2, listOf(TileRange(12, 2, 1, 4, 1)))
        waitFor(listOf("complete", "complete"))
        // The first app is still there, but it does nothing any more.
        Thread.sleep(500)
        list.writeBytes(before)
        start(limit = 0)
        fun kept() =
            SQLiteDatabase.openDatabase(folder.resolve("map.db").path, null, SQLiteDatabase.OPEN_READONLY).use { database ->
                database.rawQuery("SELECT x FROM tile ORDER BY x", null).use { buildList { while (it.moveToNext()) add(it.getInt(0)) } }
            }
        Phone.waitUntil("the first region alone") { kept() == listOf(1, 2) }
        assertEquals(listOf("complete"), states())
        assertEquals(4, asked.size)
    }

    /** E07-REQ-28: when the phone loses the stored tiles, a complete region is one no longer. */
    @Test
    fun aRegionWhoseTilesAreLostIsLoadedAgain() {
        add(1, listOf(TileRange(12, 1, 1, 4, 1)))
        waitFor(listOf("complete"))
        isOnline = false
        Thread.sleep(500)
        SQLiteDatabase.deleteDatabase(folder.resolve("map.db"))
        start()
        waitFor(listOf("no network"))
        assertEquals(0, shown().single().done)
        isOnline = true
        regions.look()
        waitFor(listOf("complete"))
        assertEquals(8, asked.size)
    }

    /** E07-REQ-33, NETW-5: an old tile of a region is shown at once and renewed beside, however often it is asked for meanwhile. */
    @Test
    fun anOldTileOfARegionIsShownAtOnceAndRenewed() {
        TileServer.rule("headers" to mapOf("ETag" to "\"a\"", "Cache-Control" to "max-age=0"))
        add(1, listOf(TileRange(12, 1, 1, 3, 1)))
        waitFor(listOf("complete"))
        TileServer.rule("headers" to mapOf("ETag" to "\"a\"", "Cache-Control" to "max-age=600"), "delay" to 2000)
        val start = System.currentTimeMillis()
        assertEquals(Origin.STORAGE, get(TileId(12, 2, 1)).origin())
        assertTrue(System.currentTimeMillis() - start < 1000)
        Phone.waitUntil("the request") { TileServer.log().size == 4 }
        assertEquals(Origin.STORAGE, get(TileId(12, 2, 1)).origin())
        Phone.waitUntil("the renewal") { TileServer.log().size == 4 && TileServer.log().last().end != null }
        assertEquals(304 to "\"a\"", TileServer.log().last().run { status to ifNoneMatch })
        assertEquals("/12/2/1.png", TileServer.log().last().path)
        Thread.sleep(300)
        // It is fresh again.
        assertEquals(Origin.STORAGE, get(TileId(12, 2, 1)).origin())
        Thread.sleep(1000)
        assertEquals(4, TileServer.log().size)
    }

    /** VIEW-6 */
    @Test
    fun aStoredTileIsGivenWhateverItsAgeAndWithoutARequest() {
        fun stored(id: TileId) =
            CompletableFuture<TileAnswer>().also { tiles.getValue(TileSource.MAP).stored(id, it::complete) }.get(30, TimeUnit.SECONDS)
        TileServer.rule("headers" to mapOf("Cache-Control" to "max-age=0"))
        get(TileId(16, 1, 1)).origin()
        assertEquals(Origin.STORAGE, (stored(TileId(16, 1, 1)) as TileAnswer.Tile).origin)
        assertEquals(TileAnswer.Unavailable, stored(TileId(16, 2, 1)))
        assertEquals(1, asked.size)
    }
}
