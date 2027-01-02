package com.sunshine.app

import android.app.UiAutomation
import android.webkit.WebView
import androidx.lifecycle.Lifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.sunshine.app.Phone.Companion.report
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitUntil
import java.net.InetAddress
import java.net.ServerSocket
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import kotlin.math.abs
import okhttp3.Request
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

/** The app on a phone whose web view is new enough. */
@RunWith(AndroidJUnit4::class)
class MapTest : PhoneTest() {
    /** The colours of the tiles of zoom 11 at places of the window, with the Alps overview under the crosshair. */
    private fun assertAlpsOverview(name: String, crosshair: Double) {
        assertNear(phone.width / 2, phone.box(".crosshair", "left") + 12, 0.6)
        assertNear(crosshair, phone.box(".crosshair", "top") + 12, 0.6)
        val width = phone.width
        // Clear of the panel, and of the line to the sun at every time of the day.
        val places = listOf(width / 2 - 16 to crosshair - 16, 60.0 to crosshair + 60, width - 60 to crosshair + 60)
        val expected = places.map { (x, y) ->
            // 46.8182° N, 8.2275° E is at x 1070.8053, y 721.8492 in the tiles of zoom 11 of 256 pt.
            val column = Math.floor(1070.8053 + (x - width / 2) / 256).toInt()
            val row = Math.floor(721.8492 + (y - crosshair) / 256).toInt()
            TileServer.colour(11, column, row)
        }
        // The last tile has left the server, and a slow phone can still be drawing it.
        waitUntil("$name: the colours $expected at $places", 10) {
            val picture = phone.picture(name)
            places.map { (x, y) -> phone.colourAt(picture, x, y) } == expected
        }
    }

    @Test
    fun startsWithTheAlpsOverviewUprightAndOnItsSide() {
        launchMap()
        report("WEB VIEW ${WebView.getCurrentWebViewPackage()?.versionName}, ${phone.page("navigator.userAgent")}")
        assertEquals(setOf(11), TileServer.log().map { it.zoom }.toSet())
        assertAlpsOverview("upright", phone.height * 0.41)

        phone.page("window.before = 'the same page'")
        Phone.turn(UiAutomation.ROTATION_FREEZE_90)
        waitUntil("the phone on its side") { phone.width > phone.height }
        Thread.sleep(1000)
        tilesArrive()
        assertEquals(ALPS, phone.coordinates)
        assertAlpsOverview("side", 112.0)
        assertEquals("the same page", phone.page("window.before"))
        // Android 15 opens an app on its side again when it was closed on its side.
        Phone.turn(UiAutomation.ROTATION_FREEZE_0)
        waitUntil("the phone upright again") { phone.width < phone.height }
    }

    @Test
    fun theCoordinatesAreClearOfTheSystemsBars() {
        launchMap()
        assumeTrue("The phone has a status bar", phone.statusBar >= 20)
        assertTrue(phone.box(".pill", "top") >= phone.statusBar)
    }

    @Test
    fun theMapFollowsTheFingers() {
        launchMap()
        val y = phone.freeMap
        // 100 pt are 0.0687° of longitude at zoom 10.
        phone.fingers({ 250 - 100 * it to y })
        phone.rest()
        assertNear(8.2275 + 0.0687, phone.longitude, 0.0008)
        assertNear(46.8182, phone.latitude, 0.0006)

        // A pinch about the crosshair to twice the distance is one level.
        val (x0, y0) = phone.width / 2 to phone.height * 0.41
        val before = phone.longitude
        phone.fingers({ x0 - 40 - 40 * it to y0 }, { x0 + 40 + 40 * it to y0 })
        phone.rest()
        assertNear(before, phone.longitude, 0.0008)
        assertNear(11.0, phone.zoom(), 0.06)

        // Two fingers that turn by a quarter, and then two that go up: north stays up, the map stays flat.
        val turn = { t: Double -> Math.PI / 2 * t }
        phone.fingers(
            { x0 - 80 * Math.cos(turn(it)) to y0 - 80 * Math.sin(turn(it)) },
            { x0 + 80 * Math.cos(turn(it)) to y0 + 80 * Math.sin(turn(it)) },
        )
        phone.rest()
        assertNear(before, phone.longitude, 0.0008)
        val latitude = phone.latitude
        assertNear(11.0, phone.zoom(), 0.06)
        assertNear(latitude, phone.latitude, 0.0006)
    }

    @Test
    fun tapAndDoubleTap() {
        launchMap()
        val (x0, y0) = phone.width / 2 to phone.height * 0.41
        phone.tap(x0 + 100, y0)
        phone.rest()
        assertNear(8.2275 + 0.0687, phone.longitude, 0.0008)

        // The point 100 pt to the left stays where it is while the scale doubles.
        phone.doubleTap(x0 - 100, y0)
        phone.rest()
        assertNear(8.2275 + 0.0687 / 2, phone.longitude, 0.0008)
        assertNear(11.0, phone.zoom(), 0.06)
    }

    @Test
    fun eachZoomGetsItsTiles() {
        launchMap()
        phone.startScreenReader()
        val (x0, y0) = phone.width / 2 to phone.height * 0.41
        // From zoom 10 to 9.4: tiles of zoom 10. Then to 9.5: tiles of zoom 11 (EARTH-4).
        for ((levels, tiles) in listOf(-0.6 to 10, 0.12 to 11)) {
            TileServer.reset()
            val to = 80 * Math.pow(2.0, levels)
            phone.fingers({ x0 - 80 + (80 - to) * it to y0 }, { x0 + 80 - (80 - to) * it to y0 }, ms = 600)
            phone.rest()
            if (TileServer.log().isEmpty()) phone.fingers({ 330 - 300 * it to y0 })
            tilesArrive()
            assertEquals("after $levels levels", tiles, TileServer.log().last().zoom)
        }
        repeat(9) { phone.pick("Zoom in"); Thread.sleep(400) }
        tilesArrive()
        assertEquals(17, TileServer.log().maxOf { it.zoom })
        assertNear(17.0, phone.zoom(), 0.3)
    }

    @Test
    fun aScreenReaderCanZoom() {
        launchMap()
        phone.startScreenReader()
        phone.pick("Zoom in")
        phone.rest()
        assertNear(11.0, phone.zoom(), 0.06)
        phone.pick("Zoom out")
        phone.rest()
        assertNear(10.0, phone.zoom(), 0.06)
    }

    @Test
    fun theLongestPauseCountsWithoutTheBackground() {
        keepSettings("timings" to true)
        launchMap()
        sunIsThere()
        val x = phone.box(".pause", "left") + phone.box(".pause", "width") / 2
        val y = phone.box(".pause", "top") + phone.box(".pause", "height") / 2
        // A simulated phone stands still now and then.
        waitUntil("a second without a pause", 20) {
            phone.tap(x, y)
            phone.rest()
            phone.longestPause < 250
        }
        assertEquals(ALPS, phone.coordinates)
        phone.page("{ const end = performance.now() + 600; while (performance.now() < end); }")
        phone.rest()
        val pause = phone.longestPause
        // The first of its frames may already be under way when the page stops.
        assertTrue("$pause", pause in 560..900)

        phone.page("window.before = 'the same page'")
        shell("input keyevent KEYCODE_HOME")
        waitForState(Lifecycle.State.CREATED)
        Thread.sleep(60_000)
        shell("am start -n com.sunshine.app/.MainActivity --activity-single-top")
        waitForState(Lifecycle.State.RESUMED)
        phone.rest()
        assertEquals("the same page", phone.page("window.before"))
        assertEquals(pause, phone.longestPause)
    }

    @Test
    fun theLargestTextCanBeReadInFull() {
        launchMap()
        val size = (phone.page("parseFloat(getComputedStyle(document.querySelector('.pill')).fontSize)") as Number).toDouble()
        shell("settings put system font_scale 2.0")
        waitUntil("the larger text") {
            val now = phone.page("parseFloat(getComputedStyle(document.querySelector('.pill')).fontSize)") as Number
            abs(now.toDouble() - 2 * size) < 0.1
        }
        phone.rest()
        phone.picture("largest-text")
        for (text in listOf(".pill", ".information", ".crosshair-label")) {
            assertTrue(text, phone.box(text, "left") >= 0 && phone.box(text, "right") <= phone.width)
            val inside =
                "{ const box = document.querySelector('$text').getBoundingClientRect(); const range = document.createRange(); " +
                    "range.selectNodeContents(document.querySelector('$text')); const written = range.getBoundingClientRect(); " +
                    "written.left > box.left - 1 && written.right < box.right + 1 && " +
                    "written.top > box.top - 1 && written.bottom < box.bottom + 1 }"
            assertEquals(text, true, phone.page(inside))
        }
        assertTrue(phone.box(".information", "top") >= phone.box(".pill", "bottom"))
        assertTrue(phone.box(".crosshair-label", "top") >= phone.box(".information", "bottom"))

        phone.tapOn(".information")
        waitUntil("the card") { phone.page("document.querySelector('.card') !== null") == true }
        phone.rest()
        phone.picture("largest-text-card")
        assertTrue(phone.box(".card", "top") >= phone.box(".information", "bottom"))
        assertTrue(phone.box(".card", "right") <= phone.width && phone.box(".card", "bottom") <= phone.height)
        val isApart = phone.box(".card", "bottom") <= phone.box(".crosshair-label", "top") || phone.box(".card", "top") >= phone.box(".crosshair-label", "bottom")
        assertTrue("The card leaves the height free", isApart)
        // The last line comes into view when the card scrolls.
        phone.page("document.querySelector('.sources').scrollTo(0, 10000)")
        assertTrue(phone.box(".card p:last-child", "bottom") <= phone.box(".card", "bottom"))
    }

    @Test
    fun quickPanningStaysWithinTheLimits() {
        TileServer.rule("delay" to 400)
        launch()
        val end = System.currentTimeMillis() + 30_000
        val y = phone.freeMap
        while (System.currentTimeMillis() < end) phone.fingers({ 340 - 300 * it to y - 200 * it }, ms = 120)
        val log = TileServer.log()
        val together = TileServer.mostAtOnce(log)
        report("PANNING ${log.size} requests, at most $together at once")
        assertTrue("$together", together <= 20)
        assertTrue("${log.size}", log.size > 100)
    }

    @Test
    fun aTileThatLeftTheViewWhileItWaitedIsNeverRequested() {
        launchMap()
        TileServer.reset()
        TileServer.rule("status" to 503, "retryAfter" to "5")
        val y = phone.freeMap
        phone.fingers({ 340 - 300 * it to y }, ms = 100)
        waitUntil("the 503") { TileServer.log().any { it.end != null } }
        TileServer.rule("status" to 200)
        // During the pause the map goes on: the tiles on its way begin to wait and leave the view again.
        repeat(5) { phone.fingers({ 340 - 300 * it to y }, ms = 100) }
        val pause = TileServer.log().first().start + 4900
        waitUntil("the end of the pause") { TileServer.log().any { it.start > pause } }
        tilesArrive()
        val late = TileServer.log().filter { it.start > pause }.map { it.column }
        val centre = (phone.longitude + 180) / 360 * 2048
        val half = phone.width / 2 / 256
        assertEquals((centre - half).toInt()..(centre + half).toInt(), late.min()..late.max())
    }

    @Test
    fun onlyItsServersAreAskedAndTheAppSaysWhoItIs() {
        // The addresses that the app is connected to; the shell may see them.
        val uid = InstrumentationRegistry.getInstrumentation().targetContext.applicationInfo.uid.toString()
        val asked = mutableSetOf<String>()
        fun look() {
            for (file in listOf("tcp", "tcp6", "udp", "udp6")) {
                for (line in shell("cat /proc/net/$file").lines().drop(1)) {
                    val words = line.trim().split(Regex(" +"))
                    if (words.size > 7 && words[7] == uid && !words[2].endsWith(":0000")) asked += words[2].takeLast(13)
                }
            }
        }
        TileServer.rule("delay" to 300)
        launch()
        repeat(20) {
            phone.fingers({ 300 - 200 * it to phone.freeMap }, ms = 100)
            look()
        }
        // The web view could ask its maker how to fill in the form of the search.
        phone.tapOn(".open-search")
        waitUntil("the search", 10) { phone.page("document.activeElement.type") == "search" }
        shell("input text lau")
        waitUntil("a place", 20) { phone.page("document.querySelector('.search .row') !== null") == true }
        phone.tapOn(".search .row")
        look()
        // 127.0.0.1:8123, backwards and in hexadecimal digits.
        assertEquals(setOf("0100007F:1FBB"), asked)
        assertEquals(
            setOf("Sunshine/${BuildConfig.VERSION_NAME} (Android; com.sunshine.app; sunshine@pestalozzi.dev)"),
            TileServer.everything().map { it.userAgent }.toSet(),
        )
        assertTrue(TileServer.elevationLog().isNotEmpty())

        // The page itself reaches no server.
        phone.page("fetch('${BuildConfig.MAP_SERVER}/10/1/1.png', { mode: 'no-cors' }).then(() => window.result = 'reached', () => window.result = 'refused')")
        waitUntil("the answer") { phone.page("window.result") != null }
        assertEquals("refused", phone.page("window.result"))
        assertFalse(TileServer.log().any { it.path == "/10/1/1.png" })
    }

    @Test
    fun aTileThatFailsIsAskedForAgainEverLater() {
        TileServer.rule("path" to "^/11/1070/721", "status" to 503, "retryAfter" to "0")
        launch()
        fun failing() = TileServer.log().filter { it.path == "/11/1070/721.png" }
        waitUntil("four requests") { failing().size == 4 }
        val waits = failing().zipWithNext { a, b -> b.start - a.start }
        report("WAITS $waits")
        // A slow phone can only make them longer.
        assertTrue("$waits", waits[0] >= 1000 && waits[1] >= 2000 && waits[2] >= 4000)
    }

    @Test
    fun nothingIsSentWhileTheServerAsksForAPause() {
        launchMap()
        TileServer.rule("status" to 503, "retryAfter" to "5")
        val far = TileServer.log().size
        val y = phone.freeMap
        phone.fingers({ 340 - 300 * it to y }, ms = 100)
        waitUntil("the 503") { TileServer.log().size > far }
        val asked = TileServer.log()[far].start
        TileServer.rule("status" to 200)
        repeat(8) { phone.fingers({ 340 - 300 * it to y }, ms = 100) }
        waitUntil("the end of the pause") { TileServer.log().any { it.start > asked + 4900 } }
        // What was already on its way when the answer came doesn't count.
        val during = TileServer.log().filter { it.start > asked + 500 && it.start < asked + 4900 }
        assertEquals(emptyList<String>(), during.map { it.path })
    }

    /** STATE-2: what the gate says reaches the page. */
    @Test
    fun theAppSaysWhenItsLimitsSlowItDown() {
        launchMap()
        lateinit var gate: Gate
        onMain { gate = Sunshine.of(InstrumentationRegistry.getInstrumentation().targetContext).swisstopo }
        val count = Server.SWISSTOPO.limits.rate!!.count
        val answers = CountDownLatch(count)
        // On the phone itself, so that the whole rate is used up long before its minute is over.
        ServerSocket(0, 50, InetAddress.getByName("127.0.0.1")).use { server ->
            thread {
                repeat(count) {
                    server.accept().use { socket ->
                        val lines = socket.getInputStream().bufferedReader()
                        while (!lines.readLine().isNullOrEmpty()) continue
                        socket.getOutputStream().write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
                    }
                }
            }
            val message = { Request.Builder().url("http://127.0.0.1:${server.localPort}/") }
            repeat(count) { gate.ask { it.send(message()) { answers.countDown() } } }
            assertTrue("${answers.count} left", answers.await(40, TimeUnit.SECONDS))
            assertEquals(null, phone.text(".notice"))
            val held = gate.ask { it.send(message()) {} }
            waitUntil("the notice", 10) { phone.text(".notice") == "Loading slowed to spare the free map servers." }
            held.drop()
            waitUntil("its end", 5) { phone.text(".notice") == null }
        }
    }

    /** AD-3 */
    @Test
    fun theShellKeepsTheContractOfThePort() {
        launch()
        val results = resultsOf("index.html")
        report("CONTRACT $results")
        assertTrue(results.size >= 7)
        for ((check, result) in results) assertEquals(check, "pass", result)
    }
}
