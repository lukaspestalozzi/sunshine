package sunshine.app.data

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.core.LatLon

/**
 * Photon's search (NETW-7, NETW-6): the request through the scheduler, the answer parsed with
 * `org.json` (Robolectric gives Android's), every defect a failure. The core's `photonUrl` is
 * package 16's; these tests give the address themselves.
 */
@RunWith(RobolectricTestRunner::class)
class PhotonTest {
    private val clock = FakeClock()
    private val tasks = QueuedTasks()
    private val http = FakeHttp(clock)
    private val network = FakeConnectivity(true)
    private val platform = NetPlatform(clock, tasks, http, network)
    private val connectivity = Connectivity(platform)
    private val scheduler = Scheduler(platform, connectivity)
    private val photon = Photon(platform, scheduler) { q, b -> "https://photon.komoot.io/api/?q=$q&lat=${b.lat}&lon=${b.lon}&limit=10" }
    private val results = ArrayList<PhotonResult>()
    private val bias = LatLon(46.7, 7.9)

    @After
    fun close() {
        photon.close()
        scheduler.close()
        connectivity.close()
    }

    private fun search(query: String = "eiger") = photon.search(query, bias) { results.add(it) }.also { tasks.runAll() }

    private fun answer(status: Int = 200, body: String) {
        http.last().answer(status, mapOf("Content-Type" to "application/json"), body.toByteArray(Charsets.UTF_8))
        tasks.runAll()
    }

    private fun failure(): String = (results.single() as PhotonResult.Failed).reason

    @Test
    fun theRequestIsTheGivenAddressToPhotonWithTheAppsUserAgent() {
        search("eiger nordwand")
        val request = http.sent.single().request
        assertEquals("https://photon.komoot.io/api/?q=eiger nordwand&lat=46.7&lon=7.9&limit=10", request.url)
        assertEquals(Scheduler.USER_AGENT, request.headers["User-Agent"])
        assertNull(request.headers["If-None-Match"])
        assertNull(request.headers["If-Modified-Since"])
        assertTrue(results.isEmpty())
    }

    @Test
    fun anAnswerGivesItsFeaturesAsMapsAndItsText() {
        search()
        val body = """
            {"type":"FeatureCollection","features":[
              {"type":"Feature","geometry":{"type":"Point","coordinates":[8.0053,46.5775]},
               "properties":{"osm_type":"N","osm_id":31664302,"name":"Eiger","extent":[7.9,46.6,8.1,46.5],"state":null,"elevation":3967.5}},
              {"type":"Feature","geometry":{"type":"Point","coordinates":[7.86,46.68]},"properties":{"name":"Interlaken"}}
            ]}
        """.trimIndent()
        answer(body = body)
        val found = results.single() as PhotonResult.Found
        assertEquals(body, found.body)
        assertEquals(2, found.features.size)
        val eiger = found.features[0]
        assertEquals("Feature", eiger["type"])
        @Suppress("UNCHECKED_CAST")
        val geometry = eiger["geometry"] as Map<String, Any?>
        assertEquals(listOf(8.0053, 46.5775), geometry["coordinates"])
        @Suppress("UNCHECKED_CAST")
        val properties = eiger["properties"] as Map<String, Any?>
        assertEquals("N", properties["osm_type"])
        assertEquals(31664302L, (properties["osm_id"] as Number).toLong())
        assertEquals(listOf(7.9, 46.6, 8.1, 46.5), properties["extent"])
        assertTrue(properties.containsKey("state"))
        assertNull(properties["state"])
        assertEquals(3967.5, (properties["elevation"] as Number).toDouble(), 0.0)
        assertEquals("Interlaken", (found.features[1]["properties"] as Map<*, *>)["name"])
    }

    @Test
    fun anAnswerWithoutFeaturesInItsListIsFoundEmpty() {
        search()
        answer(body = """{"type":"FeatureCollection","features":[]}""")
        assertEquals(emptyList<Map<String, Any?>>(), (results.single() as PhotonResult.Found).features)
    }

    @Test
    fun anErrorStatusIsAFailure() {
        search()
        answer(500, """{"message":"internal error"}""")
        assertEquals("HTTP 500", failure())
    }

    @Test
    fun aRateLimitIsAFailure() {
        search()
        answer(429, "")
        assertEquals("HTTP 429", failure())
    }

    @Test
    fun anAnswerThatIsNoJsonIsAFailure() {
        for (body in listOf("", "<html>busy</html>", "{\"features\": [", "[1, 2]", "\"text\"")) {
            results.clear()
            search()
            answer(body = body)
            assertTrue("'$body' gave ${results.single()}", results.single() is PhotonResult.Failed)
        }
    }

    @Test
    fun anAnswerWithoutAListOfFeatureObjectsIsAFailure() {
        for (body in listOf(
            "{}",
            """{"features": {}}""",
            """{"features": "none"}""",
            """{"features": [1]}""",
            """{"features": [{}, null]}"""
        )) {
            results.clear()
            search()
            answer(body = body)
            assertTrue("'$body' gave ${results.single()}", results.single() is PhotonResult.Failed)
        }
    }

    @Test
    fun aNetworkErrorIsAFailure() {
        search()
        http.last().fail("connection reset")
        tasks.runAll()
        assertEquals("connection reset", failure())
    }

    @Test
    fun offlineTheSearchFailsWithoutARequest() {
        network.set(false)
        search()
        assertEquals(Scheduler.OFFLINE, failure())
        assertTrue(http.sent.isEmpty())
    }

    @Test
    fun anAnswerNotCompleteWithin10sIsAFailureAndTheRequestIsNotRepeated() {
        search()
        http.sent.single().connect()
        clock.advance(10_000) { tasks.runAll() }
        assertTrue(results.single() is PhotonResult.Failed)
        clock.advance(5 * 60_000L) { tasks.runAll() }
        assertEquals(1, http.sent.size)
    }

    @Test
    fun aCancelledSearchGivesNothingAndTheNextOneGoes() {
        val first = search("eig")
        val second = search("eiger")
        assertEquals(1, http.sent.size)
        first.cancel()
        tasks.runAll()
        assertTrue(http.sent[0].cancelled)
        assertEquals(2, http.sent.size)
        assertTrue(http.sent[1].url.contains("q=eiger&"))
        answer(body = """{"features":[]}""")
        assertEquals(1, results.size)
        second.cancel()
    }

    @Test
    fun aSearchCancelledAfterItsAnswerArrivedGivesNothing() {
        val search = search()
        http.sent.single().answer(200, emptyMap(), """{"features":[]}""".toByteArray())
        search.cancel()
        tasks.runAll()
        assertTrue(results.isEmpty())
    }

    @Test
    fun afterCloseNothingIsSearchedOrGiven() {
        search()
        photon.close()
        answer(body = """{"features":[]}""")
        assertTrue(results.isEmpty())
        search()
        assertEquals(1, http.sent.size)
    }
}
