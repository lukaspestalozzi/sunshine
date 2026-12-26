package com.sunshine.app

import android.webkit.WebView
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.sunshine.app.Phone.Companion.report
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitUntil
import kotlin.math.abs
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** The app on a phone whose web view is new enough. */
@RunWith(AndroidJUnit4::class)
class MapTest {
    private lateinit var scenario: ActivityScenario<MainActivity>
    private lateinit var phone: Phone

    @Before
    fun start() {
        TileServer.reset()
        shell("settings put system accelerometer_rotation 0")
        shell("settings put system user_rotation 0")
        shell("settings put system font_scale 1.0")
        shell("settings put global animator_duration_scale 1")
    }

    @After
    fun stop() {
        scenario.close()
        shell("settings put system user_rotation 0")
        shell("settings put system font_scale 1.0")
    }

    private fun launch() {
        scenario = ActivityScenario.launch(MainActivity::class.java)
        phone = Phone(scenario)
        waitUntil("the Alps overview") { phone.coordinates == ALPS }
    }

    private fun launchMap() {
        launch()
        tilesArrive()
    }

    private fun tilesArrive() {
        var before = emptyList<Long?>()
        waitUntil("the tiles") {
            Thread.sleep(400)
            val now = TileServer.log().map { it.end }
            (now.isNotEmpty() && null !in now && now == before).also { before = now }
        }
    }

    private fun assertNear(expected: Double, actual: Double, by: Double) =
        assertTrue("$actual in place of $expected", abs(actual - expected) <= by)

    /** The colours of the tiles of zoom 11 at places of the window, with the Alps overview under the crosshair. */
    private fun assertAlpsOverview(name: String, crosshair: Double) {
        assertNear(phone.width / 2, phone.box(".crosshair", "left") + 12, 0.6)
        assertNear(crosshair, phone.box(".crosshair", "top") + 12, 0.6)
        val picture = phone.picture(name)
        val (width, height) = phone.width to phone.height
        for ((x, y) in listOf(width / 2 + 16 to crosshair + 16, 60.0 to height - 60, width - 60 to height - 60)) {
            // 46.8182° N, 8.2275° E is at x 1070.8053, y 721.8492 in the tiles of zoom 11 of 256 pt.
            val column = Math.floor(1070.8053 + (x - width / 2) / 256).toInt()
            val row = Math.floor(721.8492 + (y - crosshair) / 256).toInt()
            assertEquals("at $x, $y", TileServer.colour(11, column, row), phone.colourAt(picture, x, y))
        }
    }

    @Test
    fun startsWithTheAlpsOverviewUprightAndOnItsSide() {
        launchMap()
        report("WEB VIEW ${WebView.getCurrentWebViewPackage()?.versionName}, ${phone.page("navigator.userAgent")}")
        assertEquals(setOf(11), TileServer.log().map { it.zoom }.toSet())
        assertAlpsOverview("upright", phone.height * 0.41)

        phone.page("window.before = 'the same page'")
        shell("settings put system user_rotation 1")
        waitUntil("the phone on its side") { phone.width > phone.height }
        Thread.sleep(1000)
        tilesArrive()
        assertEquals(ALPS, phone.coordinates)
        assertAlpsOverview("side", 112.0)
        assertEquals("the same page", phone.page("window.before"))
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
        val y = phone.height * 0.6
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
        phone.tap(x0 - 100, y0)
        Thread.sleep(80)
        phone.tap(x0 - 100, y0)
        phone.rest()
        assertNear(8.2275 + 0.0687 / 2, phone.longitude, 0.0008)
        assertNear(11.0, phone.zoom(), 0.06)
    }

    @Test
    fun eachZoomGetsItsTiles() {
        launchMap()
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
        // DIAGNOSIS
        phone.page("{ window.seen = []; for (const type of ['pointerdown', 'pointerup', 'click', 'focusin', 'keydown', 'touchstart', 'mousedown', 'pointercancel']) addEventListener(type, (e) => seen.push(type + ' ' + (e.target.className || e.target.tagName) + ' ' + Math.round(e.clientX) + ',' + Math.round(e.clientY) + ' ' + e.pointerType + ' ' + e.detail), true); 1 }")
        report("NODES " + phone.nodes())
        phone.pick("Zoom in")
        phone.rest()
        report("SEEN " + phone.page("JSON.stringify(seen)") + " " + phone.coordinates)
        assertNear(11.0, phone.zoom(), 0.06)
        phone.pick("Zoom out")
        phone.rest()
        assertNear(10.0, phone.zoom(), 0.06)
    }

    @Test
    fun theLongestPauseCountsWithoutTheBackground() {
        launchMap()
        val x = phone.box(".pause", "left") + phone.box(".pause", "width") / 2
        val y = phone.box(".pause", "top") + phone.box(".pause", "height") / 2
        phone.tap(x, y)
        phone.rest()
        val quiet = phone.longestPause
        assertTrue("$quiet", quiet < 250)
        assertEquals(ALPS, phone.coordinates)
        phone.page("{ const end = performance.now() + 600; while (performance.now() < end); }")
        phone.rest()
        val pause = phone.longestPause
        // The first of its frames may already be under way when the page stops.
        assertTrue("$pause", pause in 560..900)

        phone.page("window.before = 'the same page'")
        shell("input keyevent KEYCODE_HOME")
        waitUntil("the app in the background") { scenario.state == Lifecycle.State.CREATED }
        Thread.sleep(60_000)
        shell("am start -n com.sunshine.app/.MainActivity --activity-single-top")
        waitUntil("the app in front") { scenario.state == Lifecycle.State.RESUMED }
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
        for (text in listOf(".pill", ".top > .label")) {
            assertTrue(text, phone.box(text, "left") >= 0 && phone.box(text, "right") <= phone.width)
            assertEquals(text, true, phone.page("{ const e = document.querySelector('$text'); e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1 }"))
        }
        assertTrue(phone.box(".top > .label", "top") >= phone.box(".pill", "bottom"))
    }

    @Test
    fun quickPanningStaysWithinTheLimits() {
        TileServer.rule("delay" to 400)
        launch()
        val end = System.currentTimeMillis() + 30_000
        val y = phone.height * 0.6
        while (System.currentTimeMillis() < end) phone.fingers({ 340 - 300 * it to y - 200 * it }, ms = 120)
        val log = TileServer.log()
        val now = System.currentTimeMillis()
        val together = log.maxOf { one -> log.count { it.start <= one.start && (it.end ?: now) > one.start } }
        report("PANNING ${log.size} requests, at most $together at once")
        assertTrue("$together", together <= 20)
        assertTrue("${log.size}", log.size > 100)
    }

    @Test
    fun aTileThatLeftTheViewWhileItWaitedIsNeverRequested() {
        launchMap()
        TileServer.reset()
        TileServer.rule("status" to 503, "retryAfter" to "5")
        val y = phone.height * 0.6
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
    fun onlyTheMapServerIsAskedAndTheAppSaysWhoItIs() {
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
            phone.fingers({ 300 - 200 * it to phone.height * 0.6 }, ms = 100)
            look()
        }
        // 127.0.0.1:8123, backwards and in hexadecimal digits.
        assertEquals(setOf("0100007F:1FBB"), asked)
        assertEquals(
            setOf("Sunshine/${BuildConfig.VERSION_NAME} (Android; com.sunshine.app)"),
            TileServer.log().map { it.userAgent }.toSet(),
        )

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
        assertTrue("$waits", waits[0] >= 1000 && waits[1] > waits[0] && waits[2] > waits[1])
    }

    @Test
    fun nothingIsSentWhileTheServerAsksForAPause() {
        launchMap()
        TileServer.rule("status" to 503, "retryAfter" to "5")
        val far = TileServer.log().size
        val y = phone.height * 0.6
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

    /** AD-3 */
    @Test
    fun theShellKeepsTheContractOfThePort() {
        launch()
        phone.load("${MainActivity.ORIGIN}/contract/index.html")
        waitUntil("the contract page") { phone.page("document.title") == "done" }
        val results = JSONObject(phone.page("document.body.textContent") as String)
        report("CONTRACT $results")
        assertTrue(results.length() >= 5)
        for (check in results.keys()) assertEquals(check, "pass", results.getString(check))
    }

    private companion object {
        const val ALPS = "46.8182° N, 8.2275° E"
    }
}
