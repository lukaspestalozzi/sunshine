package com.sunshine.app

import android.app.UiAutomation
import android.view.View
import android.view.ViewGroup
import android.view.accessibility.AccessibilityNodeInfo
import android.webkit.WebView
import android.view.inspector.WindowInspector
import android.widget.DatePicker
import android.widget.TimePicker
import androidx.lifecycle.Lifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.webkit.WebViewCompat
import com.sunshine.app.Phone.Companion.report
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitFor
import com.sunshine.app.Phone.Companion.waitUntil
import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId
import java.util.Calendar
import java.util.Locale
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

/** The panel with the sun, the sun as a handle, and the phone's own pickers for the date and the time. */
@RunWith(AndroidJUnit4::class)
class SunTest : PhoneTest() {
    private val headline: String?
        get() = phone.text(".panel h2")

    private val date: String?
        get() = phone.text("[data-opens=date]")

    private val time: String?
        get() = phone.text("[data-opens=time]")

    @After
    fun resetThePhone() {
        Phone.connect()
        setTimeZone("Europe/Zurich")
    }

    private fun launchAtInterlaken() {
        keep("state", """{"view":{"lat":46.6863,"lon":7.8632,"zoom":13}}""")
        launch(INTERLAKEN)
        sunIsThere()
    }

    private fun onMain(run: () -> Unit) = InstrumentationRegistry.getInstrumentation().runOnMainSync(run)

    private fun <T : View> find(kind: Class<T>, view: View): T? =
        if (kind.isInstance(view)) kind.cast(view)
        else (view as? ViewGroup)?.let { group -> (0 until group.childCount).firstNotNullOfOrNull { find(kind, group.getChildAt(it)) } }

    /** One of the phone's own pickers, while it is open. */
    private fun <T : View> picker(kind: Class<T>): T? {
        var found: T? = null
        onMain { found = WindowInspector.getGlobalWindowViews().firstNotNullOfOrNull { find(kind, it) } }
        return found
    }

    private val datePicker: DatePicker?
        get() = picker(DatePicker::class.java)

    private val timePicker: TimePicker?
        get() = picker(TimePicker::class.java)

    private fun openDatePicker(): DatePicker {
        phone.tapOn("[data-opens=date]")
        return waitFor("the date picker", 10) { datePicker }.also { phone.rest() }
    }

    private fun openTimePicker(): TimePicker {
        phone.tapOn("[data-opens=time]")
        return waitFor("the clock picker", 10) { timePicker }.also { phone.rest() }
    }

    private fun waitUntilClosed() {
        waitUntil("the picker to close", 10) { datePicker == null && timePicker == null }
        phone.rest()
    }

    private fun choose(year: Int, month: Int, day: Int) {
        val picker = openDatePicker()
        onMain { picker.updateDate(year, month - 1, day) }
        phone.press("OK")
        waitUntilClosed()
    }

    private fun choose(hour: Int, minute: Int) {
        val picker = openTimePicker()
        onMain { picker.hour = hour; picker.minute = minute }
        phone.press("OK")
        waitUntilClosed()
    }

    /** E03-REQ-26 to E03-REQ-29, E03-REQ-31, on `ref-60` */
    @Test
    fun thePhonesPickersSelectTheDateAndTheTime() {
        launchAtInterlaken()
        tilesArrive()
        phone.picture("sun")
        val now = time
        TileServer.reset()
        val dates = openDatePicker()
        phone.picture("picker-date")
        onMain {
            val day = Calendar.getInstance()
            day.timeInMillis = dates.minDate
            assertEquals(listOf(2000, 1), listOf(day.get(Calendar.YEAR), day.get(Calendar.DAY_OF_YEAR)))
            // Android's own picker ends there, too.
            day.timeInMillis = dates.maxDate
            assertEquals(listOf(2100, 31), listOf(day.get(Calendar.YEAR), day.get(Calendar.DAY_OF_MONTH)))
            dates.updateDate(2025, 11, 21)
        }
        phone.press("OK")
        waitUntilClosed()
        assertEquals("Sun 21 Dec 2025", date)
        assertEquals("Sun 10:09–14:51, 15:11–15:52", periods)
        assertEquals(now, time)

        val clock = openTimePicker()
        phone.picture("picker-time")
        onMain {
            assertTrue(clock.is24HourView)
            clock.hour = 15
            clock.minute = 30
        }
        phone.press("OK")
        waitUntilClosed()
        assertEquals("15:30", time)
        assertEquals("In the sun until 15:52", headline)

        val ways = mapOf(
            "Cancel" to { phone.press("Cancel") },
            "back" to { shell("input keyevent KEYCODE_BACK"); Unit },
            "a tap beside it" to { phone.tap(phone.width / 2, 45.0) },
        )
        for ((way, close) in ways) {
            val otherDate = openDatePicker()
            onMain { otherDate.updateDate(2024, 1, 29) }
            close()
            waitUntilClosed()
            val otherTime = openTimePicker()
            onMain { otherTime.hour = 3 }
            close()
            waitUntilClosed()
            assertEquals(way, listOf("Sun 21 Dec 2025", "15:30"), listOf(date, time))
        }
        openTimePicker()
        phone.press("OK")
        waitUntilClosed()
        assertEquals("15:30", time)
        assertEquals(INTERLAKEN, phone.coordinates)
        assertEquals(Lifecycle.State.RESUMED, scenario.state)
        assertEquals("another day needs no tile", emptyList<String>(), TileServer.elevationLog().map { it.path })
    }

    /** E03-REQ-29, INFO-4: the app speaks English, whatever the phone speaks. */
    @Test
    fun thePickersAreEnglishOnAGermanPhoneWithATwelveHourClock() {
        assumeTrue("Android can give an app its own language", android.os.Build.VERSION.SDK_INT >= 33)
        shell("settings put system time_12_24 12")
        try {
            launchAtInterlaken()
            shell("cmd locale set-app-locales com.sunshine.app --locales de-CH")
            waitUntil("the German phone", 10) { Locale.getDefault().language == "de" }
            phone.rest()
            val dates = openDatePicker()
            phone.picture("picker-date-german")
            onMain {
                assertEquals(Calendar.MONDAY, dates.firstDayOfWeek)
                dates.updateDate(2025, 11, 21)
            }
            phone.rest()
            val heard = phone.heard()
            assertTrue("$heard", heard.containsAll(listOf("OK", "CANCEL")) && heard.any { Regex("Sun, (21 Dec|Dec 21)").matches(it) })
            phone.press("OK")
            waitUntilClosed()
            val clock = openTimePicker()
            phone.picture("picker-time-german")
            onMain { assertTrue(clock.is24HourView) }
            assertTrue(phone.heard().containsAll(listOf("OK", "CANCEL")))
            phone.press("Cancel")
            waitUntilClosed()
            assertEquals("Sun 21 Dec 2025", date)
        } finally {
            shell("cmd locale set-app-locales com.sunshine.app --locales ''")
            shell("settings delete system time_12_24")
        }
    }

    /** INFO-4: what the user has set, but not yet confirmed, is still there when the phone is turned. */
    @Test
    fun theTurnedPhoneKeepsTheOpenPicker() {
        launchAtInterlaken()
        val before = openDatePicker()
        onMain { before.updateDate(2025, 11, 21) }
        turnToItsSide()
        phone.picture("picker-date-side")
        val now = datePicker!!
        onMain { assertEquals(listOf(2025, 11, 21), listOf(now.year, now.month, now.dayOfMonth)) }
        phone.press("OK")
        waitUntilClosed()
        assertEquals("Sun 21 Dec 2025", date)
        phone.picture("sun-side")
        val clock = openTimePicker()
        onMain { clock.hour = 15; clock.minute = 30 }
        phone.picture("picker-time-side")
        Phone.turn(UiAutomation.ROTATION_FREEZE_0)
        waitUntil("the phone upright again") { phone.width < phone.height }
        phone.rest()
        phone.press("OK")
        waitUntilClosed()
        assertEquals("15:30", time)
    }

    private fun turnToItsSide() {
        Phone.turn(UiAutomation.ROTATION_FREEZE_90)
        waitUntil("the phone on its side") { phone.width > phone.height }
        phone.rest()
    }

    private fun middle(selector: String) =
        phone.box(selector, "left") + phone.box(selector, "width") / 2 to phone.box(selector, "top") + phone.box(selector, "height") / 2

    /** Where the panel shows a time of the day, from the hours that it names. */
    private fun xAt(minutes: Int): Double {
        fun hour(number: Int) =
            (phone.page(
                "{ const box = [...document.querySelectorAll('.ridge text')].find((hour) => hour.textContent.trim() === '$number')" +
                    ".getBoundingClientRect(); (box.left + box.right) / 2 }",
            ) as Number).toDouble()
        val (nine, sixteen) = hour(9) to hour(16)
        return nine + (sixteen - nine) * (minutes - 540) / 420
    }

    /** The highest point of the window at this x where the panel answers in place of the map. */
    private fun edge(x: Double): Double =
        (phone.page(
            "{ let y = Math.round(innerHeight * 0.45); while (document.elementFromPoint($x, y).closest('.map')) y++; y }",
        ) as Number).toDouble()

    /** E03-REQ-13, E03-REQ-24, E03-REQ-25, INV-3 */
    @Test
    fun theSunFollowsTheFingerAndTheMapStays() {
        launchAtInterlaken()
        choose(2025, 12, 21)
        choose(12, 0)
        fun drag(x: Double, y: Double) {
            val (x0, y0) = middle(".grip")
            phone.fingers({ x0 + (x - x0) * it to y0 + (y - y0) * it }, ms = 600)
            phone.rest()
        }
        drag(xAt(15 * 60 + 20), phone.freeMap)
        assertEquals("15:20", time)
        assertEquals("In the sun until 15:52", headline)
        drag(2.0, phone.height - 60)
        assertEquals("08:00", time)
        drag(phone.width - 2, phone.height - 60)
        assertEquals("17:00", time)
        assertEquals(INTERLAKEN, phone.coordinates)

        // Just below the edge the picture answers, just above it the map.
        val x = xAt(13 * 60)
        phone.tap(x, edge(x) + 6)
        phone.rest()
        assertEquals("13:00", time)
        assertEquals(INTERLAKEN, phone.coordinates)
        choose(12, 0)
        val highest = (30..(phone.width - 30).toInt() step 10).minOf { edge(it.toDouble()) } - 14
        phone.fingers({ phone.width / 2 - 40 - 40 * it to highest }, { phone.width / 2 + 40 + 40 * it to highest })
        phone.rest()
        assertNear(14.0, phone.zoom(), 0.1)
        val before = phone.coordinates
        phone.fingers({ phone.width - 60 - 60 * it to highest })
        phone.rest()
        assertNotEquals(before, phone.coordinates)
        val between = phone.coordinates
        phone.tap(phone.width - 60, highest)
        phone.rest()
        assertNotEquals(between, phone.coordinates)
        assertEquals("12:00", time)
    }

    private fun leave() {
        shell("input keyevent KEYCODE_HOME")
        waitUntil("the app in the background") { scenario.state == Lifecycle.State.CREATED }
    }

    private fun comeBack() {
        shell("am start -n com.sunshine.app/.MainActivity --activity-single-top")
        waitUntil("the app in front") { scenario.state == Lifecycle.State.RESUMED }
        phone.rest()
    }

    /** E03-REQ-07 */
    @Test
    fun anotherTimeZoneShowsTheSameInstant() {
        launchAtInterlaken()
        phone.page("window.before = 'the same page'")
        val before = LocalTime.parse(time!!.take(5))
        leave()
        setTimeZone("Asia/Kolkata")
        comeBack()
        assertEquals("the same page", phone.page("window.before"))
        fun offset(zone: String) = ZoneId.of(zone).rules.getOffset(Instant.now()).totalSeconds.toLong()
        assertEquals(before.plusSeconds(offset("Asia/Kolkata") - offset("Europe/Zurich")), LocalTime.parse(time!!.take(5)))
    }

    /** E03-REQ-33, INV-7: Android has ended the app, and gives its saved state back. */
    @Test
    fun aReturnShowsTheSelectedTimeWithoutThePicker() {
        launchAtInterlaken()
        choose(2025, 12, 21)
        choose(15, 30)
        fun returns(end: () -> Unit) {
            openDatePicker()
            phone.page("window.before = 'the same page'")
            end()
            waitUntil("a new page") { phone.page("window.before === undefined") == true && !periods.isNullOrEmpty() }
            phone.rest()
            assertEquals(null, datePicker)
            assertEquals(listOf("Sun 21 Dec 2025", "15:30"), listOf(date, time))
            assertEquals("Sun 10:09–14:51, 15:11–15:52", periods)
        }
        returns { scenario.recreate() }
        // Android ends the page alone when it needs the memory.
        returns { scenario.onActivity { WebViewCompat.getWebViewRenderProcess(it.web!!)!!.terminate() } }

        // A launch begins with the present.
        scenario.close()
        launch(INTERLAKEN)
        sunIsThere()
        assertNotEquals("Sun 21 Dec 2025", date)
    }

    /** E03-REQ-35, E03-REQ-36: an update from 0.7.0, whose settings know neither the hint nor the details. */
    @Test
    fun theHintStaysUntilGotItAndTheDetailsAsTheyWereLeft() {
        keep("settings", """{"coordinates":"Swiss grid LV95"}""")
        launch(LV95)
        sunIsThere()
        phone.picture("hint")
        assertTrue(phone.text(".hint")!!.contains("Drag the sun to choose the time."))
        phone.fingers({ 250 - 100 * it to phone.freeMap })
        phone.rest()
        val view = phone.coordinates
        assertNotEquals(LV95, view)
        scenario.close()
        launch(view)
        waitUntil("the hint again", 10) { phone.text(".hint") != null }
        phone.pick("Got it")
        waitUntil("the end of the hint", 10) { phone.text(".hint") == null }
        phone.tapOn(".show-details")
        fun detailsAreOpen() = phone.page("document.querySelector('#details').dataset.open") == "true"
        waitUntil("the details", 10, ::detailsAreOpen)
        phone.rest()
        scenario.close()
        launch(view)
        sunIsThere()
        phone.rest()
        assertEquals(null, phone.text(".hint"))
        assertTrue(detailsAreOpen())
        phone.picture("details")
        turnToItsSide()
        phone.picture("details-side")
        Phone.turn(UiAutomation.ROTATION_FREEZE_0)
        waitUntil("the phone upright again") { phone.width < phone.height }
        shell("settings put system font_scale 2.0")
        waitUntil("the larger text") { (phone.page("parseFloat(getComputedStyle(document.documentElement).fontSize)") as Number).toDouble() > 31 }
        phone.rest()
        phone.picture("details-largest-text")
        turnToItsSide()
        phone.picture("details-largest-text-side")
    }

    /** E03-REQ-16, E03-REQ-17, E03-REQ-22 */
    @Test
    fun inFlightModeAMissingTileMakesTheTimesUnknownUntilTheNetworkIsBack() {
        keepSettings("tiles" to true)
        // One that every ray from this place begins in. It fails so late that those around it are there.
        val tile = "/14/8549/5783.webp"
        TileServer.rule("path" to "^$tile", "status" to 500, "delay" to 5000)
        launchAtInterlaken()
        val missing = "The height data for this place is missing."
        assertEquals(missing, periods)
        phone.picture("tile-missing")
        tilesArrive()
        Phone.disconnect()
        scenario.close()
        // The tests' server can still be reached, and plays the missing network.
        TileServer.reset()
        TileServer.rule("status" to 500)
        launch(INTERLAKEN)
        sunIsThere()
        assertEquals(missing, periods)
        assertEquals(listOf(tile), TileServer.elevationLog().map { it.path })
        assertEquals(listOf(0, 1), listOf("network", "unavailable").map { phone.debugCounts(it).last() })
        TileServer.reset()
        Phone.connect()
        waitUntil("the sun without a touch", 10) { periods != missing && !periods.isNullOrEmpty() }
        assertEquals(1, TileServer.elevationLog().count { it.path == tile })
    }

    /** INV-6, E03-REQ-32 */
    @Test
    fun aScreenReaderReadsTheAnswerFirstAndMovesTheSunByOneStep() {
        launchAtInterlaken()
        choose(2025, 12, 21)
        choose(12, 3)
        val wanted = listOf("In the sun until 14:51", "Sun 10:09–14:51, 15:11–15:52", "Sun 21 Dec 2025", "12:03", "Now")
        waitUntil("$wanted in this order", 20) { phone.heard().filter { it in wanted }.distinct() == wanted }
        val says = phone.adjustSlider(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)
        assertTrue(says, "12:03" in says)
        // Web view 149 drops the name of a slider whose value is a text (its browser_accessibility_android.cc, line 991). That
        // the page gives it one is tested in the browsers.
        val webView = WebView.getCurrentWebViewPackage()!!.versionName!!.substringBefore('.').toInt()
        if (webView < 149) assertTrue(says, "Time of day" in says)
        waitUntil("12:05", 10) { time == "12:05" }
        phone.adjustSlider(AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD)
        waitUntil("12:00", 10) { time == "12:00" }
        phone.pick("Later")
        waitUntil("12:05 again", 10) { time == "12:05" }
        phone.pick("Earlier")
        waitUntil("12:00 again", 10) { time == "12:00" }
        assertEquals(INTERLAKEN, phone.coordinates)
    }

    /** E03-REQ-19, E03-REQ-21: a simulated phone is slower than a real one, so that its times are only reported. */
    @Test
    fun howLongTheHorizonTakes() {
        keepSettings("timings" to true, "tiles" to true)
        launchAtInterlaken()
        fun line(what: String) =
            report("HORIZON $what: ${phone.debugValue("Horizon (tiles)")}, sun periods ${phone.debugValue("Sun periods")}, " +
                "network ${phone.debugCounts("network").last()}, storage ${phone.debugCounts("storage").last()}")
        line("network")
        phone.picture("sun-debug")
        repeat(3) {
            phone.fingers({ 250 - 20 * it to phone.freeMap })
            phone.rest()
            sunIsThere()
            line("memory")
        }
        tilesArrive()
        val view = phone.coordinates
        repeat(3) {
            scenario.close()
            launch(view)
            sunIsThere()
            line("storage")
        }
        assertEquals(0, phone.debugCounts("network").last())
    }

    private companion object {
        const val INTERLAKEN = "46.6863° N, 7.8632° E"
    }
}
