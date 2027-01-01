package com.sunshine.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import com.sunshine.app.Phone.Companion.report
import com.sunshine.app.Phone.Companion.waitFor
import com.sunshine.app.Phone.Companion.waitUntil
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/** The height at the crosshair on a phone. */
@RunWith(AndroidJUnit4::class)
class HeightTest : PhoneTest() {
    private fun height(): Int = waitFor("a height") { Regex("Altitude (\\d+) m").matchEntire(phone.altitude) }.groupValues[1].toInt()

    /** INV-2: with the code of the app, in the phone's own web view. */
    @Test
    fun theApprovedCases() {
        launch()
        val results = resultsOf("cases.html")
        report("CASES ${results.values.groupingBy { it }.eachCount()}")
        assertEquals(emptyMap<String, String>(), results.filterValues { it != "pass" })
        assertEquals(98, results.size)
    }

    @Test
    fun aScreenReaderHearsTheHeightAndTheSlope() {
        launch()
        phone.startScreenReader()
        waitUntil("the height") { phone.hears("Altitude 1446 m") }
        // The tile of the first view is level.
        waitUntil("the slope") { phone.hears("Slope 0°") }
    }

    /** E08-REQ-07: one `unknown` for both is enough for the eye. */
    @Test
    fun aScreenReaderHearsThatHeightAndSlopeAreUnknown() {
        TileServer.rule("path" to "webp$", "status" to 500)
        launch()
        phone.startScreenReader()
        waitUntil("the height") { phone.hears("Altitude unknown") }
        waitUntil("the slope") { phone.hears("Slope unknown") }
    }

    /** E01-REQ-16, at the points of `ref-31` to `ref-33`. */
    @Test
    fun theHeightsOfThreeSummits() {
        launch()
        for ((summit, heights) in
            listOf(
                (46.53679 to 7.96258) to 4148..4159,
                (46.57755 to 8.00522) to 3957..3968,
                (46.53729 to 8.12618) to 4263..4274,
            )) {
            phone.goTo(summit.first, summit.second)
            assertNear(summit.first, phone.latitude, 0.0001)
            assertNear(summit.second, phone.longitude, 0.0001)
            val height = height()
            assertTrue("$height", height in heights)
            phone.picture("summit-$height")
            phone.load(MainActivity.PAGE)
            waitUntil("the first view") { phone.coordinates == ALPS }
        }
    }

    /** E01-REQ-19, E08-REQ-04 */
    @Test
    fun aTileThatIsNotPublishedIsTheOpenSea() {
        TileServer.rule("path" to "webp$", "status" to 404)
        launch()
        waitUntil("the sea") { phone.altitude == "Altitude 0 m" }
        assertEquals("Slope 0°", phone.text(".slope"))
    }

    /** E01-REQ-18, NETW-6, NETW-8 */
    @Test
    fun aServerThatNeverAnswersMakesTheHeightUnknown() {
        TileServer.rule("path" to "webp$", "delay" to -1)
        // The request can't be older than this. A slow phone notices it seconds later.
        val before = System.currentTimeMillis()
        launch()
        waitUntil("the request") { TileServer.elevationLog().isNotEmpty() }
        Thread.sleep(before + 17_000 - System.currentTimeMillis())
        assertEquals("Altitude …", phone.altitude)
        waitUntil("the end of the request", 15) { phone.altitude == "Altitude unknown" }
        Thread.sleep(3000)
        // The horizon needs this tile, too.
        val all = TileServer.elevationLog()
        val log = all.filter { it.path == all.first().path }
        assertEquals(1, log.size)
        assertNear(20_000.0, (log[0].end!! - log[0].start).toDouble(), 1500.0)
    }

    /** E01-REQ-12, NETW-3 */
    @Test
    fun quickPanningAsksOnlyForTheTilesThatTheCrosshairStaysIn() {
        launchMap()
        phone.startScreenReader()
        repeat(2) { phone.pick("Zoom in"); phone.rest() }
        tilesArrive()
        TileServer.reset()
        TileServer.rule("path" to "webp$", "delay" to 250)
        val end = System.currentTimeMillis() + 30_000
        val y = phone.freeMap
        while (System.currentTimeMillis() < end) phone.fingers({ 340 - 300 * it to y - 200 * it }, ms = 120)
        val log = TileServer.elevationLog()
        val now = System.currentTimeMillis()
        val together = log.maxOf { one -> log.count { it.start <= one.start && (it.end ?: now) > one.start } }
        report("PANNING ${log.size} elevation tiles, at most $together at once")
        assertTrue("$together", together <= 5)
        assertTrue("${log.size}", log.size > 5)
        // The way leads ever further to the south-east, so that every tile is needed once. When a slow phone lets the map
        // rest between two fingers, the horizon asks as well, and the next finger drops its requests. An answer that the
        // server has just sent can be lost with them.
        val again =
            log.filter { it.end == null || it.status != null }.groupBy { it.path }.mapValues { (_, all) ->
                all.zipWithNext().filter { (one, next) -> one.end == null || next.start - one.end > 100 }
                    .map { (one, next) -> "${one.start} to ${one.end}, again at ${next.start}" }
            }.filterValues { it.isNotEmpty() }
        assertEquals(emptyMap<String, List<String>>(), again)
    }

    /** E01-REQ-26, NETW-9 */
    @Test
    fun aPauseOfTheElevationServerHoldsBackItsTilesAlone() {
        TileServer.rule("path" to "webp$", "status" to 503, "retryAfter" to "10")
        launchMap()
        waitUntil("the height is unknown") { phone.altitude == "Altitude unknown" }
        TileServer.rule("status" to 200)
        val maps = TileServer.log().size
        val y = phone.freeMap
        phone.fingers({ 340 - 300 * it to y })
        phone.rest()
        // A wait for the server's pause is no failure.
        assertEquals("Altitude …", phone.altitude)
        waitUntil("new map tiles") { TileServer.log().size > maps }
        assertEquals(1, TileServer.elevationLog().size)
        height()
        val log = TileServer.elevationLog()
        assertTrue("${log[1].start - log[0].start}", log[1].start - log[0].start >= 9900)
    }
}
