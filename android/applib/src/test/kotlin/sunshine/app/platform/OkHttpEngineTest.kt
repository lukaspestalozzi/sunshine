package sunshine.app.platform

import java.net.ServerSocket
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.SocketEffect
import okio.Buffer
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.core.Cancel

/**
 * The real HTTP engine (design D5.5) against `mockwebserver3` on the loopback interface, which is
 * no live server (QA-6): the header, the events, a cancelled call, a stalled body, a refused
 * connection, redirects, OkHttp's own limits lifted.
 */
@RunWith(RobolectricTestRunner::class)
class OkHttpEngineTest {
    /** Tasks whose posts run at once on the posting thread, counted. */
    private class PostingTasks : Tasks {
        override val busy: Busy = Busy()

        override fun <T> compute(label: String, work: (Cancel) -> T, done: (Result<T>) -> Unit): Cancellable = error("not used")

        override fun <T> io(label: String, work: () -> T, done: (Result<T>) -> Unit): Cancellable = error("not used")

        override fun <T> waiting(label: String, block: () -> T): T = block()

        override fun post(label: String, action: () -> Unit) {
            synchronized(this) { action() }
        }
    }

    /** The events of one request, in order. */
    private class Recorder : HttpEvents {
        val events = LinkedBlockingQueue<String>()

        @Volatile var status = 0

        @Volatile var headers: Map<String, String> = emptyMap()

        @Volatile var body: ByteArray? = null

        @Volatile var reason: String? = null

        override fun connected() {
            events.add("connected")
        }

        override fun firstByte() {
            events.add("firstByte")
        }

        override fun progress() {
            events.add("progress")
        }

        override fun done(status: Int, headers: Map<String, String>, body: ByteArray) {
            this.status = status
            this.headers = headers
            this.body = body
            events.add("done")
        }

        override fun failed(reason: String) {
            this.reason = reason
            events.add("failed")
        }

        /** The next event, waiting at most [seconds] s; null if none came. */
        fun next(seconds: Long = 10): String? = events.poll(seconds, TimeUnit.SECONDS)

        /** Every event up to and including the last ("done" or "failed"). */
        fun untilEnd(): List<String> {
            val seen = ArrayList<String>()
            while (true) {
                val event = next() ?: return seen + "(no end)"
                seen.add(event)
                if (event == "done" || event == "failed") return seen
            }
        }
    }

    private val tasks = PostingTasks()
    private val server = MockWebServer()
    private lateinit var engine: OkHttpEngine

    @Before
    fun start() {
        server.start()
        engine = OkHttpEngine(tasks)
    }

    @After
    fun stop() {
        server.close()
    }

    private fun url(path: String = "/12/2137/1445.webp") = server.url(path).toString()

    private fun send(
        events: Recorder,
        path: String = "/12/2137/1445.webp",
        headers: Map<String, String> = mapOf("User-Agent" to UA)
    ): Cancellable = engine.start(HttpRequest(url(path), headers = headers), events)

    @Test
    fun theRequestCarriesItsHeadersAndTheUserAgentReplacesOkHttps() {
        server.enqueue(MockResponse.Builder().code(200).body("x").build())
        val events = Recorder()
        send(events, headers = mapOf("User-Agent" to UA, "If-None-Match" to "\"v1\""))
        assertEquals(listOf("connected", "firstByte", "done"), events.untilEnd().filter { it != "progress" })
        val recorded = server.takeRequest(5, TimeUnit.SECONDS)!!
        assertEquals(UA, recorded.headers["User-Agent"])
        assertEquals(1, recorded.headers.values("User-Agent").size)
        assertEquals("\"v1\"", recorded.headers["If-None-Match"])
        assertEquals("GET", recorded.method)
        assertEquals("/12/2137/1445.webp", recorded.url.encodedPath)
    }

    @Test
    fun anAnswerArrivesWholeWithItsHeadersInLowerCaseAfterConnectedAndFirstByte() {
        val body = ByteArray(300_000) { (it % 251).toByte() }
        server.enqueue(
            MockResponse.Builder().code(200)
                .addHeader("ETag", "\"v1\"")
                .addHeader("Cache-Control", "max-age=60")
                .addHeader("X-Twice", "a")
                .addHeader("X-Twice", "b")
                .body(Buffer().write(body))
                .build()
        )
        val events = Recorder()
        send(events)
        val seen = events.untilEnd()
        assertEquals(listOf("connected", "firstByte", "done"), seen.filter { it != "progress" })
        assertEquals(200, events.status)
        assertArrayEquals(body, events.body)
        assertEquals("\"v1\"", events.headers["etag"])
        assertEquals("max-age=60", events.headers["cache-control"])
        assertEquals("a, b", events.headers["x-twice"])
        assertTrue(events.headers.keys.all { it == it.lowercase() })
    }

    @Test
    fun anErrorStatusIsAnAnswer() {
        server.enqueue(MockResponse.Builder().code(429).addHeader("Retry-After", "30").body("slow down").build())
        val events = Recorder()
        send(events)
        assertEquals("done", events.untilEnd().last())
        assertEquals(429, events.status)
        assertEquals("30", events.headers["retry-after"])
        assertEquals("slow down", events.body!!.toString(Charsets.UTF_8))
    }

    @Test
    fun aSlowBodyToldItsProgressBeforeItEnded() {
        server.enqueue(
            MockResponse.Builder().code(200).body(Buffer().write(ByteArray(4_000))).throttleBody(1_000, 300, TimeUnit.MILLISECONDS).build()
        )
        val events = Recorder()
        send(events)
        val seen = events.untilEnd()
        assertEquals(listOf("connected", "firstByte"), seen.take(2))
        assertEquals("done", seen.last())
        assertTrue("events $seen", seen.count { it == "progress" } >= 2)
        assertEquals(4_000, events.body!!.size)
    }

    @Test
    fun aStalledBodyFailsAtTheEnginesBackstop() {
        engine = OkHttpEngine(tasks, backstopMs = 700)
        server.enqueue(
            MockResponse.Builder().code(200).body(Buffer().write(ByteArray(10_000))).throttleBody(100, 30, TimeUnit.SECONDS).build()
        )
        val events = Recorder()
        send(events)
        val seen = events.untilEnd()
        assertEquals(listOf("connected", "firstByte"), seen.take(2))
        assertEquals("failed", seen.last())
        assertNull(events.body)
        assertNotNull(events.reason)
    }

    @Test
    fun aCancelledCallTellsNothingMore() {
        server.enqueue(
            MockResponse.Builder().code(200).body(Buffer().write(ByteArray(10_000))).throttleBody(100, 30, TimeUnit.SECONDS).build()
        )
        val events = Recorder()
        val call = send(events)
        assertEquals("connected", events.next())
        assertEquals("firstByte", events.next())
        call.cancel()
        call.cancel()
        while (true) {
            val event = events.next(2) ?: break
            assertEquals("progress", event)
        }
        assertNull(events.body)
        assertNull(events.reason)
    }

    @Test
    fun theFirstByteIsToldOnlyOnceTheHeadersHaveArrived() {
        // OkHttp reads the headers before it tells `responseHeadersStart` (review C-R19): a server
        // that waits 1 s before its headers is heard after that second, not at once.
        server.enqueue(MockResponse.Builder().code(200).body("x").headersDelay(1, TimeUnit.SECONDS).build())
        val events = Recorder()
        val sent = System.nanoTime()
        send(events)
        assertEquals("connected", events.next())
        assertEquals("firstByte", events.next())
        val waitedMs = (System.nanoTime() - sent) / 1_000_000
        assertTrue("first byte after $waitedMs ms", waitedMs >= 900)
    }

    @Test
    fun aCallCancelledBeforeItsAnswerTellsNothing() {
        server.enqueue(MockResponse.Builder().code(200).body("late").headersDelay(2, TimeUnit.SECONDS).build())
        val events = Recorder()
        val call = send(events)
        call.cancel()
        assertNull(events.next(4)?.takeIf { it != "connected" })
        assertNull(events.reason)
        assertNull(events.body)
    }

    @Test
    fun aRefusedConnectionFailsWithoutConnected() {
        val port = ServerSocket(0).use { it.localPort }
        val events = Recorder()
        engine.start(HttpRequest("http://127.0.0.1:$port/12/2137/1445.webp", headers = mapOf("User-Agent" to UA)), events)
        assertEquals(listOf("failed"), events.untilEnd())
        assertNotNull(events.reason)
    }

    @Test
    fun aHostThatIsNotLoopbackIsRefusedInATestJvm() {
        // QA-6: the network guard of every test JVM (android/testguard) refuses the call before a
        // name is looked up; `.invalid` (RFC 6761) names no server even without it.
        val events = Recorder()
        engine.start(HttpRequest("https://tile.example.invalid/12/2137/1445.png", headers = mapOf("User-Agent" to UA)), events)
        assertEquals(listOf("failed"), events.untilEnd())
        assertTrue(events.reason, events.reason!!.contains("QA-6: a test connects to no server; tile.example.invalid"))
        assertTrue(System.getProperty("sunshine.testguard.refused")!!.contains("https://tile.example.invalid/"))
    }

    @Test
    fun aConnectionClosedBeforeTheAnswerIsAFailure() {
        server.enqueue(MockResponse.Builder().onRequestStart(SocketEffect.CloseSocket()).build())
        val events = Recorder()
        send(events)
        assertEquals("failed", events.untilEnd().last())
    }

    @Test
    fun aRedirectOnTheSameHostIsFollowedAndOneToAnotherHostIsAFailure() {
        server.enqueue(MockResponse.Builder().code(302).addHeader("Location", url("/moved.webp")).build())
        server.enqueue(MockResponse.Builder().code(200).body("moved").build())
        val same = Recorder()
        send(same)
        assertEquals("done", same.untilEnd().last())
        assertEquals("moved", same.body!!.toString(Charsets.UTF_8))
        server.takeRequest(5, TimeUnit.SECONDS)
        assertEquals("/moved.webp", server.takeRequest(5, TimeUnit.SECONDS)!!.url.encodedPath)

        val here = server.url("/x")
        val other = here.newBuilder().host(if (here.host == "localhost") "127.0.0.1" else "localhost").build().toString()
        server.enqueue(MockResponse.Builder().code(302).addHeader("Location", other).build())
        val elsewhere = Recorder()
        send(elsewhere)
        assertEquals("failed", elsewhere.untilEnd().last())
        assertTrue(elsewhere.reason!!, elsewhere.reason!!.contains("another host"))
    }

    @Test
    fun moreThanFiveRequestsToOneHostRunAtOnce() {
        val n = 12
        repeat(n) { server.enqueue(MockResponse.Builder().code(200).body("x").headersDelay(1, TimeUnit.SECONDS).build()) }
        val recorders = List(n) { Recorder() }
        val started = System.nanoTime()
        recorders.forEachIndexed { i, r -> send(r, path = "/13/$i/0.png") }
        for (r in recorders) assertEquals("done", r.untilEnd().last())
        val seconds = (System.nanoTime() - started) / 1e9
        assertTrue("$n answers of 1 s took $seconds s", seconds < 2.5)
    }

    @Test
    fun anAddressThatCannotBeSentFails() {
        val events = Recorder()
        engine.start(HttpRequest("not a url"), events)
        assertEquals(listOf("failed"), events.untilEnd())
    }

    private companion object {
        const val UA = "Sunshine/0.1.0 (Android; com.sunshine.app)"
    }
}
