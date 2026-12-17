package sunshine.app.data

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.atomic.AtomicBoolean
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.platform.AndroidStorage
import sunshine.app.platform.Busy
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Tasks
import sunshine.app.testhook.KeptTileKind
import sunshine.core.Cancel
import sunshine.core.TileAnswer
import sunshine.core.TileKey
import sunshine.core.TileLoader

/**
 * The elevation tiles of the calculations (design D4.7): memory, storage, network; one request a
 * tile (NETW-3), revalidation (NETW-5), failures (NETW-6), retries (NETW-8), the sources of the
 * debug box (CFG-4) and the bound of memory (BUDGET-6). The test's thread is the main thread; each
 * load runs on a thread of its own, as on the compute pool.
 */
@RunWith(RobolectricTestRunner::class)
class ElevationStoreTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val tasks = QueuedTasks()
    private val http = FakeHttp(clock)
    private val network = FakeConnectivity(true)
    private val hook = ReadsHook()
    private val platform = NetPlatform(clock, tasks, http, network, AndroidStorage(context), heightDecoder, hook)
    private val connectivity = Connectivity(platform)
    private val scheduler = Scheduler(platform, connectivity)
    private val tiles = TileStore(platform)
    private var store = ElevationStore(platform, scheduler, tiles, connectivity)

    private val a = TileKey(12, 2137, 1445)
    private val b = TileKey(12, 2138, 1445)
    private val c = TileKey(12, 2139, 1445)
    private val d = TileKey(12, 2140, 1445)

    @After
    fun close() {
        store.close()
        scheduler.close()
        tiles.close()
        connectivity.close()
    }

    /** A load on a thread of its own, as a calculation runs it. */
    private inner class Loading(loader: TileLoader, keys: List<TileKey>, cancel: Cancel = Cancel { false }, token: Busy.Token? = null) {
        @Volatile var result: Map<TileKey, TileAnswer>? = null

        @Volatile var error: Throwable? = null
        private val thread = Thread {
            try {
                result = if (token != null) tasks.busy.within(token) { loader.load(keys, cancel) } else loader.load(keys, cancel)
            } catch (t: Throwable) {
                error = t
            }
        }.apply {
            isDaemon = true
            start()
        }
        val done: Boolean get() = !thread.isAlive

        /** Waits for the load's end without running the main thread; its answer. */
        fun join(): Map<TileKey, TileAnswer> {
            thread.join(10_000)
            assertFalse("the load ends without the main thread", thread.isAlive)
            error?.let { throw it }
            return result!!
        }

        /** Runs the main thread until the load ends; its answer. */
        fun end(): Map<TileKey, TileAnswer> {
            pumpUntil("the load ends") { done }
            error?.let { throw it }
            return result!!
        }
    }

    /** Runs the main thread until [condition] holds, at most 10 s of real time. */
    private fun pumpUntil(what: String, condition: () -> Boolean) {
        val deadline = System.nanoTime() + 10_000_000_000L
        while (!condition()) {
            tasks.runAll()
            if (System.nanoTime() > deadline) fail("timed out: $what")
            Thread.sleep(1)
        }
        tasks.runAll()
    }

    private fun load(vararg keys: TileKey, loader: TileLoader = store): Loading = Loading(loader, keys.toList())

    /** The requests sent for [key] so far. */
    private fun requests(key: TileKey) = http.sent.filter { it.url == ElevationStore.url(key) }

    /** Runs the main thread until [n] requests for [key] have been sent; the last. */
    private fun sent(key: TileKey, n: Int = 1): FakeHttp.Exchange {
        pumpUntil("request $n for $key") { requests(key).size >= n }
        assertEquals(n, requests(key).size)
        return requests(key).last()
    }

    private fun height(answer: TileAnswer?): Double = (answer as TileAnswer.Data).tile.height(0, 0)

    private fun keep(key: TileKey, body: ByteArray?, receivedMs: Long, headers: Map<String, String> = emptyMap()) {
        assertTrue(
            tiles.write(
                TileKind.ELEVATION,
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

    // --- network, storage, memory ------------------------------------------------------------------------------

    @Test
    fun aTileNotKeptIsRequestedOnceKeptAndThenHeldInMemory() {
        val loader = store.loader()
        val loading = load(a, loader = loader)
        val request = sent(a)
        assertEquals("https://tiles.mapterhorn.com/12/2137/1445.webp", request.url)
        assertFalse(request.request.headers.keys.any { it.equals("If-None-Match", true) || it.equals("If-Modified-Since", true) })
        request.answer(200, mapOf("ETag" to "\"v1\""), demBody(100))
        assertEquals(100.0, height(loading.end()[a]), 0.0)
        assertEquals(mapOf(a to TileSource.NETWORK), loader.sources())
        val stored = tiles.read(TileKind.ELEVATION, a)!!
        assertEquals("\"v1\"", stored.headers["etag"])
        assertEquals(clock.now, stored.receivedMs)

        val again = store.loader()
        assertEquals(100.0, height(load(a, loader = again).end()[a]), 0.0)
        assertEquals(mapOf(a to TileSource.MEMORY), again.sources())
        assertEquals(1, requests(a).size)
        assertEquals(MemoryUse(768L * 1024, 1), store.memory())
        assertNotNull(store.inMemory(a))
        assertNull(store.inMemory(b))
    }

    @Test
    fun aTileThatSeveralCalculationsWaitForIsRequestedOnce() {
        val first = load(a, b)
        val second = load(b, a)
        val third = load(a)
        sent(a).answer(body = demBody(10))
        sent(b).answer(body = demBody(20))
        for (loading in listOf(first, second, third)) {
            val answers = loading.end()
            assertEquals(10.0, height(answers[a]), 0.0)
        }
        assertEquals(20.0, height(first.end()[b]), 0.0)
        assertEquals(20.0, height(second.end()[b]), 0.0)
        assertEquals(1, requests(a).size)
        assertEquals(1, requests(b).size)
    }

    @Test
    fun aFreshKeptTileIsReadFromStorageWithoutARequestAndMarkedAsUsed() {
        keep(a, demBody(50), clock.now - 6 * DAY)
        val loader = store.loader()
        assertEquals(50.0, height(load(a, loader = loader).end()[a]), 0.0)
        assertTrue(http.sent.isEmpty())
        assertEquals(mapOf(a to TileSource.STORAGE), loader.sources())
        assertEquals(listOf(KeptTileKind.ELEVATION to a), hook.reads.toList())
        assertEquals(clock.now, tiles.info(TileKind.ELEVATION, a)!!.lastUsedMs)
        // Held in memory now: not read again (step 248).
        load(a).end()
        assertEquals(1, hook.reads.size)
    }

    @Test
    fun aFreshKept404IsNotPublishedWithoutARequest() {
        keep(a, null, clock.now - 6 * DAY)
        assertSame(TileAnswer.NotPublished, load(a).end()[a])
        assertTrue(http.sent.isEmpty())
        assertEquals(MemoryUse(0, 0), store.memory())
    }

    @Test
    fun aKept404OlderThanSevenDaysIsAskedForAgain() {
        keep(a, null, clock.now - 8 * DAY)
        val loading = load(a)
        sent(a).answer(200, body = demBody(5))
        assertEquals(5.0, height(loading.end()[a]), 0.0)
        assertFalse(tiles.read(TileKind.ELEVATION, a)!!.notPublished)
    }

    @Test
    fun anExpiredTileWithAnETagIsRevalidatedAndA304MakesItFreshAgain() {
        keep(a, demBody(70), clock.now - 8 * DAY, mapOf("ETag" to "\"v1\""))
        val loader = store.loader()
        val loading = load(a, loader = loader)
        val request = sent(a)
        assertEquals("\"v1\"", request.request.headers["If-None-Match"])
        assertNull(request.request.headers["If-Modified-Since"])
        request.answer(304, mapOf("ETag" to "\"v1\"", "Cache-Control" to "max-age=3600"))
        assertEquals(70.0, height(loading.end()[a]), 0.0)
        assertEquals(mapOf(a to TileSource.STORAGE), loader.sources())
        val info = tiles.info(TileKind.ELEVATION, a)!!
        assertEquals(clock.now, info.receivedMs)
        assertTrue(info.freshAt(clock.now + 3_599_000))
    }

    @Test
    fun anExpiredTileWithALastModifiedIsRevalidatedWithIfModifiedSinceAndA200ReplacesIt() {
        keep(a, demBody(70), clock.now - 8 * DAY, mapOf("Last-Modified" to "Sat, 13 Dec 2025 10:00:00 GMT"))
        val loading = load(a)
        val request = sent(a)
        assertEquals("Sat, 13 Dec 2025 10:00:00 GMT", request.request.headers["If-Modified-Since"])
        assertNull(request.request.headers["If-None-Match"])
        request.answer(200, mapOf("ETag" to "\"v2\""), demBody(80))
        assertEquals(80.0, height(loading.end()[a]), 0.0)
        val stored = tiles.read(TileKind.ELEVATION, a)!!
        assertEquals(80.0, height(sunshine.core.decodeDem(a, stored.body!!, heightDecoder)), 0.0)
        assertEquals("\"v2\"", stored.headers["etag"])
    }

    @Test
    fun anExpiredTileWithoutValidatorsIsFetchedAgainWithoutConditionalHeaders() {
        keep(a, demBody(70), clock.now - 8 * DAY)
        val loading = load(a)
        val request = sent(a)
        assertNull(request.request.headers["If-None-Match"])
        assertNull(request.request.headers["If-Modified-Since"])
        request.answer(200, body = demBody(90))
        assertEquals(90.0, height(loading.end()[a]), 0.0)
    }

    @Test
    fun a404IsNotPublishedAndKeptAsSuch() {
        val loader = store.loader()
        val loading = load(a, loader = loader)
        sent(a).answer(404, mapOf("Cache-Control" to "max-age=600"))
        assertSame(TileAnswer.NotPublished, loading.end()[a])
        assertEquals(mapOf(a to TileSource.NETWORK), loader.sources())
        val stored = tiles.read(TileKind.ELEVATION, a)!!
        assertTrue(stored.notPublished)
        assertSame(TileAnswer.NotPublished, store.inMemory(a))
    }

    // --- failures and retries (NETW-6, NETW-8) -------------------------------------------------------------------

    @Test
    fun aFailedTileIsUnavailableAndNotRequestedAgainUntilItsNeedChanges() {
        val loader = store.loader()
        val loading = load(a, loader = loader)
        sent(a).answer(500, body = demBody(1))
        assertSame(TileAnswer.Unavailable, loading.end()[a])
        assertEquals(mapOf(a to TileSource.UNAVAILABLE), loader.sources())
        assertNull(tiles.info(TileKind.ELEVATION, a))
        assertNull(store.inMemory(a))
        clock.advance(5 * 60_000L) { tasks.runAll() }
        assertSame(TileAnswer.Unavailable, load(a).end()[a])
        assertEquals(1, requests(a).size)

        store.forgetFailures()
        val again = load(a)
        sent(a, 2).answer(200, body = demBody(3))
        assertEquals(3.0, height(again.end()[a]), 0.0)
    }

    @Test
    fun aFailedTileWithNoneKeptIsUnavailableWithoutALookIntoStorageUntilATileIsKept() {
        val loading = load(a)
        sent(a).answer(500)
        assertSame(TileAnswer.Unavailable, loading.end()[a])
        // The first load after the failure finds that storage keeps none; the next ones answer from memory, with nothing queued.
        assertSame(TileAnswer.Unavailable, load(a).end()[a])
        val loader = store.loader()
        val fromMemory = load(a, loader = loader)
        val deadline = System.nanoTime() + 5_000_000_000L
        while (!fromMemory.done && System.nanoTime() < deadline) Thread.sleep(1)
        assertTrue("answered without a task", fromMemory.done)
        assertEquals(0, tasks.queued)
        assertSame(TileAnswer.Unavailable, fromMemory.end()[a])
        assertEquals(mapOf(a to TileSource.UNAVAILABLE), loader.sources())
        // A tile kept since (a region's download writes storage itself) is found: after a failure, whatever its age (NETW-6).
        keep(a, demBody(40), clock.now - 30 * DAY)
        assertEquals(40.0, height(load(a).end()[a]), 0.0)
        assertEquals(1, requests(a).size)
    }

    @Test
    fun everyErrorStatusAFailureAndABodyThatDoesNotDecodeAreFailures() {
        val keys = listOf(a, b, c, d)
        val loading = Loading(store, keys)
        sent(a).answer(403)
        sent(b).answer(503)
        sent(c).fail("connection reset")
        sent(d).answer(200, body = byteArrayOf(1, 2))
        val answers = loading.end()
        for (key in keys) assertSame("$key", TileAnswer.Unavailable, answers[key])
        for (key in keys) assertNull("$key", tiles.info(TileKind.ELEVATION, key))
    }

    @Test
    fun onAFailureAKeptTileIsUsedWhateverItsAge() {
        keep(a, demBody(40), clock.now - 30 * DAY, mapOf("ETag" to "\"v1\""))
        val loader = store.loader()
        val loading = load(a, loader = loader)
        sent(a).answer(500)
        assertEquals(40.0, height(loading.end()[a]), 0.0)
        assertEquals(mapOf(a to TileSource.STORAGE), loader.sources())
    }

    @Test
    fun anExpiredTileHeldInMemoryIsRevalidatedWhenNeededAgainOnline() {
        // NETW-5: an expired tile needed while online is revalidated, also one held in memory
        // (review C-R10: memory gave it whatever its age).
        val first = load(a)
        sent(a).answer(200, mapOf("Cache-Control" to "max-age=60", "ETag" to "\"v1\""), demBody(100))
        assertEquals(100.0, height(first.end()[a]), 0.0)
        clock.advance(59_000L) { tasks.runAll() }
        val fresh = store.loader()
        assertEquals(100.0, height(load(a, loader = fresh).end()[a]), 0.0)
        assertEquals(mapOf(a to TileSource.MEMORY), fresh.sources())
        assertEquals(1, requests(a).size)
        clock.advance(1_000L) { tasks.runAll() }
        val expired = store.loader()
        val loading = load(a, loader = expired)
        val request = sent(a, 2)
        assertEquals("\"v1\"", request.request.headers["If-None-Match"])
        request.answer(304, mapOf("Cache-Control" to "max-age=60"), ByteArray(0))
        assertEquals(100.0, height(loading.end()[a]), 0.0)
        assertEquals(mapOf(a to TileSource.STORAGE), expired.sources())
        assertEquals(100.0, height(load(a).end()[a]), 0.0)
        assertEquals(2, requests(a).size)
    }

    @Test
    fun aTileUsedOfflineWhateverItsAgeIsRevalidatedAtItsNextUseOnline() {
        keep(a, demBody(60), clock.now - 30 * DAY, mapOf("ETag" to "\"v1\""))
        network.set(false)
        assertEquals(60.0, height(load(a).end()[a]), 0.0)
        assertEquals(60.0, height(load(a).end()[a]), 0.0)
        assertTrue(http.sent.isEmpty())
        network.set(true)
        val online = store.loader()
        val loading = load(a, loader = online)
        val request = sent(a)
        assertEquals("\"v1\"", request.request.headers["If-None-Match"])
        request.answer(200, mapOf("ETag" to "\"v2\""), demBody(61))
        assertEquals(61.0, height(loading.end()[a]), 0.0)
        assertEquals(mapOf(a to TileSource.NETWORK), online.sources())
    }

    @Test
    fun aKeptTileUsedAfterAFailureIsAskedForAgainOnlyWhenItsNeedChangesOrTheNetworkReturns() {
        // NETW-8 with NETW-6: the kept tile stands in after the failure; memory holds it, and it is
        // asked for again when its need changes or the network returns, not before (review C-R10).
        keep(a, demBody(40), clock.now - 30 * DAY, mapOf("ETag" to "\"v1\""))
        val first = load(a)
        sent(a).answer(500)
        assertEquals(40.0, height(first.end()[a]), 0.0)
        clock.advance(5 * 60_000L) { tasks.runAll() }
        assertEquals(40.0, height(load(a).end()[a]), 0.0)
        assertEquals(1, requests(a).size)
        store.forgetFailures()
        val changed = load(a)
        sent(a, 2).answer(500)
        assertEquals(40.0, height(changed.end()[a]), 0.0)
        assertEquals(40.0, height(load(a).end()[a]), 0.0)
        assertEquals(2, requests(a).size)
        network.set(false)
        network.set(true)
        val returned = load(a)
        sent(a, 3).answer(304, mapOf("Cache-Control" to "max-age=3600"), ByteArray(0))
        assertEquals(40.0, height(returned.end()[a]), 0.0)
        assertEquals(40.0, height(load(a).end()[a]), 0.0)
        assertEquals(3, requests(a).size)
    }

    @Test
    fun aTimeoutOfTheSchedulerIsAFailure() {
        val loading = load(a)
        sent(a).connect()
        clock.advance(20_000) { tasks.runAll() }
        assertSame(TileAnswer.Unavailable, loading.end()[a])
        assertTrue(requests(a).single().cancelled)
    }

    @Test
    fun whenTheNetworkReturnsFailedTilesAreRequestedAgainAndTheRetriesCountUp() {
        val first = load(a)
        sent(a).answer(500)
        first.end()
        assertSame(TileAnswer.Unavailable, load(a).end()[a])
        assertEquals(0, store.retries.value)
        network.set(false)
        network.set(true)
        assertEquals(1, store.retries.value)
        val again = load(a)
        sent(a, 2).answer(200, body = demBody(9))
        assertEquals(9.0, height(again.end()[a]), 0.0)
    }

    @Test
    fun offlineAKeptTileIsUsedWhateverItsAgeAndAMissingOneIsUnavailableWithoutARequest() {
        keep(a, demBody(60), clock.now - 30 * DAY)
        network.set(false)
        val loader = store.loader()
        val answers = Loading(loader, listOf(a, b)).end()
        assertEquals(60.0, height(answers[a]), 0.0)
        assertSame(TileAnswer.Unavailable, answers[b])
        assertEquals(mapOf(a to TileSource.STORAGE, b to TileSource.UNAVAILABLE), loader.sources())
        assertTrue(http.sent.isEmpty())
        network.set(true)
        val online = load(b)
        sent(b).answer(200, body = demBody(2))
        assertEquals(2.0, height(online.end()[b]), 0.0)
    }

    @Test
    fun aRequestThatFailsBecauseTheDeviceWentOfflineLeavesTheTileUnavailable() {
        for (i in 0 until 5) load(TileKey(12, i, 0))
        pumpUntil("5 requests") { http.sent.size == 5 }
        val loading = load(a)
        pumpUntil("the scheduler holds the sixth") { scheduler.waiting(Server.ELEVATION) == 1 }
        network.set(false)
        http.sent[0].answer(200, body = demBody(1))
        assertSame(TileAnswer.Unavailable, loading.end()[a])
        assertTrue(requests(a).isEmpty())
    }

    // --- cancellation and priority (NETW-3, NETW-4) ---------------------------------------------------------------

    @Test
    fun aCancelledCalculationReturnsWithoutItsTileAndItsWaitingRequestIsDroppedUnsent() {
        val others = (0 until 5).map { load(TileKey(12, it, 0)) }
        pumpUntil("5 requests") { http.sent.size == 5 }
        val cancelled = AtomicBoolean(false)
        val loading = Loading(store, listOf(a), Cancel { cancelled.get() })
        pumpUntil("the scheduler holds it") { scheduler.waiting(Server.ELEVATION) == 1 }
        cancelled.set(true)
        val answers = loading.end()
        assertFalse(a in answers)
        http.sent[0].answer(200, body = demBody(1))
        tasks.runAll()
        assertTrue(requests(a).isEmpty())
        assertEquals(0, scheduler.waiting(Server.ELEVATION))
        // Needed again: requested.
        val again = load(a)
        sent(a).answer(200, body = demBody(4))
        assertEquals(4.0, height(again.end()[a]), 0.0)
        for (i in 1 until 5) http.sent[i].answer(200, body = demBody(1))
        others.forEach { it.end() }
    }

    @Test
    fun aRequestThatAnotherCalculationStillWaitsForIsSentWhenOneIsCancelled() {
        for (i in 0 until 5) load(TileKey(12, i, 0))
        pumpUntil("5 requests") { http.sent.size == 5 }
        val cancelled = AtomicBoolean(false)
        val cancelledOne = Loading(store, listOf(a), Cancel { cancelled.get() })
        val other = load(a)
        pumpUntil("the scheduler holds it") { scheduler.waiting(Server.ELEVATION) == 1 }
        cancelled.set(true)
        cancelledOne.end()
        http.sent[0].answer(200, body = demBody(1))
        sent(a).answer(200, body = demBody(6))
        assertEquals(6.0, height(other.end()[a]), 0.0)
    }

    @Test
    fun aRequestSentForACalculationThatIsCancelledStillKeepsItsAnswer() {
        val cancelled = AtomicBoolean(false)
        val loading = Loading(store, listOf(a), Cancel { cancelled.get() })
        val request = sent(a)
        cancelled.set(true)
        loading.end()
        request.answer(200, body = demBody(8))
        tasks.runAll()
        assertNotNull(tiles.info(TileKind.ELEVATION, a))
        assertEquals(8.0, height(store.inMemory(a)), 0.0)
    }

    @Test
    fun theRequestsOfAHigherPriorityGoFirst() {
        for (i in 0 until 5) load(TileKey(12, i, 0))
        pumpUntil("5 requests") { http.sent.size == 5 }
        Loading(store.loader(priority = 0), listOf(a))
        pumpUntil("held") { scheduler.waiting(Server.ELEVATION) == 1 }
        Loading(store.loader(priority = 2), listOf(b))
        pumpUntil("held") { scheduler.waiting(Server.ELEVATION) == 2 }
        http.sent[0].answer(200, body = demBody(1))
        pumpUntil("sixth sent") { http.sent.size == 6 }
        assertEquals(ElevationStore.url(b), http.sent[5].url)
    }

    // --- busy and idle (STEPS 5.2, design D5.3) -----------------------------------------------------------------

    @Test
    fun aWaitingCalculationIsNotBusyAndIsResumedBeforeItWakes() {
        val token = tasks.busy.begin("horizon")
        val loading = Loading(store, listOf(a, b), token = token)
        sent(a)
        sent(b)
        pumpUntil("paused") { tasks.busy.count() == 0 }
        requests(a).single().answer(200, body = demBody(1))
        tasks.runAll()
        // Released for a: busy again at once, then paused again for b.
        pumpUntil("paused again") { tasks.busy.count() == 0 }
        assertFalse(loading.done)
        requests(b).single().answer(200, body = demBody(2))
        tasks.runAll()
        assertTrue(tasks.busy.count() == 1 || loading.done)
        loading.end()
        assertEquals(1, tasks.busy.count())
        token.end()
        assertEquals(0, tasks.busy.count())
    }

    @Test
    fun theReleaseCountsAsBusyBeforeTheCalculationGoesOn() {
        val token = tasks.busy.begin("altitude")
        val loading = Loading(store, listOf(a), token = token)
        val request = sent(a)
        pumpUntil("paused") { tasks.busy.count() == 0 }
        request.answer(200, body = demBody(1))
        tasks.runAll()
        // The answer has been given: the token counts, whether or not the thread has woken yet.
        assertEquals(1, tasks.busy.count())
        loading.end()
        token.end()
    }

    // --- memory (BUDGET-6, CFG-4) -------------------------------------------------------------------------------

    @Test
    fun memoryHoldsTheMostRecentlyUsedTilesWithinItsBound() {
        store.close()
        store = ElevationStore(platform, scheduler, tiles, connectivity, memoryLimitBytes = 3L * 768 * 1024)
        for ((i, key) in listOf(a, b, c).withIndex()) keep(key, demBody(i), clock.now)
        load(a, b, c).end()
        assertEquals(MemoryUse(3L * 768 * 1024, 3), store.memory())
        load(a).end()
        keep(d, demBody(3), clock.now)
        load(d).end()
        assertEquals(MemoryUse(3L * 768 * 1024, 3), store.memory())
        assertNull(store.inMemory(b))
        assertNotNull(store.inMemory(a))
        assertNotNull(store.inMemory(c))
        assertNotNull(store.inMemory(d))
        val loader = store.loader()
        load(b, loader = loader).end()
        assertEquals(mapOf(b to TileSource.STORAGE), loader.sources())
    }

    @Test
    fun aTileFromTheNetworkIsDecidedBeforeItIsKeptAndNotRequestedAgainMeanwhile() {
        // Round 13: a calculation goes on as soon as its tiles are decoded; one io task writes them
        // to storage after that. Until its write ends a tile is not requested again (NETW-3), also
        // where memory, which holds one tile here, gave it up meanwhile.
        store.close()
        store = ElevationStore(platform, scheduler, tiles, connectivity, memoryLimitBytes = 768L * 1024)
        val loading = load(a, b)
        val forA = sent(a)
        val forB = sent(b)
        forA.answer(200, body = demBody(1))
        forB.answer(200, body = demBody(2))
        // The two answers only: decoded and decided; the write is queued after them.
        repeat(tasks.queued) { tasks.runNext() }
        val answers = loading.join()
        assertEquals(1.0, height(answers[a]), 0.0)
        assertEquals(2.0, height(answers[b]), 0.0)
        assertNull(tiles.info(TileKind.ELEVATION, a))
        assertNull(tiles.info(TileKind.ELEVATION, b))
        assertNull(store.inMemory(a))
        val loader = store.loader()
        assertEquals(1.0, height(Loading(loader, listOf(a)).join()[a]), 0.0)
        assertEquals(mapOf(a to TileSource.MEMORY), loader.sources())
        assertEquals(1, requests(a).size)
        // The write: both kept, in their order; a later load reads a from storage, still without a request.
        assertEquals(1, tasks.queued)
        tasks.runAll()
        assertNotNull(tiles.info(TileKind.ELEVATION, a))
        assertNotNull(tiles.info(TileKind.ELEVATION, b))
        val later = store.loader()
        assertEquals(1.0, height(load(a, loader = later).end()[a]), 0.0)
        assertEquals(mapOf(a to TileSource.STORAGE), later.sources())
        assertEquals(1, requests(a).size)
    }

    @Test
    fun theDefaultBoundHolds128TilesOf768KiB() {
        assertEquals(128L * 768 * 1024, ElevationStore.MEMORY_LIMIT_BYTES)
    }

    @Test
    fun aRecordingCountsItsTilesBySource() {
        keep(b, demBody(1), clock.now)
        load(c).let {
            sent(c).answer(200, body = demBody(3))
            it.end()
        }
        val loader = store.loader()
        val loading = load(a, b, c, d, loader = loader)
        sent(a).answer(200, body = demBody(1))
        sent(d).answer(500)
        loading.end()
        assertEquals(
            mapOf(TileSource.NETWORK to 1, TileSource.STORAGE to 1, TileSource.MEMORY to 1, TileSource.UNAVAILABLE to 1),
            loader.counts()
        )
        val other = TileKey(12, 0, 0)
        assertEquals(
            mapOf(TileSource.NETWORK to 1, TileSource.STORAGE to 0, TileSource.MEMORY to 1, TileSource.UNAVAILABLE to 0),
            loader.counts(listOf(a, other), memoryForOthers = true)
        )
    }

    // --- after close ---------------------------------------------------------------------------------------------

    @Test
    fun closeReleasesTheWaitingCalculationsAndALateAnswerDoesNothing() {
        val loading = load(a)
        val request = sent(a)
        store.close()
        assertSame(TileAnswer.Unavailable, loading.end()[a])
        assertSame(TileAnswer.Unavailable, load(b).end()[b])
        request.answer(200, body = demBody(1))
        tasks.runAll()
        assertNull(store.inMemory(a))
        assertEquals(1, http.sent.size)
    }

    /**
     * Review A-R2: a calculation that wakes while `close()` runs still gets its answer. The
     * calculations here ask their [Cancel] slowly, under the store's lock, so that one of them
     * holds it whenever `close()` begins: a store that marked itself closed before it took the lock
     * let such a calculation leave without the tile (null). Repeated, since it is a race.
     */
    @Test
    fun closeReleasesEveryWaitingCalculationAlsoOneThatWakesMeanwhile() {
        val slowCancel = Cancel {
            Thread.sleep(SLOW_CANCEL_MS)
            false
        }
        repeat(ROUNDS) { round ->
            val closing = ElevationStore(platform, scheduler, tiles, connectivity)
            val loadings = List(WAITERS) { Loading(closing, listOf(a), slowCancel) }
            val request = sent(a, n = round + 1)
            closing.close()
            for ((i, loading) in loadings.withIndex()) {
                assertSame("round $round, calculation $i", TileAnswer.Unavailable, loading.end()[a])
            }
            request.answer(200, body = demBody(1))
            tasks.runAll()
        }
    }

    /**
     * CI, 17 December (run 50059357679, attempt 2): the pools were shut down while an answer was
     * handled, so the task that keeps the answered tiles could not start, and its
     * `RejectedExecutionException` reached the caller. The calculation has its tile; only the
     * keeping ends.
     */
    @Test
    fun anAnswerAfterThePoolsShutDownGivesItsTileAndKeepsNothing() {
        val refusing = object : Tasks by tasks {
            override fun <T> io(label: String, work: () -> T, done: (Result<T>) -> Unit): Cancellable {
                if (label == "keeping elevation tiles") throw RejectedExecutionException("the pools are shut down")
                return tasks.io(label, work, done)
            }
        }
        val shutPlatform = NetPlatform(clock, refusing, http, network, AndroidStorage(context), heightDecoder, hook)
        val shut = ElevationStore(shutPlatform, scheduler, tiles, connectivity)
        try {
            val loading = load(a, loader = shut)
            sent(a).answer(200, body = demBody(42))
            assertEquals(42.0, height(loading.end()[a]), 1e-9)
            assertNull("nothing is kept", tiles.read(TileKind.ELEVATION, a))
        } finally {
            shut.close()
        }
    }

    private companion object {
        const val DAY = 24L * 60 * 60 * 1000
        const val ROUNDS = 50
        const val WAITERS = 4
        const val SLOW_CANCEL_MS = 3L
    }
}
