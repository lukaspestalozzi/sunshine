package com.sunshine.app

import android.os.SystemClock
import androidx.core.content.edit
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.util.Optional
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CountDownLatch
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.abs
import okhttp3.Dns
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** The gate and the kept tiles against the tests' own tile server, without the page. */
@RunWith(AndroidJUnit4::class)
class GateTest {
    private val folder = InstrumentationRegistry.getInstrumentation().targetContext.noBackupFilesDir.resolve("tests")
    private var isOnline = true
    private val store = storeOf(TileSource.MAP)
    private val tiles = tilesOf(TileSource.MAP, store)
    private val tile = TileId(11, 1070, 721)

    @Before
    fun start() {
        folder.deleteRecursively()
        TileServer.reset()
    }

    private fun storeOf(source: TileSource) = TileStore(folder.resolve("${source.name}.db"), 1L shl 30)

    private fun tilesOf(
        source: TileSource,
        store: TileStore,
        address: String = TileServer.ADDRESSES.getValue(source),
        gate: Gate = Gate("Tests", source.server.limits),
    ) = KeptTiles(gate, source, address, { isOnline }) { store }

    /** All kinds with the gates of their servers, as the app has them. */
    private fun allTiles(): Map<TileSource, KeptTiles> {
        val gates = Server.entries.associateWith { Gate("Tests", it.limits) }
        return TileSource.entries.associateWith { tilesOf(it, storeOf(it), gate = gates.getValue(it.server)) }
    }

    private fun ask(id: TileId = tile, tiles: KeptTiles = this.tiles): TileAnswer {
        val answer = CompletableFuture<TileAnswer>()
        tiles.get(id, answer::complete)
        return answer.get(30, TimeUnit.SECONDS)
    }

    private fun data(answer: TileAnswer) = (answer as TileAnswer.Tile).data

    private fun origin(answer: TileAnswer) = (answer as TileAnswer.Tile).origin

    /** The server closes a connection that rests for more than 5 s. The next request must not fail on it. */
    @Test
    fun aTileArrivesAfterARest() {
        assertTrue(ask(TileId(11, 1, 1)) is TileAnswer.Tile)
        Thread.sleep(8000)
        assertTrue(ask(TileId(11, 2, 1)) is TileAnswer.Tile)
    }

    /** NETW-6: the elevation server has 20 s for its answer, but only 10 s for a connection. */
    @Test
    fun aServerThatCannotBeReachedFailsAfter10Seconds() {
        // It takes no connection, and once two wait, the phone answers no other one.
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            val waiting = List(3) { Socket() }
            for (socket in waiting) {
                try {
                    socket.connect(server.localSocketAddress, 500)
                } catch (_: SocketTimeoutException) {
                    // This one waits in vain already.
                }
            }
            val start = SystemClock.elapsedRealtime()
            val elevation = tilesOf(TileSource.ELEVATION, storeOf(TileSource.ELEVATION), "http://127.0.0.1:${server.localPort}")
            assertEquals(TileAnswer.Unavailable, ask(TileId(1, 2, 3), elevation))
            val waited = SystemClock.elapsedRealtime() - start
            assertTrue("$waited", waited in 9_900..14_000)
            waiting.forEach(Socket::close)
        }
    }

    /** NETW-6: nothing stops a phone that looks for the server's address, but the requests behind it don't wait for that. */
    @Test
    fun aRequestWhoseServerIsNotFoundFailsAfter10SecondsAndMakesRoom() {
        val (lookups, end) = AtomicInteger() to CountDownLatch(1)
        val dns = Dns {
            if (lookups.incrementAndGet() <= 3) end.await(60, TimeUnit.SECONDS)
            listOf(InetAddress.getByName("127.0.0.1"))
        }
        val photon = Photon(Gate("Tests", Photon.LIMITS, dns), BuildConfig.SEARCH_SERVER.replace("127.0.0.1", "photon.test"))
        val start = SystemClock.elapsedRealtime()
        val answers = List(4) { CompletableFuture<Pair<Boolean, Long>>() }
        val count = AtomicInteger()
        // One at a time: the last one is sent when the three before it have failed.
        for ((i, answer) in answers.withIndex()) {
            photon.get(question("$i")) {
                count.incrementAndGet()
                answer.complete((it != null) to SystemClock.elapsedRealtime() - start)
            }
        }
        val (arrived, waited) = answers.map { it.get(60, TimeUnit.SECONDS) }.unzip()
        assertEquals(listOf(false, false, false, true), arrived)
        assertTrue("$waited", (listOf(0L) + waited.take(3)).zipWithNext().all { (one, next) -> next - one in 9_900..14_000 })
        assertTrue("$waited", waited[3] - waited[2] < 4000)
        // What the first three say now comes too late.
        end.countDown()
        Thread.sleep(1000)
        assertEquals(4, count.get())
    }

    /** NETW-4: OpenTopoMap's 20, swisstopo's 20 and the elevation's 5 at the same time. */
    @Test
    fun eachServerHasItsOwnLimit() {
        TileServer.rule("delay" to 300)
        val all = allTiles().values.flatMap { tiles -> List(40) { tiles to it } }
        val answers = CountDownLatch(all.size)
        for ((tiles, x) in all) tiles.get(TileId(12, x, 1)) { answers.countDown() }
        assertTrue(answers.await(30, TimeUnit.SECONDS))
        fun together(log: List<TileServer.Entry>) = log.maxOf { one -> log.count { it.start <= one.start && it.end!! > one.start } }
        val logs = listOf(TileServer.log(), TileServer.elevationLog(), TileServer.swisstopoLog())
        assertEquals(listOf(40, 40, 80), logs.map { it.size })
        val (map, elevation, swisstopo) = logs.map(::together)
        assertTrue("$map", map in 10..20)
        assertTrue("$elevation", elevation in 3..5)
        assertTrue("$swisstopo", swisstopo in 10..20)
    }

    /** Sends a request for a tile of the winter map. Gives the server's status and how many ms after [start] it came. */
    private fun Gate.send(x: Int, start: Long): Pair<Gate.Request, CompletableFuture<Pair<Int?, Long>>> {
        val answer = CompletableFuture<Pair<Int?, Long>>()
        val message = okhttp3.Request.Builder().url("${BuildConfig.WINTER_SERVER}/12/$x/1.jpeg")
        val request = ask { it.send(message) { said -> answer.complete(said?.status to SystemClock.elapsedRealtime() - start) } }
        return request to answer
    }

    /** NETW-4: at most 4 in any 2 s, whenever they are asked for. One that is dropped while it waits is never sent. */
    @Test
    fun theRateHoldsInAnyTimeOfItsLength() {
        val gate = Gate("Tests", Limits(inProgress = 20, timeoutSeconds = 10, rate = Rate(count = 4, seconds = 2)))
        val start = SystemClock.elapsedRealtime()
        val (_, first) = gate.send(1, start)
        // A time that began with the first one would be over while the next three are still counted.
        Thread.sleep(1000)
        val later = SystemClock.elapsedRealtime() - start
        val others = (2..10).map { gate.send(it, start) }
        others[3].first.drop()
        val answers = listOf(first) + (others - others[3]).map { it.second }
        val (statuses, waited) = answers.map { it.get(30, TimeUnit.SECONDS) }.unzip()
        assertEquals(List(9) { 200 }, statuses)
        // The phone's own clock: none can have begun after its answer.
        val earliest = listOf(0L) + List(3) { later } + 2000L + List(3) { later + 2000 } + 4000L
        assertTrue("$waited", waited.zip(earliest).all { (one, least) -> one >= least })
        assertTrue("$waited", waited.last() < 8000)
        assertEquals(((1..10) - 5).toSet(), TileServer.winterLog().map { it.column }.toSet())
    }

    /** E09-REQ-14: what swisstopo allows is 1200 a minute, and renewals come on top. */
    @Test
    fun theWinterMapHasALimitForEachMinute() {
        val limits = Server.SWISSTOPO.limits
        assertEquals(listOf(20L, 900L, 60L), listOf(limits.inProgress.toLong(), limits.rate!!.count.toLong(), limits.rate.seconds))
    }

    /** NETW-4: without a network, the repeats use up nothing of the rate. */
    @Test
    fun aRequestWithoutAConnectionDoesNotCountForTheRate() {
        val gate = Gate("Tests", Limits(inProgress = 20, timeoutSeconds = 10, rate = Rate(count = 2, seconds = 60)))
        repeat(5) {
            val failure = CompletableFuture<Answer?>()
            // Nothing listens there.
            gate.ask { request -> request.send(okhttp3.Request.Builder().url("http://127.0.0.1:1/"), answered = failure::complete) }
            assertEquals(null, failure.get(20, TimeUnit.SECONDS))
        }
        val answers = (1..2).map { gate.send(it, 0).second }
        assertEquals(listOf(200, 200), answers.map { it.get(10, TimeUnit.SECONDS).first })
    }

    /** STATE-2: the gate says when its rate has held a request back for 2 s, and when it does no more. */
    @Test
    fun theGateSaysWhenItsRateSlowsTheMapDown() {
        val gate = Gate("Tests", Limits(inProgress = 20, timeoutSeconds = 10, rate = Rate(count = 1, seconds = 5)))
        val start = SystemClock.elapsedRealtime()
        val told = LinkedBlockingQueue<Pair<Boolean, Long>>()
        gate.slowedListeners += { told += gate.isSlowed to SystemClock.elapsedRealtime() - start }
        gate.send(1, start)
        gate.send(2, start)
        val (isSlowed, at) = told.poll(10, TimeUnit.SECONDS)!!
        assertTrue("$at", isSlowed && at in 2000 until 5000)
        val (isStillSlowed, end) = told.poll(10, TimeUnit.SECONDS)!!
        assertTrue("$end", !isStillSlowed && end >= 5000)
        // One that nobody needs any more isn't held back.
        val (third, _) = gate.send(3, start)
        assertEquals(true, told.poll(10, TimeUnit.SECONDS)!!.first)
        third.drop()
        assertEquals(false, told.poll(1, TimeUnit.SECONDS)!!.first)
    }

    /** STATE-2: not for the number of requests in progress, nor for a pause of the server. */
    @Test
    fun onlyTheRateSlowsTheMapDown() {
        val limits = Limits(inProgress = 1, timeoutSeconds = 10, rate = Rate(count = 900, seconds = 60))
        val (crowded, paused) = List(2) { Gate("Tests", limits) }
        val told = LinkedBlockingQueue<Boolean>()
        for (gate in listOf(crowded, paused)) gate.slowedListeners += { told += gate.isSlowed }
        TileServer.rule("status" to 503, "retryAfter" to "30")
        assertEquals(503, paused.send(1, 0).second.get(30, TimeUnit.SECONDS).first)
        TileServer.rule("delay" to 5000)
        val requests = listOf(crowded to 2, crowded to 3, paused to 4).map { (gate, x) -> gate.send(x, 0).first }
        assertEquals(null, told.poll(3, TimeUnit.SECONDS))
        // From the last one on, so that none of them reaches the server during the next test.
        requests.reversed().forEach { it.drop() }
    }

    /** NETW-4, NETW-9: the longer of both waits counts. */
    @Test
    fun theRateAndAPauseHoldTogether() {
        val gate = Gate("Tests", Limits(inProgress = 20, timeoutSeconds = 10, rate = Rate(count = 1, seconds = 1)))
        TileServer.rule("status" to 429, "retryAfter" to "3")
        val start = SystemClock.elapsedRealtime()
        val refusal = gate.send(1, start).second.get(30, TimeUnit.SECONDS)
        assertEquals(429, refusal.first)
        TileServer.rule()
        val (second, third) = (2..3).map { gate.send(it, start).second }.map { it.get(30, TimeUnit.SECONDS) }
        assertEquals(listOf(200, 200), listOf(second.first, third.first))
        assertTrue("$second", second.second >= 3000)
        assertTrue("$third", third.second >= 4000)
    }

    /** REG-1, NETW-5 */
    @Test
    fun aFreshTileIsUsedWithoutARequest() {
        val first = data(ask())
        assertArrayEquals(first, data(ask()))
        // As after a restart of the app.
        assertArrayEquals(first, data(ask(tiles = tilesOf(TileSource.MAP, storeOf(TileSource.MAP)))))
        assertEquals(1, TileServer.log().size)
    }

    /** NETW-5: `max-age` less `Age`, else until `Expires`, else 7 days. */
    @Test
    fun theServerSaysHowLongATileIsFresh() {
        val day = 86_400_000L
        val now = System.currentTimeMillis()
        val expires = "Sat, 01 Jan 2050 00:00:00 GMT"
        for ((x, headers, expected) in
            listOf(
                Triple(1, mapOf("Cache-Control" to "public, max-age=604800", "Age" to "86400", "Expires" to expires), now + 6 * day),
                Triple(2, mapOf("Cache-Control" to "max-age=60"), now + 60_000),
                Triple(3, mapOf("Cache-Control" to "public", "Expires" to expires), 2_524_608_000_000),
                Triple(4, mapOf("Expires" to "0"), now),
                Triple(5, emptyMap(), now + 7 * day),
                Triple(6, mapOf("Cache-Control" to "max-age=60", "Age" to "3600"), now - 3_540_000),
            )) {
            TileServer.rule("headers" to headers)
            ask(TileId(11, x, 1))
            val freshUntil = store.find(TileId(11, x, 1))!!.freshUntil
            assertTrue("$headers: $freshUntil in place of $expected", abs(freshUntil - expected) < 20_000)
        }
    }

    /**
     * NETW-5: a tile of swisstopo is fresh for 7 days, whatever the server says. After that it is shown at once, and renewed
     * beside everything else, those of both kinds within the limits of one server.
     */
    @Test
    fun aTileOfSwisstopoIsFreshFor7Days() {
        val kinds = listOf(TileSource.WINTER, TileSource.ROUTES)
        val gate = Gate("Tests", Server.SWISSTOPO.limits)
        val stores = kinds.associateWith(::storeOf)
        val tiles = stores.map { (kind, store) -> tilesOf(kind, store, gate = gate) }
        fun daysLeft() = stores.values.map { (it.find(tile)!!.freshUntil - System.currentTimeMillis()) / 86_400_000.0 }
        // What its server often says: the answer is older than it may be.
        val headers = mapOf("ETag" to "\"a\"", "Cache-Control" to "max-age=3600", "Age" to "9000")
        TileServer.rule("headers" to headers)
        val data = tiles.map { data(ask(tiles = it)) }
        for (left in daysLeft()) assertEquals(7.0, left, 0.01)
        assertEquals(List(2) { Origin.STORAGE }, tiles.map { origin(ask(tiles = it)) })
        assertEquals(2, TileServer.swisstopoLog().size)

        TileServer.reset()
        for ((store, picture) in stores.values.zip(data)) store.keep(tile, KeptTile(picture, System.currentTimeMillis() - 1, "\"a\"", null))
        TileServer.rule("headers" to headers, "delay" to 1000)
        assertEquals(List(2) { Origin.STORAGE }, tiles.map { origin(ask(tiles = it)) })
        Phone.waitUntil("the renewals", 10) { daysLeft().all { it > 6 } }
        val renewals = TileServer.swisstopoLog()
        assertEquals(List(2) { 304 to "\"a\"" }, renewals.map { it.status to it.ifNoneMatch })
    }

    /** NETW-5: a conditional request with the `ETag`, else with `Last-Modified`; 304 makes the tile fresh again. */
    @Test
    fun anExpiredTileIsAskedForWithACondition() {
        val date = "Fri, 25 Dec 2026 10:00:00 GMT"
        for ((x, validators, expected) in
            listOf(
                Triple(1, mapOf("ETag" to "\"a\"", "Last-Modified" to date), "\"a\"" to ""),
                Triple(2, mapOf("Last-Modified" to date), "" to date),
                Triple(3, emptyMap(), "" to ""),
            )) {
            val id = TileId(11, x, 1)
            TileServer.reset()
            TileServer.rule("headers" to validators + ("Cache-Control" to "max-age=0"))
            val first = data(ask(id))
            TileServer.rule("headers" to validators + ("Cache-Control" to "max-age=600"))
            assertArrayEquals(first, data(ask(id)))
            assertArrayEquals(first, data(ask(id)))
            val log = TileServer.log()
            assertEquals("$validators", listOf(200, if (validators.isEmpty()) 200 else 304), log.map { it.status })
            assertEquals("$validators", listOf("" to "", expected), log.map { it.ifNoneMatch to it.ifModifiedSince })
        }
    }

    /** E02-REQ-24: a tile that the server only confirms needed a request, one that is used in place of an answer didn't. */
    @Test
    fun aTileSaysWhereItCameFrom() {
        assertEquals(Origin.NETWORK, origin(ask()))
        assertEquals(Origin.STORAGE, origin(ask()))
        val old = TileId(11, 1, 1)
        TileServer.rule("headers" to mapOf("ETag" to "\"a\"", "Cache-Control" to "max-age=0"))
        assertEquals(Origin.NETWORK, origin(ask(old)))
        assertEquals(Origin.NETWORK, origin(ask(old)))
        assertEquals(listOf(200, 200, 304), TileServer.log().map { it.status })
        TileServer.rule("status" to 500)
        assertEquals(Origin.STORAGE, origin(ask(old)))
        isOnline = false
        assertEquals(Origin.STORAGE, origin(ask(old)))
        assertEquals(4, TileServer.log().size)
    }

    private fun clear(): Boolean {
        val answer = CompletableFuture<Boolean>()
        tiles.clear(answer::complete)
        return answer.get(30, TimeUnit.SECONDS)
    }

    /** E02-REQ-19, E02-REQ-20 */
    @Test
    fun theKeptTilesCanBeLimitedAndClearedWithoutARequest() {
        ask()
        tiles.limit(0)
        assertEquals(Origin.NETWORK, origin(ask()))
        tiles.limit(1L shl 30)
        assertTrue(clear())
        assertEquals(2, TileServer.log().size)
        assertEquals(Origin.NETWORK, origin(ask()))
        assertEquals(Origin.STORAGE, origin(ask()))
    }

    /** INV-4 */
    @Test
    fun aLowerLimitAndClearingChangeNothingForTheRequestsOnTheirWay() {
        TileServer.rule("delay" to 300)
        val answers = List(60) { x -> CompletableFuture<TileAnswer>().also { tiles.get(TileId(12, x, 1), it::complete) } }
        Thread.sleep(400)
        tiles.limit(1000)
        assertTrue(clear())
        for (answer in answers) assertEquals(Origin.NETWORK, origin(answer.get(30, TimeUnit.SECONDS)))
        val log = TileServer.log()
        assertEquals((0 until 60).toSet(), log.map { it.column }.toSet())
        assertEquals(60, log.size)
        val together = log.maxOf { one -> log.count { it.start <= one.start && it.end!! > one.start } }
        assertTrue("$together", together in 10..20)
    }

    /** E02-REQ-29: at a start the app knows the limit by itself, before the page has said anything. */
    @Test
    fun theChosenLimitHoldsFromTheStart() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        context.noBackupFilesDir.resolve("tiles").deleteRecursively()
        context.getSharedPreferences("settings", 0).edit(commit = true) { putInt("tilesLimit", 0) }
        lateinit var tiles: KeptTiles
        InstrumentationRegistry.getInstrumentation().runOnMainSync { tiles = Sunshine.of(context).tiles.getValue(TileSource.MAP) }
        // A single tile always has room.
        val origins = listOf(1, 1, 2, 1).map { origin(ask(TileId(11, it, 1), tiles)) }
        context.deleteSharedPreferences("settings")
        assertEquals(listOf(Origin.NETWORK, Origin.STORAGE, Origin.NETWORK, Origin.NETWORK), origins)
    }

    /** REG-7: each kind has the limit for itself. */
    @Test
    fun noKindTakesRoomFromTheOthers() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        context.noBackupFilesDir.resolve("tiles").deleteRecursively()
        context.getSharedPreferences("settings", 0).edit(commit = true) { putInt("tilesLimit", 0) }
        lateinit var sunshine: Sunshine
        InstrumentationRegistry.getInstrumentation().runOnMainSync { sunshine = Sunshine.of(context) }
        fun origin(source: TileSource, x: Int) = origin(ask(TileId(11, x, 1), sunshine.tiles.getValue(source)))
        // A single tile always has room.
        val first = TileSource.entries.map { origin(it, 1) }
        val again = TileSource.entries.map { origin(it, 1) }
        val routes = TileSource.ROUTES
        val later = listOf(origin(routes, 2), origin(routes, 1)) + (TileSource.entries - routes).map { origin(it, 1) }
        context.deleteSharedPreferences("settings")
        assertEquals(List(4) { Origin.NETWORK } to List(4) { Origin.STORAGE }, first to again)
        assertEquals(List(2) { Origin.NETWORK } + List(3) { Origin.STORAGE }, later)
        // `Clear browsed tiles` is for all of them.
        val isCleared = CompletableFuture<Boolean>().also { sunshine.clearKeptTiles(it::complete) }.get(30, TimeUnit.SECONDS)
        assertEquals(true, isCleared)
        assertEquals(List(4) { Origin.NETWORK }, TileSource.entries.map { origin(it, 1) })
        // Both kinds of swisstopo share its limits.
        assertEquals(List(2) { sunshine.swisstopo }, listOf(TileSource.WINTER, routes).map { sunshine.tiles.getValue(it).gate })
    }

    @Test
    fun aChangedTileReplacesTheKeptOne() {
        TileServer.rule("headers" to mapOf("ETag" to "\"a\"", "Cache-Control" to "max-age=0"))
        val first = data(ask())
        TileServer.rule("headers" to mapOf("ETag" to "\"b\"", "Cache-Control" to "max-age=600"), "body" to "/11/5/5.png")
        val second = data(ask())
        assertTrue(!first.contentEquals(second))
        assertArrayEquals(second, data(ask()))
        assertEquals(listOf(200, 200), TileServer.log().map { it.status })
    }

    /** REG-1, TERR-2 */
    @Test
    fun aTileThatIsNotPublishedIsKeptAsSuch() {
        TileServer.rule("status" to 404)
        assertEquals(TileAnswer.NotPublished, ask())
        TileServer.rule("status" to 200)
        assertEquals(TileAnswer.NotPublished, ask())
        assertEquals(1, TileServer.log().size)
    }

    /** NETW-6: on a failure the kept tile is used whatever its age, else the tile is unavailable. */
    @Test
    fun aFailureKeepsNothingAndUsesTheKeptTile() {
        val failures = listOf(mapOf("status" to 500), mapOf("status" to 403), mapOf("body" to "no picture"), mapOf("body" to "half a picture"), mapOf("delay" to -1))
        for (failure in failures) {
            TileServer.rule(*failure.toList().toTypedArray())
            assertEquals("$failure", TileAnswer.Unavailable, ask(TileId(11, 1, 1)))
        }
        TileServer.rule("headers" to mapOf("Cache-Control" to "max-age=0"))
        val kept = data(ask())
        for (failure in failures) {
            TileServer.rule(*failure.toList().toTypedArray())
            assertArrayEquals("$failure", kept, data(ask()))
        }
        assertEquals(11, TileServer.log().size)
    }

    /** NETW-6: the heights' pictures say their length. */
    @Test
    fun aPictureThatWasCutOffIsNone() {
        val picture = "RIFF".toByteArray() + byteArrayOf(8, 1, 0, 0) + "WEBP".toByteArray() + ByteArray(260)
        assertEquals(true, TileSource.ELEVATION.isPicture(picture))
        assertEquals(false, TileSource.ELEVATION.isPicture(picture.copyOf(picture.size - 1)))
    }

    /** NETW-6, KEEP-2: a picture of the winter map goes to its end mark, and one that doesn't is not kept. */
    @Test
    fun onlyAWholeJpegIsATileOfTheWinterMap() {
        val winter = tilesOf(TileSource.WINTER, storeOf(TileSource.WINTER))
        for (failure in listOf("no picture", "half a picture")) {
            TileServer.rule("body" to failure)
            assertEquals(failure, TileAnswer.Unavailable, ask(tiles = winter))
        }
        TileServer.rule()
        val whole = data(ask(tiles = winter))
        assertEquals(Origin.STORAGE, origin(ask(tiles = winter)))
        assertEquals(List(3) { "/11/1070/721.jpeg" }, TileServer.winterLog().map { it.path })
        assertEquals(true, TileSource.WINTER.isPicture(whole))
        for (size in listOf(whole.size - 1, whole.size - 2, 3, 0)) {
            assertEquals("$size of ${whole.size} bytes", false, TileSource.WINTER.isPicture(whole.copyOf(size)))
        }
        val png = data(ask())
        assertEquals(listOf(false, false), listOf(TileSource.WINTER.isPicture(png), TileSource.MAP.isPicture(whole)))
    }

    /** E01-REQ-24 */
    @Test
    fun offlineAKeptTileOfAnyAgeIsUsedWithoutARequest() {
        TileServer.rule("headers" to mapOf("Cache-Control" to "max-age=0"))
        val kept = data(ask())
        isOnline = false
        assertArrayEquals(kept, data(ask()))
        assertEquals(1, TileServer.log().size)
        isOnline = true
        ask()
        assertEquals(2, TileServer.log().size)
    }

    private val photon = Photon(Gate("Tests", Photon.LIMITS), BuildConfig.SEARCH_SERVER)

    /** What Photon gives for a text, or nothing. */
    private fun search(text: String): String? {
        val answer = CompletableFuture<Optional<String>>()
        photon.get(question(text)) { answer.complete(Optional.ofNullable(it?.decodeToString())) }
        return answer.get(30, TimeUnit.SECONDS).orElse(null)
    }

    private fun question(text: String) = "q=$text&lat=46.6&lon=8.0&limit=10&lang=default"

    /** E05-REQ-34, NETW-2 */
    @Test
    fun aSearchSendsTheQuestionAsItIs() {
        assertTrue("Lauteraar Rothörner" in search("lauteraar%20roth")!!)
        assertEquals(listOf("/api/?${question("lauteraar%20roth")}" to "Tests"), TileServer.everything().map { it.path to it.userAgent })
    }

    /** E05-REQ-09, E05-REQ-35, NETW-4: one at a time, and none that was dropped while it waited. */
    @Test
    fun searchesGoOneByOne() {
        TileServer.rule("delay" to 1000)
        val answers = CountDownLatch(4)
        val requests = "abcdef".map { letter -> photon.get(question("$letter")) { answers.countDown() } }
        Phone.waitUntil("the first request") { TileServer.everything().isNotEmpty() }
        requests[0].drop()
        requests[2].drop()
        assertTrue(answers.await(30, TimeUnit.SECONDS))
        val log = TileServer.everything()
        assertEquals("abdef", log.joinToString("") { it.path.substringAfter("q=").take(1) })
        for ((one, next) in log.zipWithNext()) assertTrue("${one.end} and ${next.start}", next.start >= one.end!!)
    }

    /** E05-REQ-35, NETW-6: for a search, everything but a whole answer is a failure. */
    @Test
    fun aSearchWithoutAWholeAnswerFails() {
        for (status in listOf(404, 500, 302)) {
            TileServer.rule("status" to status)
            assertEquals("$status", null, search("lau"))
        }
        TileServer.rule()
        // One space a second: it is never silent, but never whole.
        val start = SystemClock.elapsedRealtime()
        assertEquals(null, search("slow"))
        val waited = SystemClock.elapsedRealtime() - start
        assertTrue("$waited", waited in 9_900..14_000)
    }

    /** E05-REQ-35, NETW-9 */
    @Test
    fun aSearchWaitsForTheEndOfThePauseThatPhotonAsksFor() {
        for ((rule, least) in
            listOf(
                mapOf("status" to 429, "retryAfter" to "3") to 3000,
                mapOf("status" to 503, "retryAfter" to "2") to 2000,
                mapOf("status" to 429) to 5000,
                mapOf("status" to 503) to 0,
            )) {
            TileServer.reset()
            TileServer.rule(*rule.toList().toTypedArray())
            assertEquals("$rule", null, search("lau"))
            TileServer.rule()
            assertTrue("$rule", search("lau") != null)
            val (first, second) = TileServer.everything()
            assertTrue("$rule: ${second.start - first.end!!}", second.start - first.end in least - 100L..least + 2500L)
        }
    }

    /** NETW-4: at most 5 in any second and 2 in progress, on the phone's own clock. */
    @Test
    fun theRequestsOfADownloadBegin200MsApart() {
        val gate = Gate("Tests", Server.OPEN_TOPO_MAP.limits)
        val begun = mutableListOf<Long>()
        var (inProgress, most) = 0 to 0
        val ends = CountDownLatch(12)
        gate.beginDownload += {
            val isNext = begun.size < 12
            if (isNext) {
                begun += SystemClock.elapsedRealtimeNanos()
                most = maxOf(most, ++inProgress)
                gate.sendDownload(okhttp3.Request.Builder().url("${BuildConfig.MAP_SERVER}/11/${begun.size}/1.png")) {
                    inProgress--
                    ends.countDown()
                    gate.download()
                }
            }
            isNext
        }
        TileServer.rule("delay" to 300)
        gate.execute(gate::download)
        assertTrue(ends.await(30, TimeUnit.SECONDS))
        val between = begun.zipWithNext { one, next -> (next - one) / 1e6 }
        assertTrue("$between", between.all { it >= 200 } && between.count { it < 400 } > 5)
        assertEquals(2, most)
    }
}
