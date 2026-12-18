package sunshine.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/** NETW-1, NETW-2, NETW-4, NETW-6 and NETW-9 at the scheduler, on a clock that moves only when the test moves it. */
class SchedulerTest {
    private val clock = FakeClock()
    private val tasks = QueuedTasks()
    private val http = FakeHttp(clock)
    private val network = FakeConnectivity()
    private val platform = NetPlatform(clock, tasks, http, network)
    private val connectivity = Connectivity(platform)
    private val scheduler = Scheduler(platform, connectivity)
    private val outcomes = LinkedHashMap<String, Outcome>()

    private fun mapUrl(i: Int) = "https://tile.opentopomap.org/13/$i/2891.png"

    private fun elevationUrl(i: Int) = "https://tiles.mapterhorn.com/14/$i/5783.webp"

    private fun searchUrl(q: String) = "https://photon.komoot.io/api/?q=$q&lat=46.7&lon=7.9&limit=10"

    private fun ask(
        server: Server,
        kind: Kind,
        url: String,
        headers: Map<String, String> = emptyMap(),
        priority: Int = 0,
        needed: () -> Boolean = { true }
    ) = scheduler.request(server, kind, url, headers, priority, needed) { outcomes[url] = it }

    private fun exchange(url: String) = http.sent.single { it.url == url }

    private fun failure(url: String): String =
        (outcomes[url] as? Outcome.Failure)?.reason ?: throw AssertionError("no failure for $url: ${outcomes[url]}")

    // --- NETW-1 and NETW-2 ---------------------------------------------------------------------------------

    @Test
    fun everyRequestCarriesTheUserAgentOfNetw2InPlaceOfAnyOther() {
        ask(Server.MAP, Kind.MAP, mapUrl(1), mapOf("user-agent" to "okhttp/5", "If-None-Match" to "\"v1\""))
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(1))
        ask(Server.SEARCH, Kind.SEARCH, searchUrl("eiger"))
        assertEquals(3, http.sent.size)
        for (e in http.sent) {
            val agents = e.request.headers.filterKeys { it.equals("User-Agent", ignoreCase = true) }
            assertEquals(mapOf("User-Agent" to "Sunshine/0.1.0 (Android; com.sunshine.app)"), agents)
            assertEquals("GET", e.request.method)
        }
        assertEquals("\"v1\"", exchange(mapUrl(1)).request.headers["If-None-Match"])
    }

    @Test
    fun theUserAgentNamesTheVersionAndApplicationIdThatTheAppDeclares() {
        // NETW-2: `Sunshine/<version> (Android; com.sunshine.app)`, the version being :app's versionName (D8 1).
        val gradle = listOf("../app/build.gradle.kts", "app/build.gradle.kts").map { java.io.File(it) }.first { it.isFile }.readText()
        val version = Regex("versionName = \"([^\"]+)\"").find(gradle)!!.groupValues[1]
        val id = Regex("applicationId = \"([^\"]+)\"").find(gradle)!!.groupValues[1]
        assertEquals("Sunshine/$version (Android; $id)", Scheduler.USER_AGENT)
    }

    @Test
    fun aRequestGoesOnlyToItsServerOverHttps() {
        val refused = listOf(
            Triple(Server.MAP, Kind.MAP, "http://tile.opentopomap.org/1/2/3.png"),
            Triple(Server.MAP, Kind.MAP, "https://tiles.mapterhorn.com/1/2/3.webp"),
            Triple(Server.MAP, Kind.MAP, "https://tile.opentopomap.org.example.com/1/2/3.png"),
            Triple(Server.MAP, Kind.ELEVATION, mapUrl(1)),
            Triple(Server.SEARCH, Kind.REGION, searchUrl("x")),
            Triple(Server.ELEVATION, Kind.SEARCH, elevationUrl(1))
        )
        for ((server, kind, url) in refused) {
            try {
                ask(server, kind, url)
                fail("$server $kind $url was accepted")
            } catch (_: IllegalArgumentException) {
                // refused
            }
        }
        assertTrue(http.sent.isEmpty())
    }

    // --- NETW-4 ---------------------------------------------------------------------------------------------

    @Test
    fun atMost20MapTileRequestsAreInProgressAndTheWaitingOnesAreSentLater() {
        for (i in 1..25) ask(Server.MAP, Kind.MAP, mapUrl(i))
        assertEquals(20, http.sent.size)
        assertEquals(20, scheduler.inProgress(Server.MAP))
        assertEquals(5, scheduler.waiting(Server.MAP))
        exchange(mapUrl(3)).answer()
        assertEquals(21, http.sent.size)
        assertEquals(mapUrl(21), http.last().url)
        exchange(mapUrl(4)).fail()
        assertEquals(mapUrl(22), http.last().url)
        assertEquals(20, scheduler.inProgress(Server.MAP))
        assertTrue(outcomes[mapUrl(3)] is Outcome.Answer)
        assertFalse(mapUrl(21) in outcomes)
    }

    @Test
    fun atMost5ElevationTileRequestsAreInProgress() {
        for (i in 1..7) ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(i))
        assertEquals((1..5).map { elevationUrl(it) }, http.urls())
        exchange(elevationUrl(5)).answer(404)
        assertEquals(elevationUrl(6), http.last().url)
        assertEquals(5, scheduler.inProgress(Server.ELEVATION))
    }

    @Test
    fun atMost1SearchRequestIsInProgress() {
        ask(Server.SEARCH, Kind.SEARCH, searchUrl("eig"))
        ask(Server.SEARCH, Kind.SEARCH, searchUrl("eiger"))
        assertEquals(listOf(searchUrl("eig")), http.urls())
        exchange(searchUrl("eig")).answer()
        assertEquals(listOf(searchUrl("eig"), searchUrl("eiger")), http.urls())
    }

    @Test
    fun regionDownloadsHave2InProgressPerServerOnTopOfBrowsing() {
        for (i in 1..20) ask(Server.MAP, Kind.MAP, mapUrl(i))
        for (i in 1..5) ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(i))
        for (i in 101..104) ask(Server.MAP, Kind.REGION, mapUrl(i))
        for (i in 101..104) ask(Server.ELEVATION, Kind.REGION, elevationUrl(i))
        assertEquals(22, scheduler.inProgress(Server.MAP))
        assertEquals(7, scheduler.inProgress(Server.ELEVATION))
        // Browsing never waits for a region download: a further map tile waits only for the map's 20.
        for (i in 1..2) exchange(mapUrl(100 + i)).answer()
        assertEquals(22, scheduler.inProgress(Server.MAP))
        ask(Server.MAP, Kind.MAP, mapUrl(21))
        assertFalse(http.urls().contains(mapUrl(21)))
        exchange(mapUrl(1)).answer()
        assertTrue(http.urls().contains(mapUrl(21)))
    }

    @Test
    fun regionDownloadsStartAtMost5RequestsPerServerInAnySecond() {
        for (i in 1..12) ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(i).replace("/14/", "/13/"))
        for (i in 1..12) ask(Server.ELEVATION, Kind.REGION, elevationUrl(i))
        fun answerAll() {
            while (true) {
                val open = http.open().filter { it.url !in outcomes }
                if (open.isEmpty()) return
                open.forEach { it.answer() }
            }
        }
        answerAll()
        repeat(40) { clock.advance(100) { answerAll() } }
        val times = http.sent.filter { "/14/" in it.url }.map { it.sentAt }
        assertEquals(12, times.size)
        for (i in times.indices) {
            val inWindow = times.count { it >= times[i] && it < times[i] + 1000 }
            assertTrue("${times.map { it - FakeClock.START }}: $inWindow in a second", inWindow <= 5)
        }
        // Browsing requests are not counted: all 12 went at once.
        assertEquals(12, http.sent.count { "/13/" in it.url && it.sentAt == FakeClock.START })
        // The 6th starts as soon as the second of the first five has passed.
        assertEquals(FakeClock.START + 1000, times[5])
    }

    @Test
    fun withinALaneTheHigherPriorityGoesFirstThenTheEarlier() {
        for (i in 1..5) ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(i))
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(10), priority = 0)
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(11), priority = 2)
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(12), priority = 2)
        for (i in 1..3) exchange(elevationUrl(i)).answer()
        assertEquals(listOf(elevationUrl(11), elevationUrl(12), elevationUrl(10)), http.urls().drop(5))
    }

    @Test
    fun aWaitingRequestThatIsCancelledIsDroppedUnsent() {
        for (i in 1..5) ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(i))
        val waiting = ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(6))
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(7))
        waiting.cancel()
        assertEquals(1, scheduler.waiting(Server.ELEVATION))
        exchange(elevationUrl(1)).answer()
        assertEquals(elevationUrl(7), http.last().url)
        assertFalse(http.urls().contains(elevationUrl(6)))
        tasks.runAll()
        assertFalse(elevationUrl(6) in outcomes)
    }

    @Test
    fun aWaitingRequestThatIsNoLongerNeededWhenItsTurnComesIsDroppedUnsent() {
        var needed = true
        for (i in 1..5) ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(i))
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(6), needed = { needed })
        needed = false
        exchange(elevationUrl(1)).answer()
        assertFalse(http.urls().contains(elevationUrl(6)))
        assertEquals(4, scheduler.inProgress(Server.ELEVATION))
        tasks.runAll()
        assertFalse(elevationUrl(6) in outcomes)
    }

    @Test
    fun aCancelledRequestInProgressIsCancelledAtTheEngineAndFreesItsPlace() {
        val handles = (1..6).map { ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(it)) }
        handles[1].cancel()
        assertTrue(exchange(elevationUrl(2)).cancelled)
        assertEquals(elevationUrl(6), http.last().url)
        assertEquals(5, scheduler.inProgress(Server.ELEVATION))
        handles[1].cancel()
        assertEquals(5, scheduler.inProgress(Server.ELEVATION))
        clock.advance(60_000)
        tasks.runAll()
        assertFalse(elevationUrl(2) in outcomes)
        assertTrue(elevationUrl(3) in outcomes)
    }

    // --- offline -------------------------------------------------------------------------------------------

    @Test
    fun whileOfflineARequestIsNotSentAndFailsAfterTheCall() {
        network.set(false)
        var calls = 0
        scheduler.request(Server.MAP, Kind.MAP, mapUrl(1), emptyMap()) {
            calls++
            outcomes[mapUrl(1)] = it
        }
        assertEquals(0, calls)
        tasks.runAll()
        assertEquals(1, calls)
        assertEquals(Scheduler.OFFLINE, failure(mapUrl(1)))
        assertTrue(http.sent.isEmpty())
    }

    @Test
    fun aRequestWaitingWhenTheDeviceGoesOfflineFailsAtItsTurnWithoutBeingSent() {
        for (i in 1..6) ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(i))
        network.set(false)
        exchange(elevationUrl(1)).answer()
        tasks.runAll()
        assertEquals(Scheduler.OFFLINE, failure(elevationUrl(6)))
        assertEquals(5, http.sent.size)
    }

    // --- NETW-6 -------------------------------------------------------------------------------------------

    @Test
    fun anElevationTileThatSendsNothingFailsAfter20s() {
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(1))
        exchange(elevationUrl(1)).connect()
        clock.advance(19_900)
        assertFalse(elevationUrl(1) in outcomes)
        clock.advance(200)
        assertTrue(failure(elevationUrl(1)).startsWith("timeout"))
        assertTrue(exchange(elevationUrl(1)).cancelled)
        assertEquals(0, scheduler.inProgress(Server.ELEVATION))
    }

    @Test
    fun aMapTileThatSendsNothingFailsAfter10s() {
        ask(Server.MAP, Kind.MAP, mapUrl(1))
        exchange(mapUrl(1)).connect()
        clock.advance(9_900)
        assertFalse(mapUrl(1) in outcomes)
        clock.advance(200)
        assertTrue(failure(mapUrl(1)).startsWith("timeout"))
    }

    @Test
    fun aTileRequestWithoutAConnectionFailsAfter10s() {
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(1))
        clock.advance(9_900)
        assertFalse(elevationUrl(1) in outcomes)
        clock.advance(200)
        assertTrue(failure(elevationUrl(1)).contains("connection"))
        assertTrue(exchange(elevationUrl(1)).cancelled)
    }

    @Test
    fun aMapTileAnsweredAfter9sIsAnAnswer() {
        ask(Server.MAP, Kind.MAP, mapUrl(1))
        exchange(mapUrl(1)).connect()
        clock.advance(9_000)
        exchange(mapUrl(1)).answer(200, mapOf("ETag" to "\"v1\""), byteArrayOf(1, 2))
        val answer = outcomes[mapUrl(1)] as Outcome.Answer
        assertEquals(200, answer.status)
        assertEquals(mapOf("etag" to "\"v1\""), answer.headers)
        assertEquals(2, answer.body.size)
        clock.advance(60_000)
        assertEquals(1, outcomes.size)
        assertTrue(clock.pending().isEmpty())
    }

    @Test
    fun dataThatKeepsArrivingKeepsATileRequestAlive() {
        ask(Server.MAP, Kind.MAP, mapUrl(1))
        val e = exchange(mapUrl(1))
        e.connect()
        clock.advance(8_000)
        e.events.firstByte()
        clock.advance(8_000)
        e.events.progress()
        clock.advance(8_000)
        e.events.progress()
        clock.advance(9_900)
        assertFalse(mapUrl(1) in outcomes)
        clock.advance(200)
        assertTrue(failure(mapUrl(1)).startsWith("timeout"))
    }

    @Test
    fun aSearchWhoseAnswerIsNotCompleteWithin10sFails() {
        ask(Server.SEARCH, Kind.SEARCH, searchUrl("eiger"))
        val e = exchange(searchUrl("eiger"))
        e.connect()
        clock.advance(5_000)
        e.events.firstByte()
        e.events.progress()
        clock.advance(4_900)
        assertFalse(searchUrl("eiger") in outcomes)
        clock.advance(200)
        assertTrue(failure(searchUrl("eiger")).startsWith("timeout"))
    }

    @Test
    fun aSearchAnsweredAfter9sIsAnAnswer() {
        ask(Server.SEARCH, Kind.SEARCH, searchUrl("eiger"))
        clock.advance(9_000)
        exchange(searchUrl("eiger")).answer(200, emptyMap(), "{}".toByteArray())
        assertTrue(outcomes[searchUrl("eiger")] is Outcome.Answer)
    }

    @Test
    fun anErrorStatusIsAnAnswerAndANetworkErrorAFailure() {
        ask(Server.MAP, Kind.MAP, mapUrl(1))
        ask(Server.MAP, Kind.MAP, mapUrl(2))
        exchange(mapUrl(1)).answer(500)
        exchange(mapUrl(2)).fail("connection reset")
        assertEquals(500, (outcomes[mapUrl(1)] as Outcome.Answer).status)
        assertEquals("connection reset", failure(mapUrl(2)))
    }

    // --- NETW-9 -------------------------------------------------------------------------------------------

    @Test
    fun a429WithoutRetryAfterPausesItsServerFor5sWhileTheOtherServersGoOn() {
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(1))
        exchange(elevationUrl(1)).answer(429)
        assertEquals(429, (outcomes[elevationUrl(1)] as Outcome.Answer).status)
        assertEquals(FakeClock.START + 5_000, scheduler.pausedUntil(Server.ELEVATION))
        clock.advance(1_000)
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(2))
        ask(Server.ELEVATION, Kind.REGION, elevationUrl(3))
        ask(Server.MAP, Kind.MAP, mapUrl(1))
        assertEquals(listOf(elevationUrl(1), mapUrl(1)), http.urls())
        var sentAt = -1L
        clock.advance(3_999) { if (http.urls().contains(elevationUrl(2)) && sentAt < 0) sentAt = clock.now }
        assertEquals(-1L, sentAt)
        clock.advance(10) { if (http.urls().contains(elevationUrl(2)) && sentAt < 0) sentAt = clock.now }
        assertEquals(FakeClock.START + 5_000, sentAt)
        assertTrue(http.urls().contains(elevationUrl(3)))
        assertNull(scheduler.pausedUntil(Server.ELEVATION))
    }

    @Test
    fun a429WithRetryAfterPausesItsServerForTheSecondsItGives() {
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(1))
        exchange(elevationUrl(1)).answer(429, mapOf("Retry-After" to "30"))
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(2))
        clock.advance(29_900)
        assertEquals(1, http.sent.size)
        clock.advance(100)
        assertEquals(2, http.sent.size)
    }

    @Test
    fun a503WithARetryAfterDatePausesItsServerUntilThatTime() {
        ask(Server.MAP, Kind.MAP, mapUrl(1))
        // S is 2025-12-21 11:00:00 GMT.
        exchange(mapUrl(1)).answer(503, mapOf("Retry-After" to "Sun, 21 Dec 2025 11:00:20 GMT"))
        ask(Server.MAP, Kind.MAP, mapUrl(2))
        clock.advance(19_900)
        assertEquals(1, http.sent.size)
        clock.advance(100)
        assertEquals(2, http.sent.size)
    }

    @Test
    fun a503WithoutRetryAfterStartsNoPause() {
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(1))
        exchange(elevationUrl(1)).answer(503)
        assertNull(scheduler.pausedUntil(Server.ELEVATION))
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(2))
        assertEquals(2, http.sent.size)
    }

    @Test
    fun aRequestNoLongerNeededWhenThePauseEndsIsDroppedAndAHeldOneThatIsCancelledToo() {
        var needed = true
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(1))
        exchange(elevationUrl(1)).answer(429)
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(2), needed = { needed })
        val cancelled = ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(3))
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(4))
        clock.advance(2_000)
        needed = false
        cancelled.cancel()
        clock.advance(4_000)
        assertEquals(listOf(elevationUrl(1), elevationUrl(4)), http.urls())
        tasks.runAll()
        assertFalse(elevationUrl(2) in outcomes || elevationUrl(3) in outcomes)
    }

    @Test
    fun aLaterPauseOnlyLengthensThePause() {
        for (i in 1..2) ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(i))
        exchange(elevationUrl(1)).answer(429, mapOf("Retry-After" to "60"))
        exchange(elevationUrl(2)).answer(429)
        assertEquals(FakeClock.START + 60_000, scheduler.pausedUntil(Server.ELEVATION))
    }

    @Test
    fun retryAfterIsReadAsSecondsOrAsAnHttpDate() {
        val now = FakeClock.START
        assertEquals(now + 30_000, retryAfterMs("30", now))
        assertEquals(now + 30_000, retryAfterMs(" 30 ", now))
        assertEquals(now + 20_000, retryAfterMs("Sun, 21 Dec 2025 11:00:20 GMT", now))
        assertEquals(now + 20_000, retryAfterMs("Sunday, 21-Dec-25 11:00:20 GMT", now))
        assertEquals(now + 20_000, retryAfterMs("Sun Dec 21 11:00:20 2025", now))
        for (bad in listOf(null, "", "-5", "soon", "30s", "Sun, 32 Dec 2025 11:00:20 GMT")) assertNull(bad, retryAfterMs(bad, now))
    }

    @Test
    fun aRetryAfterThatCannotBeReadCountsAsAbsent() {
        ask(Server.ELEVATION, Kind.ELEVATION, elevationUrl(1))
        ask(Server.MAP, Kind.MAP, mapUrl(1))
        exchange(elevationUrl(1)).answer(429, mapOf("Retry-After" to "later"))
        exchange(mapUrl(1)).answer(503, mapOf("Retry-After" to "later"))
        assertEquals(FakeClock.START + 5_000, scheduler.pausedUntil(Server.ELEVATION))
        assertNull(scheduler.pausedUntil(Server.MAP))
    }

    // --- the end of the graph ------------------------------------------------------------------------------

    @Test
    fun afterCloseNothingIsDeliveredAndNothingIsSent() {
        ask(Server.MAP, Kind.MAP, mapUrl(1))
        network.set(false)
        ask(Server.MAP, Kind.MAP, mapUrl(2))
        network.set(true)
        scheduler.close()
        assertTrue(exchange(mapUrl(1)).cancelled)
        tasks.runAll()
        clock.advance(60_000)
        ask(Server.MAP, Kind.MAP, mapUrl(3))
        assertEquals(listOf(mapUrl(1)), http.urls())
        assertTrue(outcomes.isEmpty())
        assertTrue(clock.pending().isEmpty())
    }
}
