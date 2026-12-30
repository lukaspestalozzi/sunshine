package com.sunshine.app

import android.app.UiAutomation
import android.graphics.Bitmap
import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.webkit.WebViewCompat
import com.sunshine.app.Phone.Companion.report
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitUntil
import kotlin.math.abs
import kotlin.math.roundToInt
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/** `Sun and shade` over the map of a phone. That each cell is right, the approved cases check (`HeightTest`). */
@RunWith(AndroidJUnit4::class)
class OverlayTest : PhoneTest() {
    private val isOn: Boolean
        get() = phone.page("document.querySelector('.overlay-switch').ariaChecked") == "true"

    /** Whether the overlay of the selected time covers the map. */
    private val isComplete: Boolean
        get() = isOn && phone.page("document.querySelector('.overlay-switch').dataset.computing") == "false"

    private fun overlayIsThere(seconds: Int = 90) = waitUntil("the overlay", seconds) { isComplete }

    /** How many steps of the day are ready, and of how many. */
    private val steps: Pair<Int, Int>
        get() = phone.debugValue("Steps ready")!!.split(" of ").map(String::toInt).let { (ready, all) -> ready to all }

    private fun dayIsReady() = waitUntil("the whole day", 220) { steps.run { first == second } }

    /** The colour at a place that is given from the crosshair. */
    private fun at(picture: Bitmap, dx: Double, dy: Double): List<Int> {
        fun middle(side: String, length: String) = phone.box(".crosshair", side) + phone.box(".crosshair", length) / 2
        return phone.colourAt(picture, middle("left", "width") + dx, middle("top", "height") + dy)
    }

    private fun assertColour(what: String, expected: List<Int>, actual: List<Int>) =
        assertTrue("$what: $actual in place of $expected", expected.zip(actual).all { (a, b) -> abs(a - b) <= 4 })

    /** LOOK-1: shade at 60 % over a colour of the map. */
    private fun shaded(colour: List<Int>) = colour.zip(listOf(0x3a, 0x64, 0x96)) { map, shade -> (0.4 * map + 0.6 * shade).roundToInt() }

    @After
    fun reconnect() = Phone.connect()

    /** E04-REQ-01, E04-REQ-03, E04-REQ-05, E04-REQ-08, on `ref-58-overlay` */
    @Test
    fun theShadeLiesOnTheMapAndTheSwitchStaysAsItWasLeft() {
        launchAtInterlaken(12)
        choose(2025, 12, 21)
        choose(15, 0)
        tilesArrive()
        phone.rest()
        assertEquals(false, isOn)
        val before = phone.picture()
        phone.tapOn(".overlay-switch")
        overlayIsThere()
        // The sun of the switch rises.
        phone.rest()
        val after = phone.picture("overlay")
        val (shade, sun) = (0.0 to 55.0) to listOf(45.0 to 20.0, 45.0 to 50.0, 110.0 to 50.0)
        shade.let { (x, y) -> assertColour("shade", shaded(at(before, x, y)), at(after, x, y)) }
        for ((x, y) in sun) assertColour("sun at $x, $y", at(before, x, y), at(after, x, y))

        turnToItsSide()
        overlayIsThere()
        phone.picture("overlay-side")
        Phone.turn(UiAutomation.ROTATION_FREEZE_0)
        waitUntil("the phone upright again") { phone.width < phone.height }
        phone.rest()

        fun returns(end: () -> Unit) {
            phone.page("window.before = 'the same page'")
            end()
            waitUntil("a new page") { phone.page("window.before === undefined") == true && isComplete }
            phone.rest()
            assertEquals("15:00", time)
            shade.let { (x, y) -> assertColour("shade again", at(after, x, y), at(phone.picture(), x, y)) }
        }
        // Android has ended the app, and gives its saved state back; or it ends the page alone.
        returns { scenario.recreate() }
        returns { scenario.onActivity { WebViewCompat.getWebViewRenderProcess(it.web!!)!!.terminate() } }
        scenario.close()
        launch(INTERLAKEN)
        overlayIsThere()
        phone.tapOn(".overlay-switch")
        waitUntil("the switch off", 10) { !isOn }
        phone.rest()
        scenario.close()
        launch(INTERLAKEN)
        sunIsThere()
        assertEquals(false, isOn)
    }

    /** A phone that is short of memory would otherwise end the page again and again. */
    @Test
    fun theOverlayIsOffAfterThePageHasEndedThreeTimesInAMinute() {
        keepSettings("overlay" to true, "coordinates" to "Swiss grid LV95")
        launch(LV95)
        for (expected in listOf(true, true, false)) {
            phone.page("window.before = 'the same page'")
            scenario.onActivity { WebViewCompat.getWebViewRenderProcess(it.web!!)!!.terminate() }
            waitUntil("a new page") { phone.page("window.before === undefined && document.querySelector('.overlay-switch') !== null") == true }
            assertEquals(expected, isOn)
        }
        scenario.close()
        launch(LV95)
        assertEquals(false, isOn)
    }

    /** E04-REQ-16, E04-REQ-17 */
    @Test
    fun inFlightModeAMissingTileIsHatchedUntilTheNetworkIsBack() {
        keepSettings("overlay" to true)
        // The tile under the crosshair, 110 pt to the left of it and 18 pt to the right.
        TileServer.rule("path" to "^/14/8549/5783.webp$", "status" to 500)
        launchAtInterlaken(12)
        phone.startScreenReader()
        choose(2025, 12, 21)
        choose(12, 0)
        overlayIsThere()
        tilesArrive()
        Phone.disconnect()
        phone.rest()
        val places = List(40) { i -> -75.0 + 5 * (i % 8) to 20.0 + 5 * (i / 8) }
        val hatched = phone.picture("overlay-hatched").let { picture -> places.map { (x, y) -> at(picture, x, y) } }
        assertTrue("stripes: $hatched", hatched.distinct().size > 1)
        // Another time in flight mode, from the tiles that the phone has.
        phone.pick("Later")
        waitUntil("12:05", 10) { time == "12:05" }
        overlayIsThere()
        phone.rest()
        assertEquals(hatched, phone.picture().let { picture -> places.map { (x, y) -> at(picture, x, y) } })
        TileServer.reset()
        Phone.connect()
        waitUntil("the shade without a touch", 30) {
            val now = phone.picture()
            isComplete && places.zip(hatched).none { (place, stripe) -> at(now, place.first, place.second) == stripe }
        }
        phone.picture("overlay-network-back")
        assertEquals(1, TileServer.elevationLog().count { it.path == "/14/8549/5783.webp" })
    }

    /** E04-REQ-01, INV-6 */
    @Test
    fun aScreenReaderFindsTheSwitch() {
        launchAtInterlaken(12)
        phone.startScreenReader()
        waitUntil("the switch, off", 20) { phone.isChecked("Sun and shade") == false }
        phone.pick("Sun and shade")
        waitUntil("the switch, on", 20) { phone.isChecked("Sun and shade") == true && isOn }
        overlayIsThere()
        phone.tapOn(".information")
        waitUntil("the legend", 10) { phone.heard().run { "Shade" in this && "Unknown" in this } }
        phone.picture("overlay-card")
    }

    /** E04-REQ-29, ANDROID-3 */
    @Test
    fun theDayGoesOnWhileTheAppIsInTheBackground() {
        keepSettings("overlay" to true, "dayState" to true, "shadeResolution" to "Detailed")
        launchAtInterlaken(12)
        choose(2025, 12, 21)
        choose(12, 0)
        overlayIsThere()
        phone.page("window.before = 'the same page'")
        val counts = mutableListOf(steps.first)
        for (seconds in listOf(5L, 60L)) {
            leave()
            Thread.sleep(seconds * 1000)
            counts += steps.first
            comeBack()
            assertTrue("the shade at the return", isComplete)
        }
        report("BACKGROUND steps ready after 0, 5 and 65 s: $counts of ${steps.second}")
        assertEquals("the same page", phone.page("window.before"))
        assertEquals(counts.sorted(), counts)
        assertTrue("more steps: $counts of ${steps.second}", counts[2] > counts[1] || counts[1] == steps.second)
    }

    /** E04-REQ-30, E04-REQ-21, BUDGET-6: on Android 10 with little memory, too. */
    @Test
    fun sixDaysAndBack() {
        keepSettings("overlay" to true, "dayState" to true, "tiles" to true, "shadeResolution" to "Fast")
        launchAtInterlaken(12)
        phone.page("window.before = 'the same page'")
        for (day in 21..26) {
            choose(2025, 12, day)
            if (day == 21) choose(12, 0)
            overlayIsThere()
            dayIsReady()
        }
        tilesArrive()
        assertMemory("after six days, of which ${phone.debugValue("Kept days")} are kept")
        TileServer.reset()
        for (day in listOf(23, 24, 25, 26)) {
            choose(2025, 12, day)
            assertTrue("$day December at once", isComplete)
            assertEquals(steps.second, steps.first)
        }
        assertEquals(emptyList<String>(), TileServer.elevationLog().map { it.path })
        assertEquals("the same page", phone.page("window.before"))
    }

    /** E04-REQ-21, BUDGET-6 */
    @Test
    fun tenPlacesOneAfterTheOther() {
        keepSettings("overlay" to true, "tiles" to true)
        launchAtInterlaken(12)
        choose(2025, 12, 21)
        choose(12, 0)
        phone.page("window.before = 'the same page'")
        for (place in 1..10) {
            repeat(3) { phone.fingers({ phone.width / 2 + 150 - 300 * it to phone.freeMap }) }
            phone.rest()
            overlayIsThere()
            assertMemory("at place $place")
        }
        assertEquals("the same page", phone.page("window.before"))
    }

    /** 256 MiB of heights and 128 MiB of kept days. */
    private fun assertMemory(whenever: String) {
        val used = phone.debugValue("memory used")!!
        report("MEMORY $whenever: $used")
        assertTrue("$used $whenever", used.substringBefore(' ').toInt() <= 256 + 128)
    }

    /** E04-REQ-18, E04-REQ-20, E04-REQ-33: a simulated phone is slower than a real one, so that its times are only reported. */
    @Test
    fun howLongTheOverlayTakes() {
        for ((place, view) in mapOf(INTERLAKEN to """"lat":46.6863,"lon":7.8632""", LAUTERBRUNNEN to """"lat":46.5935,"lon":7.9091""")) {
            for (zoom in listOf(12, 11)) {
                keepSettings("overlay" to true, "timings" to true, "dayState" to true, "tiles" to true)
                keep("state", """{"view":{$view,"zoom":$zoom}}""")
                launch(place)
                choose(2025, 12, 21)
                choose(12, 0)
                fun line(what: String) {
                    overlayIsThere()
                    report("OVERLAY $place at $zoom, $what: ${phone.debugValue("Overlay (tiles)")}, memory ${phone.debugValue("memory used")}")
                }
                line("first")
                if (zoom == 12) {
                    val start = SystemClock.uptimeMillis()
                    dayIsReady()
                    report("DAY $place: ${phone.debugValue("Whole day")}, seen ${(SystemClock.uptimeMillis() - start) / 1000} s")
                    phone.picture("overlay-debug")
                }
                repeat(3) {
                    phone.fingers({ phone.width / 2 - 40 - 2 * it to phone.freeMap }, { phone.width / 2 + 40 + 2 * it to phone.freeMap })
                    phone.rest()
                    line("in memory")
                }
                phone.tapOn(".pause")
                repeat(3) { i -> phone.fingers({ phone.width / 2 + (if (i % 2 == 0) 100 else -100) * (it - 0.5) to phone.freeMap }) }
                report("PAUSE with the overlay while the map moves: ${phone.longestPause} ms")
                scenario.close()
            }
        }
    }

    /** E04-REQ-39: pictures to look at. That nothing covers anything, the tests in the browsers check. */
    @Test
    fun theLargestText() {
        shell("settings put system font_scale 2.0")
        keepSettings("overlay" to true)
        launchAtInterlaken(12)
        overlayIsThere()
        phone.picture("overlay-largest-text")
        Phone.disconnect()
        waitUntil("the notice", 5) { phone.text(".notice") != null }
        phone.rest()
        phone.picture("overlay-largest-text-offline")
        phone.tapOn(".information")
        phone.rest()
        phone.picture("overlay-largest-text-card")
        turnToItsSide()
        phone.picture("overlay-largest-text-side")
    }

    private companion object {
        const val LAUTERBRUNNEN = "46.5935° N, 7.9091° E"
    }
}
