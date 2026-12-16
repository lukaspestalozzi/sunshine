package sunshine.harness.world

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.harness.geo.Position
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.RequestKind

/** The queries of the request checks (steps 163 to 176 and 262) over a log written by hand. */
class RequestChecksTest {
    private val map = "https://tile.opentopomap.org"
    private val elevation = "https://tiles.mapterhorn.com"
    private val interlaken = Position(46.6863, 7.8632)

    private fun log(vararg requests: Pair<Long, String>): RequestLog = RequestLog().apply {
        for ((at, url) in requests) add(at, url, "GET", emptyMap())
    }

    @Test
    fun step163CountsByKindWithBothEndsOfTheRangeIncluded() {
        val l = log(
            0L to "$map/13/1/1.png",
            1000L to "$map/13/1/1.png",
            1000L to "$map/13/2/1.png",
            2000L to "$map/14/1/1.png",
            2500L to "$elevation/12/1/1.webp",
            3000L to "https://photon.komoot.io/api/?q=a"
        ).all()
        assertEquals(4, RequestChecks.sent(l, RequestKind.ToServer(Servers.MAP), null, null).first)
        assertEquals(3, RequestChecks.sent(l, RequestKind.Tiles(Servers.MAP, setOf(13)), null, null).first)
        assertEquals(2, RequestChecks.sent(l, RequestKind.DifferentTiles(Servers.MAP, setOf(13)), null, null).first)
        assertEquals(3, RequestChecks.sent(l, RequestKind.ToServer(Servers.MAP), 1000, 2000).first)
        assertEquals(2, RequestChecks.sent(l, RequestKind.ToServer(Servers.MAP), 1, 1000).first)
        assertEquals(0, RequestChecks.sent(l, RequestKind.ToServer(Servers.MAP), 2001, 2999).first)
        assertEquals(2, RequestChecks.sent(l, RequestKind.ForTile(Servers.MAP, TileKeyH(13, 1, 1)), null, null).first)
        assertEquals(1, RequestChecks.sent(l, RequestKind.Searches, null, null).first)
        assertEquals(1, RequestChecks.sent(l, RequestKind.ForSearch("a"), null, null).first)
        assertEquals(listOf(2, 3), RequestChecks.sent(l, RequestKind.ToServer(Servers.MAP), 1000, 1000).second.map { it.number })
    }

    @Test
    fun step165FormsMatchOneOrMoreCharactersOtherThanSeparators() {
        val form = RequestChecks.form("$map/<z>/<x>/<y>.png")
        assertTrue(form.matches("$map/13/4274/2891.png"))
        assertFalse(form.matches("$map/13/4274/2891xpng"))
        assertFalse(form.matches("$map/13/4274/28/91.png"))
        assertFalse(form.matches("$map//4274/2891.png"))
        assertFalse(form.matches("$map/13/4274/2891.png?v=1"))
        assertFalse(form.matches("$map/13/4274/2891.png/"))
        val search = RequestChecks.form("https://photon.komoot.io/api/?<n1>=<v1>&<n2>=<v2>")
        assertTrue(search.matches("https://photon.komoot.io/api/?q=eiger&limit=10"))
        assertFalse(search.matches("https://photon.komoot.io/api/?q=eiger"))
        assertFalse(search.matches("https://photon.komoot.io/api/?q=a=b&limit=10"))
        assertFalse(search.matches("https://photon.komoot.io/api/?q=eiger&limit=10&lang=en"))
    }

    @Test
    fun headersAreReadWithTheirPlaceholders() {
        val values = mapOf("<version>" to "0.1.0", "<application id>" to "com.sunshine.app")
        assertEquals(
            RequestChecks.HeaderSpec("User-Agent", "Sunshine/0.1.0 (Android; com.sunshine.app)"),
            RequestChecks.header("User-Agent: Sunshine/<version> (Android; <application id>)", values)
        )
        assertEquals(RequestChecks.HeaderSpec("Cookie", null), RequestChecks.header("Cookie", values))
        assertEquals(RequestChecks.HeaderSpec("If-None-Match", "\"v1\""), RequestChecks.header("If-None-Match: \"v1\"", values))
        assertEquals(
            RequestChecks.HeaderSpec("Retry-After", "Sun, 21 Dec 2025 11:00:20 GMT"),
            RequestChecks.header("Retry-After: Sun, 21 Dec 2025 11:00:20 GMT", values)
        )
        assertThrows(IllegalArgumentException::class.java) { RequestChecks.header(": x", values) }
        assertThrows(IllegalArgumentException::class.java) { RequestChecks.header("Bad Name: x", values) }
        assertThrows(IllegalArgumentException::class.java) { RequestChecks.header("Referer: <origin>/", values) }
        assertThrows(IllegalArgumentException::class.java) { RequestChecks.header("User-Agent: Sunshine/<version>", emptyMap()) }
    }

    @Test
    fun aHeaderIsCarriedByItsNameInAnyCaseAndItsValueExactly() {
        val r = RequestLog().add(0, "$map/1/0/0.png", "GET", mapOf("user-agent" to "Sunshine/0.1.0", "If-None-Match" to "\"v1\""))
        assertTrue(RequestChecks.carries(r, RequestChecks.HeaderSpec("User-Agent", null)))
        assertTrue(RequestChecks.carries(r, RequestChecks.HeaderSpec("USER-AGENT", "Sunshine/0.1.0")))
        assertFalse(RequestChecks.carries(r, RequestChecks.HeaderSpec("User-Agent", "sunshine/0.1.0")))
        assertFalse(RequestChecks.carries(r, RequestChecks.HeaderSpec("User-Agent", "Sunshine/0.1.0 ")))
        assertFalse(RequestChecks.carries(r, RequestChecks.HeaderSpec("If-None-Match", "\"v2\"")))
        assertFalse(RequestChecks.carries(r, RequestChecks.HeaderSpec("Cookie", null)))
    }

    @Test
    fun step174CountsWhatWasInProgressAtOnceByTheOrderOfEvents() {
        val l = RequestLog()
        val a = l.add(0, "$map/1/0/0.png", "GET", emptyMap())
        val b = l.add(0, "$map/1/1/0.png", "GET", emptyMap())
        a.finish(RequestEnd.Answer(200), 0)
        // Sent at the same instant as a's end, but after it: never in progress with a.
        val c = l.add(0, "$map/1/0/1.png", "GET", emptyMap())
        assertEquals(listOf(a, b), RequestChecks.mostAtOnce(l.all()))
        b.finish(RequestEnd.Answer(200), 5)
        c.finish(RequestEnd.Cancelled, 5)
        val d = l.add(10, "$map/1/1/1.png", "GET", emptyMap())
        val e = l.add(10, "$map/2/1/1.png", "GET", emptyMap())
        val f = l.add(11, "$map/2/2/1.png", "GET", emptyMap())
        // d, e and f never end: they stay in progress.
        assertEquals(listOf(d, e, f), RequestChecks.mostAtOnce(l.all()))
        assertEquals(emptyList<LoggedRequest>(), RequestChecks.mostAtOnce(emptyList()))
    }

    @Test
    fun step175CountsAWindowWithoutItsEndWithinEachLaunch() {
        val l = RequestLog()
        for (t in listOf(0L, 0L, 999L, 1000L, 1000L, 1999L)) l.add(t, "$map/1/0/0.png", "GET", emptyMap())
        assertEquals(listOf(1, 2, 3), RequestChecks.busiestWindow(l.all(), 1000).map { it.number })
        assertEquals(6, RequestChecks.busiestWindow(l.all(), 2000).size)
        assertEquals(5, RequestChecks.busiestWindow(l.all(), 1001).size)
        assertThrows(IllegalArgumentException::class.java) { RequestChecks.busiestWindow(l.all(), 0) }
        // Two launches: each counts on its own.
        val launches = RequestLog()
        var launch = 1
        launches.process = { launch }
        repeat(3) { launches.add(500, "$map/1/0/0.png", "GET", emptyMap()) }
        launch = 2
        repeat(3) { launches.add(600, "$map/1/0/0.png", "GET", emptyMap()) }
        assertEquals(3, RequestChecks.busiestWindow(launches.all(), 1000).size)
        assertEquals(listOf(1, 1, 1, 2, 2, 2), launches.all().map { it.process })
    }

    @Test
    fun step176FindsACoordinateWithTwoOrMoreDecimals() {
        // Rounded, cut off, with more decimals, a comma, a sign: each is the coordinate.
        for (text in listOf("46.69", "46.68", "46.686", "46.6863", "46.68630", "46,69", "x=-7.86&", "7.863", "lat=46.69,7.86")) {
            assertEquals(text, true, RequestChecks.coordinateIn(text, interlaken) != null)
        }
        // One decimal, other numbers, a coordinate inside a longer number: none.
        for (text in listOf("46.7", "7.9", "46.70", "46.6", "146.69", "46.67", "7.88", "13/4274/2891", "0.1.0", "46")) {
            assertNull(text, RequestChecks.coordinateIn(text, interlaken))
        }
        assertEquals("7.86", RequestChecks.coordinateIn("lat=46.7,7.86", interlaken))
        assertEquals("46.69", RequestChecks.coordinateIn("q=a;46.69", interlaken))
    }

    @Test
    fun step176ReadsTheAddressDecodedAndTheHeaders() {
        val l = RequestLog()
        val plain = l.add(0, "https://photon.komoot.io/api/?q=a&lat=46.7&lon=7.9", "GET", mapOf("User-Agent" to "Sunshine/0.1.0"))
        val encoded = l.add(0, "https://photon.komoot.io/api/?q=46%2E69", "GET", emptyMap())
        val header = l.add(0, "https://photon.komoot.io/api/?q=a", "GET", mapOf("X-Where" to "7.86"))
        assertNull(RequestChecks.coordinatesIn(plain, interlaken))
        assertEquals("its address, percent-decoded, holds `46.69`", RequestChecks.coordinatesIn(encoded, interlaken))
        assertEquals("its header `X-Where` holds `7.86`", RequestChecks.coordinatesIn(header, interlaken))
    }

    @Test
    fun step262ComparesTheQueryParametersExactly() {
        val url = "https://photon.komoot.io/api/?q=kleine+scheidegg&lat=46.7&lon=-7.90&limit=10"
        assertEquals(
            listOf("q" to "kleine scheidegg", "lat" to "46.7", "lon" to "-7.90", "limit" to "10"),
            RequestChecks.queryParameters(url)
        )
        val expected = listOf("q" to "kleine scheidegg", "lat" to "46.70", "lon" to "−7.9", "limit" to "10")
        assertNull(RequestChecks.parametersDiffer(url, expected))
        assertNull(RequestChecks.parametersDiffer(url, expected.reversed()))
        assertEquals("`lang=en` is not expected", RequestChecks.parametersDiffer("$url&lang=en", expected))
        assertEquals("no `limit` (expected `10`)", RequestChecks.parametersDiffer(url.replace("&limit=10", ""), expected))
        assertEquals("`limit` 2 times (`10`, `10`)", RequestChecks.parametersDiffer("$url&limit=10", expected))
        assertEquals("`lat` is `46.71`, expected `46.70`", RequestChecks.parametersDiffer(url.replace("46.7", "46.71"), expected))
        assertEquals(
            "`q` is `Kleine scheidegg`, expected `kleine scheidegg`",
            RequestChecks.parametersDiffer(url.replace("q=k", "q=K"), expected)
        )
        assertEquals(
            "`q` is `kleine scheidegg`, expected `kleine%20scheidegg`",
            RequestChecks.parametersDiffer(url, listOf("q" to "kleine%20scheidegg", "lat" to "46.7", "lon" to "-7.9", "limit" to "10"))
        )
        assertTrue(RequestChecks.sameValue("10", "10.0"))
        assertFalse(RequestChecks.sameValue("10", "1e1"))
        assertFalse(RequestChecks.sameValue("eiger", "Eiger"))
    }

    @Test
    fun sentencesNameTheRequestsAndTheirInstants() {
        val l = log(1250L to "$map/1/0/0.png", 3000L to "$map/1/1/0.png")
        assertEquals("1.25 s", RequestChecks.seconds(1250))
        assertEquals("0 s", RequestChecks.seconds(0))
        assertEquals("-2 s", RequestChecks.seconds(-2000))
        assertEquals("#1 `$map/1/0/0.png` at 1.25 s, #2 `$map/1/1/0.png` at 3 s", RequestChecks.describe(l.all(), 0))
        assertEquals("#1 `$map/1/0/0.png` at 1.25 s and 1 more", RequestChecks.describe(l.all(), 0, limit = 1))
        assertEquals("none", RequestChecks.describe(emptyList(), 0))
    }
}
