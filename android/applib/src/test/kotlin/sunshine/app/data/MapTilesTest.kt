package sunshine.app.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import androidx.test.core.app.ApplicationProvider
import java.io.ByteArrayOutputStream
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode
import sunshine.app.platform.AndroidStorage
import sunshine.app.testhook.KeptTileKind
import sunshine.core.TileKey

/**
 * The map tiles (design D4.7, VIEW-6): memory, storage, network, one request a tile and only for
 * needed tiles (NETW-3), revalidation (NETW-5), failures (NETW-6), the retries of NETW-8 and the
 * network's return (STATE-2). The test's thread is the main thread.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class MapTilesTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val tasks = QueuedTasks()
    private val http = FakeHttp(clock)
    private val network = FakeConnectivity(true)
    private val hook = ReadsHook()
    private val platform = NetPlatform(clock, tasks, http, network, AndroidStorage(context), hook = hook)
    private val connectivity = Connectivity(platform)
    private val scheduler = Scheduler(platform, connectivity)
    private val tiles = TileStore(platform)
    private var map = MapTiles(platform, scheduler, tiles, connectivity)

    private val k = TileKey(13, 4274, 2891)
    private val k2 = TileKey(13, 4282, 2912)

    @After
    fun close() {
        map.close()
        scheduler.close()
        tiles.close()
        connectivity.close()
    }

    private fun png(color: Int = Color.rgb(200, 180, 120), size: Int = 256): ByteArray {
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        bitmap.eraseColor(color)
        return ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
    }

    private fun requests(key: TileKey) = http.sent.filter { it.url == MapTiles.url(key) }

    private fun need(vararg keys: TileKey) {
        map.need(keys.toList())
        tasks.runAll()
    }

    private fun keep(key: TileKey, body: ByteArray?, receivedMs: Long, headers: Map<String, String> = emptyMap()) {
        assertTrue(
            tiles.write(
                TileKind.MAP,
                key,
                Outcome.Answer(
                    if (body ==
                        null
                    ) {
                        404
                    } else {
                        200
                    },
                    headers,
                    body ?: ByteArray(0)
                ),
                receivedMs
            )
        )
    }

    private fun answer(exchange: FakeHttp.Exchange, status: Int = 200, headers: Map<String, String> = emptyMap(), body: ByteArray = png()) {
        exchange.answer(status, headers, body)
        tasks.runAll()
    }

    private fun image(key: TileKey): MapTile.Image = map.tile(key) as MapTile.Image

    // --- network, storage, memory ------------------------------------------------------------------------------

    @Test
    fun aNeededTileIsRequestedOnceShownAndKept() {
        assertSame(MapTile.Loading, map.tile(k))
        val before = map.changes.value
        need(k)
        assertSame(MapTile.Loading, map.tile(k))
        val request = requests(k).single()
        assertEquals("https://tile.opentopomap.org/13/4274/2891.png", request.url)
        assertNull(request.request.headers["If-None-Match"])
        answer(request, headers = mapOf("ETag" to "\"m1\""))
        val shown = image(k)
        assertEquals(TileSource.NETWORK, shown.source)
        assertEquals(256, shown.bitmap.width)
        assertTrue(map.changes.value > before)
        assertEquals("\"m1\"", tiles.read(TileKind.MAP, k)!!.headers["etag"])
        need(k)
        need(k, k2)
        assertEquals(1, requests(k).size)
        assertEquals(MemoryUse(256L * 256 * 4, 1), map.memory())
    }

    @Test
    fun aFreshKeptTileIsShownWithoutARequest() {
        keep(k, png(), clock.now - 6 * DAY)
        need(k)
        assertEquals(TileSource.STORAGE, image(k).source)
        assertTrue(http.sent.isEmpty())
        assertEquals(listOf(KeptTileKind.MAP to k), hook.reads.toList())
        assertEquals(clock.now, tiles.info(TileKind.MAP, k)!!.lastUsedMs)
    }

    @Test
    fun anExpiredKeptTileIsRevalidatedAndA304ShowsItFreshAgain() {
        keep(k, png(), clock.now - 8 * DAY, mapOf("ETag" to "\"m1\""))
        need(k)
        val request = requests(k).single()
        assertEquals("\"m1\"", request.request.headers["If-None-Match"])
        answer(request, 304, mapOf("Cache-Control" to "max-age=60"), ByteArray(0))
        assertEquals(TileSource.STORAGE, image(k).source)
        assertTrue(tiles.info(TileKind.MAP, k)!!.freshAt(clock.now + 59_000))
    }

    @Test
    fun anExpiredKeptTileWithALastModifiedIsAskedForWithIfModifiedSinceAndA200ReplacesIt() {
        keep(k, png(Color.RED), clock.now - 8 * DAY, mapOf("Last-Modified" to "Sat, 13 Dec 2025 10:00:00 GMT"))
        need(k)
        val request = requests(k).single()
        assertEquals("Sat, 13 Dec 2025 10:00:00 GMT", request.request.headers["If-Modified-Since"])
        answer(request, body = png(Color.BLUE))
        assertEquals(TileSource.NETWORK, image(k).source)
        assertEquals(Color.BLUE, image(k).bitmap.getPixel(10, 10))
        assertEquals(clock.now, tiles.info(TileKind.MAP, k)!!.receivedMs)
    }

    @Test
    fun a404IsNotPublishedAndKept() {
        need(k)
        answer(requests(k).single(), 404, body = ByteArray(0))
        assertSame(MapTile.NotPublished, map.tile(k))
        assertTrue(tiles.read(TileKind.MAP, k)!!.notPublished)
    }

    @Test
    fun anUnreadableAnswerIsAFailureAndNotKept() {
        need(k)
        answer(requests(k).single(), 200, body = byteArrayOf(1, 2, 3))
        assertSame(MapTile.Failed, map.tile(k))
        assertNull(tiles.info(TileKind.MAP, k))
    }

    @Test
    fun anImageOfAnotherSizeThan256PxIsUnreadable() {
        // SRC-1: the map's tiles are 256 px; the size is read before the pixels (NETW-6: a failure).
        need(k)
        answer(requests(k).single(), 200, body = png(size = 512))
        assertSame(MapTile.Failed, map.tile(k))
        assertNull(tiles.info(TileKind.MAP, k))
    }

    @Test
    fun onAFailureAKeptTileIsShownWhateverItsAgeAndRevalidatedAgainAfterGrowingWaits() {
        // NETW-6: the kept tile is shown; NETW-8 and NETW-5: the tile is still needed and expired,
        // so its revalidation is repeated after growing waits, as a failed tile's request is
        // (review C-R12: a failure behind a kept tile counted as a success and was never repeated).
        keep(k, png(), clock.now - 30 * DAY, mapOf("ETag" to "\"m1\""))
        val answered = HashSet<FakeHttp.Exchange>()
        val answerOpen = {
            for (e in requests(k).toList()) {
                if (!e.cancelled && answered.add(e)) answer(e, 503, body = ByteArray(0))
            }
        }
        need(k)
        answerOpen()
        assertEquals(TileSource.STORAGE, image(k).source)
        clock.advance(20_000L) {
            tasks.runAll()
            answerOpen()
        }
        val times = requests(k).map { it.sentAt - FakeClock.START }
        assertEquals(listOf(1_000L, 2_000L, 4_000L, 8_000L), times.zipWithNext { x, y -> y - x })
        assertTrue(requests(k).all { it.request.headers["If-None-Match"] == "\"m1\"" })
        assertEquals(TileSource.STORAGE, image(k).source)
        // A 304 at last makes it fresh: no more requests.
        clock.advance(16_000L) { tasks.runAll() }
        answer(requests(k).last(), 304, mapOf("Cache-Control" to "max-age=3600"), ByteArray(0))
        val n = requests(k).size
        clock.advance(10 * 60_000L) { tasks.runAll() }
        assertEquals(n, requests(k).size)
        assertEquals(TileSource.STORAGE, image(k).source)
    }

    @Test
    fun anExpiredTileHeldInMemoryIsRevalidatedWhenNeededAgain() {
        // NETW-5: an expired tile needed while online is revalidated, also one held in memory
        // (review C-R11: memory showed it whatever its age).
        need(k)
        answer(requests(k).single(), headers = mapOf("Cache-Control" to "max-age=60", "ETag" to "\"m1\""))
        need(k2)
        assertTrue(map.tile(k) is MapTile.Image)
        clock.advance(59_000L) { tasks.runAll() }
        need(k)
        assertEquals("fresh: from memory", 1, requests(k).size)
        need(k2)
        clock.advance(1_000L) { tasks.runAll() }
        need(k)
        assertEquals(2, requests(k).size)
        assertEquals("\"m1\"", requests(k)[1].request.headers["If-None-Match"])
        assertEquals("the kept image stays while it is revalidated", TileSource.NETWORK, image(k).source)
        answer(requests(k)[1], 304, mapOf("Cache-Control" to "max-age=60"), ByteArray(0))
        assertEquals(TileSource.STORAGE, image(k).source)
        need(k2)
        need(k)
        assertEquals(2, requests(k).size)
    }

    // --- retries (NETW-8) ----------------------------------------------------------------------------------------

    @Test
    fun aFailedTileStillNeededIsRequestedAgainAfterGrowingWaitsOfAtLeast1s() {
        // Every map tile is answered with HTTP 500 at once.
        val answered = HashSet<FakeHttp.Exchange>()
        val answerOpen = {
            for (e in requests(k).toList()) {
                if (!e.cancelled && answered.add(e)) answer(e, 500, body = ByteArray(0))
            }
        }
        need(k)
        answerOpen()
        assertSame(MapTile.Failed, map.tile(k))
        clock.advance(5 * 60_000L) {
            tasks.runAll()
            answerOpen()
        }
        val times = requests(k).map { it.sentAt - FakeClock.START }
        assertTrue("requests at $times", times.size >= 3)
        val gaps = times.zipWithNext { x, y -> y - x }
        assertEquals(listOf(1_000L, 2_000L, 4_000L, 8_000L, 16_000L, 32_000L, 64_000L, 128_000L), gaps)
        assertSame(MapTile.Failed, map.tile(k))
    }

    @Test
    fun eachGapIsLongerThanTheOneBeforeAlsoWhenAnAnswerTookLong() {
        need(k)
        clock.advance(9_000) { tasks.runAll() }
        answer(requests(k).single(), 500, body = ByteArray(0))
        // Sent at 0, failed at 9 s: the next is due 1 s later, at 10 s.
        clock.advance(1_000) { tasks.runAll() }
        assertEquals(2, requests(k).size)
        answer(requests(k)[1], 500, body = ByteArray(0))
        // The first gap was 10 s: the next comes more than 10 s after the second, not 2 s.
        clock.advance(9_999) { tasks.runAll() }
        assertEquals(2, requests(k).size)
        clock.advance(2) { tasks.runAll() }
        assertEquals(3, requests(k).size)
    }

    @Test
    fun aFailedTileNoLongerNeededIsNotRequestedAgain() {
        need(k)
        answer(requests(k).single(), 500, body = ByteArray(0))
        need(k2)
        clock.advance(5 * 60_000L) { tasks.runAll() }
        assertEquals(1, requests(k).size)
        assertTrue(clock.pending().none { it.contains("13/4274/2891") })
        need(k2, k)
        assertEquals(2, requests(k).size)
    }

    @Test
    fun aWaitingRequestOfATileNoLongerNeededIsDroppedUnsent() {
        val keys = (0 until 21).map { TileKey(13, 4000 + it, 2900) }
        need(*keys.toTypedArray())
        assertEquals(20, http.sent.size)
        assertEquals(1, scheduler.waiting(Server.MAP))
        val last = keys.last()
        need(*keys.dropLast(1).toTypedArray())
        answer(http.sent[0])
        assertTrue(requests(last).isEmpty())
        assertEquals(0, scheduler.waiting(Server.MAP))
        assertSame(MapTile.Loading, map.tile(last))
        need(*keys.toTypedArray())
        assertEquals(1, requests(last).size)
    }

    @Test
    fun aTileHigherInTheNeededOrderGoesFirst() {
        val keys = (0 until 20).map { TileKey(13, 4000 + it, 2900) }
        need(*keys.toTypedArray())
        map.need(keys + listOf(k))
        tasks.runAll()
        map.need(listOf(k2) + keys + listOf(k))
        tasks.runAll()
        assertEquals(2, scheduler.waiting(Server.MAP))
        answer(http.sent[0])
        assertEquals(MapTiles.url(k2), http.sent[20].url)
    }

    @Test
    fun aRequestInProgressForATileNoLongerNeededCompletesAndIsKept() {
        need(k)
        need(k2)
        answer(requests(k).single())
        assertNotNull(tiles.info(TileKind.MAP, k))
        assertEquals(TileSource.NETWORK, image(k).source)
    }

    // --- offline (STATE-2) -----------------------------------------------------------------------------------------

    @Test
    fun offlineAKeptTileIsShownWhateverItsAgeAndAMissingOneFailsWithoutARequest() {
        keep(k, png(), clock.now - 30 * DAY)
        network.set(false)
        need(k, k2)
        assertEquals(TileSource.STORAGE, image(k).source)
        assertSame(MapTile.Failed, map.tile(k2))
        clock.advance(5 * 60_000L) { tasks.runAll() }
        assertTrue(http.sent.isEmpty())
        network.set(true)
        clock.advance(0) { tasks.runAll() }
        assertEquals(1, requests(k2).size)
        // NETW-5: the kept tile shown offline is expired and still needed, so it is revalidated now
        // (review C-R11: it was shown whatever its age also online).
        assertEquals(1, requests(k).size)
        assertEquals(TileSource.STORAGE, image(k).source)
        answer(requests(k2).single())
        assertEquals(TileSource.NETWORK, image(k2).source)
        answer(requests(k).single())
        assertEquals(TileSource.NETWORK, image(k).source)
    }

    @Test
    fun whenTheNetworkReturnsAFailedTileIsRequestedAgainAtLeast1sAfterItsLastRequest() {
        need(k)
        answer(requests(k).single(), 500, body = ByteArray(0))
        network.set(false)
        clock.advance(200) { tasks.runAll() }
        network.set(true)
        clock.advance(799) { tasks.runAll() }
        assertEquals(1, requests(k).size)
        clock.advance(1) { tasks.runAll() }
        assertEquals(2, requests(k).size)
        assertEquals(1_000L, requests(k)[1].sentAt - requests(k)[0].sentAt)
    }

    @Test
    fun aRequestThatFailsOfflineIsNotRetriedUntilTheNetworkReturns() {
        val keys = (0 until 21).map { TileKey(13, 4000 + it, 2900) }
        need(*keys.toTypedArray())
        network.set(false)
        answer(http.sent[0])
        assertSame(MapTile.Failed, map.tile(keys.last()))
        clock.advance(5 * 60_000L) { tasks.runAll() }
        assertTrue(requests(keys.last()).isEmpty())
        network.set(true)
        clock.advance(5_000) { tasks.runAll() }
        assertEquals(1, requests(keys.last()).size)
    }

    // --- memory and close -----------------------------------------------------------------------------------------

    @Test
    fun memoryKeepsTheNeededImagesAnd128Others() {
        map.close()
        map = MapTiles(platform, scheduler, tiles, connectivity) { Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888) }
        val keys = (0 until 140).map { TileKey(15, it, 0) }
        for (key in keys) keep(key, byteArrayOf(1), clock.now)
        map.need(keys)
        tasks.runAll()
        assertEquals(140, map.memory().tiles)
        map.need(listOf(k))
        tasks.runAll()
        assertEquals(128, map.memory().tiles)
        // The least recently used went first.
        for (key in keys.take(12)) assertSame(MapTile.Loading, map.tile(key))
        for (key in keys.drop(12)) assertTrue(map.tile(key) is MapTile.Image)
    }

    // --- the image of large tiles ------------------------------------------------------------------------------

    /** [body] (a PNG) with a private chunk of [length] zeros before its `IEND`, as REG-7's scenarios pad tiles. */
    private fun padded(body: ByteArray, length: Int): ByteArray {
        val iend = body.size - 12
        val chunk = ByteArray(12 + length)
        java.nio.ByteBuffer.wrap(chunk).putInt(length).put("prVt".toByteArray(Charsets.US_ASCII))
        val crc = java.util.zip.CRC32().apply { update(chunk, 4, 4 + length) }
        java.nio.ByteBuffer.wrap(chunk, 8 + length, 4).putInt(crc.value.toInt())
        return body.copyOfRange(0, iend) + chunk + body.copyOfRange(iend, body.size)
    }

    @Test
    fun aPngIsDecodedFromItsChunksUpToItsImageDataAndKeptWhole() {
        val image = png()
        val big = padded(image, 4 shl 20)
        assertTrue(MapTiles.imageChunks(big).contentEquals(image))
        val decoded = mutableListOf<Int>()
        map.close()
        map = MapTiles(platform, scheduler, tiles, connectivity) { bytes ->
            decoded.add(bytes.size)
            android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        }
        need(k)
        answer(requests(k).single(), body = big)
        assertEquals(256, image(k).bitmap.width)
        assertEquals(listOf(image.size), decoded)
        assertEquals(big.size, tiles.read(TileKind.MAP, k)!!.body!!.size)
    }

    @Test
    fun bytesWithNothingToLeaveOutAreDecodedAsTheyAre() {
        val image = png()
        assertSame(image, MapTiles.imageChunks(image))
        val text = "not an image".toByteArray()
        assertSame(text, MapTiles.imageChunks(text))
        val cut = padded(image, 64).copyOfRange(0, image.size + 40)
        assertSame(cut, MapTiles.imageChunks(cut))
        val noImage = image.copyOfRange(0, 33) + image.copyOfRange(image.size - 12, image.size)
        assertSame(noImage, MapTiles.imageChunks(noImage))
    }

    @Test
    fun afterCloseNothingIsAskedOrShown() {
        need(k)
        val request = requests(k).single()
        map.close()
        answer(request)
        assertSame(MapTile.Loading, map.tile(k))
        need(k2)
        assertTrue(requests(k2).isEmpty())
    }

    private companion object {
        const val DAY = 24L * 60 * 60 * 1000
    }
}
