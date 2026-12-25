package sunshine.harness.world

import androidx.test.core.app.ApplicationProvider
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.platform.PlatformDecoder
import sunshine.harness.app.HarnessApplication
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.Defect
import sunshine.harness.run.Json
import sunshine.harness.run.JsonObject
import sunshine.harness.run.RequestsSpec
import sunshine.harness.run.Scenario

/**
 * The answer rules of STEPS.md 6.2 ([Rules]) as the servers plan them, and their bodies: what the
 * platform's decoder makes of each (the app's `PlatformDecoder`).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = HarnessApplication::class)
class RulesTest {
    private val world =
        World(Scenario("t: rules", "t", "rules", emptyList(), "t.feature", 1, null, false, false, false, null, null, emptyList()))
    private val rules = world.rules
    private val decoder = PlatformDecoder()

    private val mapTile = "https://tile.opentopomap.org/13/4274/2891.png"
    private val elevationTile = "https://tiles.mapterhorn.com/12/2137/1445.webp"
    private val search = "https://photon.komoot.io/api/?q=eiger&limit=10"
    private val key = TileKeyH(12, 2137, 1445)

    @After
    fun close() {
        ApplicationProvider.getApplicationContext<HarnessApplication>().endProcess()
    }

    private fun send(url: String, headers: Map<String, String> = emptyMap()) = world.log.add(world.clock.s.nowMs(), url, "GET", headers)

    private fun answer(plan: Plan): Outcome.Answer =
        plan.outcome as? Outcome.Answer ?: throw AssertionError("not an answer: ${plan.outcome}")

    private fun plan(url: String, headers: Map<String, String> = emptyMap()) = rules.plan(send(url, headers), released = false)

    private fun header(a: Outcome.Answer, name: String) = a.headers.entries.firstOrNull { it.key.equals(name, ignoreCase = true) }?.value

    @Test
    fun withoutRulesTheServersAnswerByTheDefaults() {
        val map = answer(plan(mapTile))
        assertEquals(200, map.status)
        assertEquals("image/png", header(map, "Content-Type"))
        assertEquals("*", header(map, "Access-Control-Allow-Origin"))
        assertNull(header(map, "Cache-Control"))
        assertEquals(256, decoder.decodeImage(map.body)!!.width)
        val elevation = answer(plan(elevationTile))
        assertEquals("image/webp", header(elevation, "Content-Type"))
        assertEquals(500.0, Terrarium.height(decoder.decode(elevation.body)!![0]), 0.0)
        val places = answer(plan(search))
        assertEquals("max-age=3600", header(places, "Cache-Control"))
        assertEquals(0, JSONObject(String(places.body)).getJSONArray("features").length())
        assertEquals(404, answer(plan("https://tile.opentopomap.org/13/4274.png")).status)
    }

    @Test
    fun theNextRequestsTakeTheRuleWhenSentAndKeepItWhenReleased() {
        rules.give(RequestsSpec.NextTo(2, Servers.MAP), Rules.Effect.Status(503, Rules.Effect.Header("Retry-After", "30")))
        val first = send(mapTile)
        assertEquals(503, answer(rules.plan(first, released = false)).status)
        // A search does not take a rule of the map's server.
        assertEquals(200, answer(plan(search)).status)
        val second = answer(plan(mapTile))
        assertEquals(503, second.status)
        assertEquals("30", header(second, "Retry-After"))
        assertEquals("text/plain", header(second, "Content-Type"))
        assertEquals(0, second.body.size)
        assertEquals(200, answer(plan(mapTile)).status)
        // The first keeps its rule when it is planned again (a release).
        assertEquals(503, answer(rules.plan(first, released = true)).status)
        assertThrows(IllegalArgumentException::class.java) { rules.give(RequestsSpec.NextTo(0, Servers.MAP), Rules.Effect.Hold) }
    }

    @Test
    fun eachAspectIsDecidedByTheLatestRuleAndHeadersAddUpByName() {
        val every = RequestsSpec.EveryTile(Servers.ELEVATION, null)
        val tile = RequestsSpec.Tile(Servers.ELEVATION, key)
        rules.give(every, Rules.Effect.Delay(2000))
        rules.give(every, Rules.Effect.Status(500, null))
        rules.give(tile, Rules.Effect.Header("ETag", "\"v1\""))
        rules.give(tile, Rules.Effect.Header("Cache-Control", "max-age=60"))
        rules.give(tile, Rules.Effect.Header("Cache-Control", "max-age=30"))
        val failing = rules.plan(send(elevationTile), released = false)
        assertEquals(2000, failing.delayMs)
        assertEquals(500, answer(failing).status)
        // Headers go on 200 and 304 answers only.
        assertNull(header(answer(failing), "ETag"))
        rules.give(every, Rules.Effect.Status(200, null))
        val ok = answer(plan(elevationTile))
        assertEquals("\"v1\"", header(ok, "ETag"))
        assertEquals("max-age=30", header(ok, "Cache-Control"))
        // Another tile of the server takes the server's rules, not the tile's.
        val other = answer(plan("https://tiles.mapterhorn.com/12/2138/1445.webp"))
        assertNull(header(other, "ETag"))
        // Zooms select.
        rules.give(RequestsSpec.EveryTile(Servers.MAP, setOf(10, 11)), Rules.Effect.Refuse)
        assertSame(Outcome.NotAccepted, plan("https://tile.opentopomap.org/11/1/1.png").outcome)
        assertEquals(200, answer(plan(mapTile)).status)
    }

    @Test
    fun aHeldRequestIsAnsweredOnReleaseByItsOtherRules() {
        assertFalse(rules.hasHeld(Servers.SEARCH))
        rules.give(RequestsSpec.EverySearch, Rules.Effect.Status(500, null))
        rules.give(RequestsSpec.EverySearch, Rules.Effect.Hold)
        val r = send(search)
        assertSame(Outcome.Held, rules.plan(r, released = false).outcome)
        assertTrue(rules.hasHeld(Servers.SEARCH))
        assertEquals(500, answer(rules.plan(r, released = true)).status)
        rules.give(RequestsSpec.SearchFor("eiger"), Rules.Effect.NetworkError)
        assertTrue(plan(search).outcome is Outcome.NetworkError)
        // Another search is held as before.
        assertSame(Outcome.Held, plan("https://photon.komoot.io/api/?q=other").outcome)
    }

    @Test
    fun step14RemovesTheRulesGivenBeforeForTheRequestsItNames() {
        val every = RequestsSpec.EveryTile(Servers.ELEVATION, null)
        assertThrows(IllegalArgumentException::class.java) { rules.normalAgain(every) }
        rules.give(every, Rules.Effect.Status(500, null))
        rules.give(every, Rules.Effect.Delay(1000))
        rules.normalAgain(RequestsSpec.Tile(Servers.ELEVATION, key))
        val normal = rules.plan(send(elevationTile), released = false)
        assertEquals(200, answer(normal).status)
        assertEquals(0, normal.delayMs)
        assertEquals(500, answer(plan("https://tiles.mapterhorn.com/12/2138/1445.webp")).status)
        // A rule given after it counts.
        rules.give(every, Rules.Effect.Status(503, null))
        assertEquals(503, answer(plan(elevationTile)).status)
        assertThrows(IllegalArgumentException::class.java) { rules.normalAgain(RequestsSpec.EverySearch) }
    }

    @Test
    fun aConditionalRequestThatNamesTheValidatorsGets304() {
        val tile = RequestsSpec.Tile(Servers.ELEVATION, key)
        rules.give(tile, Rules.Effect.Header("ETag", "\"v1\""))
        rules.give(tile, Rules.Effect.Header("Last-Modified", "Sat, 13 Dec 2025 10:00:00 GMT"))
        for (inm in listOf("\"v1\"", "W/\"v1\"", "\"v0\", \"v1\"", "*")) {
            val a = answer(plan(elevationTile, mapOf("If-None-Match" to inm)))
            assertEquals(inm, 304, a.status)
            assertEquals(0, a.body.size)
            assertEquals("\"v1\"", header(a, "ETag"))
        }
        assertEquals(200, answer(plan(elevationTile, mapOf("If-None-Match" to "\"v2\""))).status)
        assertEquals(304, answer(plan(elevationTile, mapOf("if-modified-since" to "Sat, 13 Dec 2025 10:00:00 GMT"))).status)
        assertEquals(304, answer(plan(elevationTile, mapOf("If-Modified-Since" to "Sun, 14 Dec 2025 10:00:00 GMT"))).status)
        assertEquals(200, answer(plan(elevationTile, mapOf("If-Modified-Since" to "Sat, 13 Dec 2025 09:59:59 GMT"))).status)
        // A tile without validators is answered whole.
        assertEquals(200, answer(plan(mapTile, mapOf("If-None-Match" to "*"))).status)
    }

    @Test
    fun aChangedTileHasNewValidatorsAndBytesAndTheSamePixels() {
        val tile = RequestsSpec.Tile(Servers.ELEVATION, key)
        rules.give(tile, Rules.Effect.Header("ETag", "\"v1\""))
        rules.give(tile, Rules.Effect.Header("Last-Modified", "Sun, 21 Dec 2025 11:00:00 GMT"))
        val before = answer(plan(elevationTile))
        world.clock.s.set(world.clock.s.nowMs() + 1500)
        rules.change(Servers.ELEVATION, key)
        val after = answer(plan(elevationTile, mapOf("If-None-Match" to "\"v1\"")))
        assertEquals(200, after.status)
        assertEquals("\"v1.c1\"", header(after, "ETag"))
        val modified = Rules.httpDate(header(after, "Last-Modified")!!)!!
        assertTrue(modified.isAfter(Rules.httpDate("Sun, 21 Dec 2025 11:00:00 GMT")))
        assertFalse(before.body.contentEquals(after.body))
        assertArrayEquals(decoder.decode(before.body), decoder.decode(after.body))
        assertEquals(304, answer(plan(elevationTile, mapOf("If-None-Match" to "\"v1.c1\""))).status)
        // A rule given after the change keeps its value.
        rules.give(tile, Rules.Effect.Header("ETag", "\"v2\""))
        assertEquals("\"v2\"", header(answer(plan(elevationTile)), "ETag"))
        // A tile that a rule answers with 404 is not published and does not change.
        rules.give(RequestsSpec.Tile(Servers.MAP, TileKeyH(13, 4274, 2891)), Rules.Effect.Status(404, null))
        assertThrows(IllegalArgumentException::class.java) { rules.change(Servers.MAP, TileKeyH(13, 4274, 2891)) }
        rules.change(Servers.MAP, TileKeyH(13, 4275, 2891))
    }

    @Test
    fun defectsAreFoundOnlyInTheBody() {
        val every = RequestsSpec.EveryTile(Servers.ELEVATION, null)
        val map = RequestsSpec.EveryTile(Servers.MAP, null)
        rules.give(every, Rules.Effect.Defective(Defect.UnreadableBody))
        rules.give(map, Rules.Effect.Defective(Defect.UndecodableFile))
        val unreadable = answer(plan(elevationTile))
        assertEquals(200, unreadable.status)
        assertEquals("image/webp", header(unreadable, "Content-Type"))
        assertNull(decoder.decodeImage(unreadable.body))
        val png = answer(plan(mapTile))
        assertEquals("image/png", header(png, "Content-Type"))
        assertTrue(Bodies.isPng(png.body))
        assertNull(decoder.decodeImage(png.body))
        rules.give(every, Rules.Effect.Defective(Defect.UndecodableFile))
        val webp = answer(plan(elevationTile))
        assertTrue(Bodies.isWebp(webp.body))
        assertNull(decoder.decodeImage(webp.body))
        rules.give(every, Rules.Effect.Defective(Defect.ImageOfSize(256, 128)))
        val small = decoder.decodeImage(answer(plan(elevationTile)).body)!!
        assertEquals(256, small.width)
        assertEquals(128, small.height)
        assertTrue(small.pixels.all { Terrarium.height(it) == 500.0 })
        for (h in listOf(-1001.0, -1000.0, 15383.5, 15384.0, 0.0)) {
            rules.give(every, Rules.Effect.Defective(Defect.PixelOf(h)))
            val image = decoder.decodeImage(answer(plan(elevationTile)).body)!!
            assertEquals(512, image.width)
            assertEquals(h, Terrarium.height(image.pixels[0]), 0.0)
            assertTrue(image.pixels.drop(1).all { Terrarium.height(it) == 500.0 })
        }
        rules.give(RequestsSpec.EverySearch, Rules.Effect.Defective(Defect.UnreadableBody))
        val page = answer(plan(search))
        assertEquals("application/json", header(page, "Content-Type"))
        assertThrows(org.json.JSONException::class.java) { JSONObject(String(page.body)) }
        assertThrows(IllegalArgumentException::class.java) {
            rules.give(RequestsSpec.EverySearch, Rules.Effect.Defective(Defect.UndecodableFile))
        }
        assertThrows(IllegalArgumentException::class.java) { rules.give(map, Rules.Effect.Defective(Defect.PixelOf(1.0))) }
    }

    @Test
    fun filesOfASizeAreValidImagesOfExactlyThatSize() {
        rules.give(RequestsSpec.Tile(Servers.ELEVATION, key), Rules.Effect.Size(400))
        rules.give(RequestsSpec.EveryTile(Servers.MAP, null), Rules.Effect.Size(1051))
        val webp = answer(plan(elevationTile)).body
        assertEquals(400 * 1024, webp.size)
        assertTrue(decoder.decode(webp)!!.all { Terrarium.height(it) == 500.0 })
        val png = answer(plan(mapTile)).body
        assertEquals(1051 * 1024, png.size)
        val image = decoder.decodeImage(png)!!
        assertEquals(256, image.width)
        assertTrue(image.pixels.all { it == 0xFFFFFFFF.toInt() })
        // A size with a pixel defect pads the defective image.
        rules.give(RequestsSpec.Tile(Servers.ELEVATION, key), Rules.Effect.Defective(Defect.PixelOf(1234.0)))
        val padded = answer(plan(elevationTile)).body
        assertEquals(400 * 1024, padded.size)
        assertEquals(1234.0, Terrarium.height(decoder.decode(padded)!![0]), 0.0)
        assertThrows(IllegalArgumentException::class.java) { rules.give(RequestsSpec.EverySearch, Rules.Effect.Size(10)) }
        assertThrows(IllegalArgumentException::class.java) { rules.give(RequestsSpec.EveryTile(Servers.MAP, null), Rules.Effect.Size(0)) }
        assertTrue(world.takeFaults().isEmpty())
    }

    @Test
    fun aTileLargerThanTheSizeIsAFaultOfTheScenario() {
        rules.give(RequestsSpec.Tile(Servers.ELEVATION, key), Rules.Effect.Size(1))
        // A pixel of another height: three channels of two values, 3 bits a pixel, far more than 1 KiB.
        rules.give(RequestsSpec.Tile(Servers.ELEVATION, key), Rules.Effect.Defective(Defect.PixelOf(1.0)))
        val body = answer(plan(elevationTile)).body
        assertTrue(body.size > 1024)
        assertEquals(1.0, Terrarium.height(decoder.decode(body)!![0]), 0.0)
        val fault = world.takeFaults().single()
        assertTrue(fault, fault.contains("cannot be padded to 1 KiB"))
    }

    @Test
    fun placesAreGeoJsonInTheRowsOrder() {
        val body = Rules.places(
            listOf(
                listOf("osm", "lat", "lon", "name", "key", "value", "city", "state", "countrycode", "extent", "street"),
                listOf("N31664302", "46.5775", "8.0053", "Eiger", "natural", "peak", "", "Bern", "CH", "7.9, 46.6, 8.1, 46.5", "<empty>"),
                listOf("R2", "−41.1", "-72.5", "<blank>", "place", "city", "Osorno", "", "", "", "")
            )
        )
        val features = JSONObject(String(body, Charsets.UTF_8)).getJSONArray("features")
        assertEquals(2, features.length())
        val eiger = features.getJSONObject(0)
        assertEquals("Feature", eiger.getString("type"))
        assertEquals(8.0053, eiger.getJSONObject("geometry").getJSONArray("coordinates").getDouble(0), 0.0)
        assertEquals(46.5775, eiger.getJSONObject("geometry").getJSONArray("coordinates").getDouble(1), 0.0)
        val p = eiger.getJSONObject("properties")
        assertEquals("N", p.getString("osm_type"))
        assertEquals(31664302L, p.getLong("osm_id"))
        assertEquals("Eiger", p.getString("name"))
        assertEquals("natural", p.getString("osm_key"))
        assertEquals("peak", p.getString("osm_value"))
        assertEquals("CH", p.getString("countrycode"))
        assertEquals("", p.getString("street"))
        assertFalse(p.has("city"))
        assertEquals(4, p.getJSONArray("extent").length())
        val osorno = features.getJSONObject(1).getJSONObject("properties")
        assertEquals("  ", osorno.getString("name"))
        assertEquals(-41.1, features.getJSONObject(1).getJSONObject("geometry").getJSONArray("coordinates").getDouble(1), 0.0)
        assertEquals(0, JSONObject(String(Rules.places(listOf(listOf("osm", "lat", "lon"))))).getJSONArray("features").length())
        assertThrows(IllegalArgumentException::class.java) { Rules.places(listOf(listOf("osm", "lon"), listOf("N1", "8"))) }
        assertThrows(IllegalArgumentException::class.java) { Rules.places(listOf(listOf("osm", "lat", "lon"), listOf("X1", "1", "2"))) }
        assertThrows(IllegalArgumentException::class.java) { Rules.places(listOf(listOf("osm", "lat", "lon", "colour"))) }
        assertEquals("\"a\\\"b\\\\c\\u000a\\u2028\"", Rules.string("a\"b\\c\n "))
        rules.give(RequestsSpec.SearchFor("eiger"), Rules.Effect.Places(body))
        val a = answer(plan(search))
        assertEquals("application/json", header(a, "Content-Type"))
        assertEquals("max-age=3600", header(a, "Cache-Control"))
        assertArrayEquals(body, a.body)
        assertThrows(IllegalArgumentException::class.java) {
            rules.give(RequestsSpec.EveryTile(Servers.MAP, null), Rules.Effect.Places(body))
        }
    }

    @Test
    fun theLosslessEncoderWritesAnyPixelsThatThePlatformDecodesExactly() {
        val random = java.util.Random(5)
        val cases = listOf(
            Triple(1, 1, IntArray(1) { 0xFF102030.toInt() }),
            Triple(3, 2, IntArray(6) { if (it % 2 == 0) 0xFF000000.toInt() else 0xFFFFFFFF.toInt() }),
            Triple(5, 7, IntArray(35) { 0xFF000000.toInt() or (it * 7 % 3 shl 16) or (it % 5 shl 8) or (it % 11) }),
            Triple(64, 64, IntArray(64 * 64) { random.nextInt() or 0xFF000000.toInt() }),
            Triple(16, 16, IntArray(256) { (it shl 24) or 0x00FFFFFF }),
            Triple(512, 512, IntArray(512 * 512) { Terrarium.argb(500.0) }.also { it[0] = Terrarium.argb(4807.5) })
        )
        for ((w, h, pixels) in cases) {
            val image = decoder.decodeImage(Lossless.encode(w, h, pixels))
            assertNotNull("${w}x$h", image)
            assertEquals(w, image!!.width)
            assertEquals(h, image.height)
            assertArrayEquals("${w}x$h", pixels, image.pixels)
        }
    }

    @Test
    fun paddingAndTheChangesMarkKeepEveryFormatDecodable() {
        val png = Png.uniform(256, 256, 0x123456)
        val webp = WebpWriter.uniform(512, 512, Terrarium.argb(700.0))
        for (body in listOf(png, webp, Lossless.encode(2, 2, intArrayOf(1, 2, 3, 4).map { it or 0x7F000000 }.toIntArray()))) {
            val marked = Bodies.withChunk(body, Bodies.CHANGE, "changes 3".toByteArray())
            assertNotEquals(body.size, marked.size)
            assertArrayEquals(decoder.decode(body), decoder.decode(marked))
            for (size in listOf(body.size + 40L, 4096L, 10_000L)) {
                // Every size here is even, as every WebP is: the padding chunk fits.
                val padded = Bodies.padTo(body, size)
                assertEquals(size, padded!!.size.toLong())
                assertArrayEquals(decoder.decode(body), decoder.decode(padded))
            }
            assertNull(Bodies.padTo(body, body.size - 1L))
        }
    }

    @Test
    fun paddingToALargeSizeMakesNoArrayButTheResult() {
        // Step 37 pads tiles to 90 and 120 MiB in the emulator's process, whose heap is 192 MiB: the
        // padded file is the file with a chunk of zeros, byte for byte (decodable, as the test above
        // shows), and the only large array made.
        val threads = java.lang.management.ManagementFactory.getThreadMXBean() as com.sun.management.ThreadMXBean
        for (body in listOf(Png.uniform(256, 256, 0x123456), WebpWriter.uniform(512, 512, Terrarium.argb(700.0)))) {
            val empty = Bodies.withChunk(body, "SUNP", ByteArray(0))
            val expected = Bodies.withChunk(body, "SUNP", ByteArray(10_000 - empty.size))
            assertArrayEquals(expected, Bodies.padTo(body, 10_000L))
            val size = 64L * 1024 * 1024
            val before = threads.getThreadAllocatedBytes(Thread.currentThread().id)
            val padded = Bodies.padTo(body, size)!!
            val allocated = threads.getThreadAllocatedBytes(Thread.currentThread().id) - before
            assertEquals(size, padded.size.toLong())
            assertTrue("$allocated bytes allocated", allocated < size + 1024 * 1024)
        }
    }

    @Test
    fun theRulesComeBackAfterARestartInTheirOrderAndAnyOtherRuleIsNotCarried() {
        val tile = RequestsSpec.Tile(Servers.MAP, TileKeyH(13, 4274, 2891))
        rules.give(RequestsSpec.EveryTile(Servers.MAP, null), Rules.Effect.Hold)
        assertEquals(Outcome.Held, plan(mapTile).outcome)
        rules.normalAgain(RequestsSpec.EveryTile(Servers.MAP, null))
        rules.give(RequestsSpec.EveryTile(Servers.ELEVATION, setOf(12, 14)), Rules.Effect.Hold)
        rules.give(tile, Rules.Effect.Status(500, null))

        val next = World(world.scenario)
        next.rules.resume(JsonObject.of(Json.parse(Json.write(rules.carry())), "carried"))
        assertEquals(rules.all().map { it.requests to it.effect }, next.rules.all().map { it.requests to it.effect })
        assertTrue(next.rules.hasHeld(Servers.MAP))
        assertFalse(next.rules.hasHeld(Servers.ELEVATION))
        assertEquals(500, answer(next.rules.plan(send(mapTile), released = false)).status)
        next.rules.normalAgain(tile)
        assertEquals(200, answer(next.rules.plan(send(mapTile), released = false)).status)

        rules.give(tile, Rules.Effect.Delay(100))
        assertEquals("a rule of Delay", assertThrows(IllegalStateException::class.java) { rules.carry() }.message)
    }
}
