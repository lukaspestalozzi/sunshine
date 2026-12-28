package com.sunshine.app

import android.app.UiAutomation
import android.view.WindowManager
import androidx.lifecycle.Lifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.webkit.WebViewCompat
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitUntil
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/** The settings and the page with the sources on a phone, and the phone's way back. */
@RunWith(AndroidJUnit4::class)
class SettingsTest : PhoneTest() {
    /** The title of the dialog or the page that the user sees, or `Map`. */
    private val front: String?
        get() = phone.page("(document.querySelector('dialog h2') ?? document.querySelector('.page:not([inert]) h1'))?.textContent ?? 'Map'") as? String

    private fun waitForFront(title: String) {
        waitUntil(title, 10) { front == title }
        // The way back goes to the shell with a message.
        phone.rest()
    }

    private fun back() = shell("input keyevent KEYCODE_BACK")

    private fun waitUntilHeard(text: String) = waitUntilHeard(Regex.fromLiteral(text))

    private fun waitUntilHeard(text: Regex) = waitUntil("a screen reader to hear $text") { phone.hears(text) }

    private fun openSettings() {
        phone.tapOn(".open-settings")
        waitForFront("Settings")
    }

    /** Taps on an element of the page, wherever it is. */
    private fun scrollToAndTap(selector: String) {
        phone.page("document.querySelector('$selector').scrollIntoView({ block: 'center' })")
        phone.tapOn(selector)
    }

    private fun open(name: String, title: String) {
        scrollToAndTap("[data-opens=$name]")
        waitForFront(title)
    }

    private fun value(name: String) = phone.page("document.querySelector('[data-opens=$name] small').textContent") as? String

    private fun choose(name: String, title: String, number: Int) {
        open(name, title)
        phone.tapOn("dialog .row:nth-child($number)")
        waitForFront("Settings")
    }

    private fun keepsScreenOn(): Boolean {
        var flags = 0
        scenario.onActivity { flags = it.window.attributes.flags }
        return flags and WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON != 0
    }

    /** E02-REQ-01, E02-REQ-08, E02-REQ-09, E02-REQ-15 */
    @Test
    fun aChoiceIsOnTheMapAtOnceAndStillThereAfterARestart() {
        launchMap()
        openSettings()
        phone.picture("settings")
        open("coordinates", "Coordinates")
        phone.picture("choice")
        back()
        waitForFront("Settings")
        assertEquals("Decimal", value("coordinates"))
        choose("coordinates", "Coordinates", 3)
        assertEquals("Swiss grid LV95", value("coordinates"))
        choose("startAt", "Start at", 2)
        assertEquals("Alps overview", value("startAt"))
        choose("browsedTilesLimit", "Browsed tiles limit", 1)
        assertEquals("128 MiB each for map and elevation", value("browsedTilesLimit"))
        phone.tapOn("[role=switch]")
        waitUntil("the switch", 10) { phone.page("document.querySelector('[role=switch]').ariaChecked") == "true" }
        phone.tapOn(".page:not([inert]) .back")
        waitForFront("Map")
        assertEquals(LV95, phone.coordinates)
        phone.picture("swiss-grid")
        phone.fingers({ 250 - 100 * it to phone.freeMap })
        phone.rest()
        assertTrue(phone.coordinates, Regex("2'6\\d\\d'\\d{3}, 1'\\d{3}'\\d{3}").matches(phone.coordinates) && phone.coordinates != LV95)

        scenario.close()
        // `Alps overview`, although the map was elsewhere.
        launch(LV95)
        assertEquals("Swiss grid LV95", value("coordinates"))
        assertEquals("Alps overview", value("startAt"))
        assertEquals("128 MiB each for map and elevation", value("browsedTilesLimit"))
        waitUntil("the screen stays on", 10) { keepsScreenOn() }
    }

    /** E02-REQ-20, E02-REQ-24 */
    @Test
    fun clearedTilesComeFromTheNetworkAgain() {
        keepSettings("tiles" to true)
        fun assertHeightFrom(network: Int, storage: Int) {
            waitUntil("the height") { phone.altitude == "Altitude 1446 m" }
            assertEquals(listOf(network, storage), listOf("network", "storage").map { phone.debugCounts(it).first() })
            // The horizon would ask for the tiles that it still needs when they are cleared.
            sunIsThere()
        }
        launchMap()
        assertHeightFrom(network = 1, storage = 0)
        scenario.close()
        launch()
        assertHeightFrom(network = 0, storage = 1)

        TileServer.reset()
        openSettings()
        scrollToAndTap(".action button")
        waitUntil("the message", 10) { phone.page("document.querySelector('.action small').textContent") == "Browsed tiles cleared" }
        phone.picture("cleared")
        back()
        waitForFront("Map")
        assertHeightFrom(network = 0, storage = 1)
        assertEquals(emptyList<String>(), TileServer.everything().map { it.path })
        scenario.close()
        launch()
        assertHeightFrom(network = 1, storage = 0)
    }

    /** E02-REQ-03, E02-REQ-04, ANDROID-3 */
    @Test
    fun backLeadsUpOneLevelAtATimeAndThenOutOfTheApp() {
        launchMap()
        phone.fingers({ 250 - 100 * it to phone.freeMap })
        phone.rest()
        val view = phone.coordinates
        openSettings()
        open("sources", "Sources and licences")
        phone.picture("sources")
        back()
        waitForFront("Settings")
        open("coordinates", "Coordinates")
        back()
        waitForFront("Settings")
        back()
        waitForFront("Map")
        assertEquals(view, phone.coordinates)
        // A second time, because the way back was switched on and off.
        openSettings()
        back()
        waitForFront("Map")
        assertEquals(Lifecycle.State.RESUMED, scenario.state)
        back()
        waitUntil("the end of the screen", 10) { scenario.state == Lifecycle.State.DESTROYED }
        launch(view)
        assertEquals("Map", front)
    }

    /** E02-REQ-05, AD-11 */
    @Test
    fun aReturnRestoresThePageAndTheDialog() {
        launchMap()
        phone.fingers({ 250 - 100 * it to phone.freeMap })
        phone.rest()
        val view = phone.coordinates
        fun returnsTo(title: String, end: () -> Unit) {
            phone.page("window.before = 'the same page'")
            end()
            waitUntil("a new page with $title", 60) { phone.page("window.before === undefined") == true && front == title }
            phone.rest()
            assertEquals(view, phone.coordinates)
        }
        openSettings()
        open("coordinates", "Coordinates")
        // Android has ended the app, and gives its saved state back.
        returnsTo("Coordinates") { scenario.recreate() }
        back()
        waitForFront("Settings")
        open("sources", "Sources and licences")
        // Android ends the page alone when it needs the memory.
        returnsTo("Sources and licences") { scenario.onActivity { WebViewCompat.getWebViewRenderProcess(it.web!!)!!.terminate() } }
        back()
        waitForFront("Settings")
        back()
        waitForFront("Map")
        assertEquals(Lifecycle.State.RESUMED, scenario.state)

        // A page that is open when the app is closed for good stays closed.
        openSettings()
        scenario.close()
        launch(view)
        phone.rest()
        assertEquals("Map", front)
    }

    /** E02-REQ-05 */
    @Test
    fun theTurnedPhoneShowsTheSamePageAndTheSameDialog() {
        launchMap()
        openSettings()
        open("startAt", "Start at")
        Phone.turn(UiAutomation.ROTATION_FREEZE_90)
        waitUntil("the phone on its side") { phone.width > phone.height }
        phone.rest()
        assertEquals("Start at", front)
        phone.picture("choice-side")
        assertTrue(phone.box("dialog", "top") >= 0 && phone.box("dialog", "bottom") <= phone.height)
        back()
        waitForFront("Settings")
        phone.picture("settings-side")
        // The page knows the window's width only in whole points.
        assertEquals(phone.width, phone.box(".page:not([inert])", "width"), 1.0)
        Phone.turn(UiAutomation.ROTATION_FREEZE_0)
        waitUntil("the phone upright again") { phone.width < phone.height }
        phone.rest()
        assertEquals("Settings", front)
        back()
        waitForFront("Map")
        assertEquals(ALPS, phone.coordinates)
    }

    /** E02-REQ-12 */
    @Test
    fun theScreenStaysOnWhileTheMapIsInFront() {
        launchMap()
        assertEquals(false, keepsScreenOn())
        openSettings()
        phone.tapOn("[role=switch]")
        phone.rest()
        assertEquals("behind the page", false, keepsScreenOn())
        back()
        waitForFront("Map")
        assertEquals("on the map", true, keepsScreenOn())
        openSettings()
        assertEquals("behind the page again", false, keepsScreenOn())
        phone.tapOn("[role=switch]")
        back()
        waitForFront("Map")
        assertEquals("switched off", false, keepsScreenOn())
    }

    /** E02-REQ-15: what version 0.5.0 has kept. */
    @Test
    fun anUpdateKeepsTheLastView() {
        keep("state", """{"view":{"lat":46.7,"lon":8.3,"zoom":12},"informationOpen":true}""")
        launch("46.7000° N, 8.3000° E")
        openSettings()
        assertEquals(listOf("Decimal", "Last view"), listOf(value("coordinates"), value("startAt")))
    }

    /** E02-REQ-16, STATE-4 */
    @Test
    fun whatIsWrongInTheKeptSettingsBecomesTheDefault() {
        keep("settings", """{"coordinates":"Swiss grid LV95","keepScreenOn":"yes","startAt":"My \"location\""}""")
        launch(LV95)
        assertEquals("Last view", value("startAt"))
        assertEquals(false, keepsScreenOn())
        scenario.close()
        keep("settings", "nonsense \\ \" '")
        launch()
        assertEquals("Decimal", value("coordinates"))
    }

    /** E02-REQ-27, INV-6: with the phone's largest text everything can be brought into view, in full. */
    @Test
    fun theLargestTextCanBeReadInFull() {
        shell("settings put system font_scale 2.0")
        launchMap()
        openSettings()
        phone.picture("largest-text-settings")
        val cutOff =
            "[...document.querySelectorAll('.page:not([inert]) :is(button, a, p, h1, h2), dialog :is(button, h2)')]" +
                ".filter((part) => { part.scrollIntoView({ block: 'center' }); const box = part.getBoundingClientRect(); " +
                "return box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight || part.scrollWidth > part.clientWidth + 1 })" +
                ".filter((part) => getComputedStyle(part).display !== 'inline' && part.checkVisibility()).map((part) => part.textContent).join()"
        assertEquals("", phone.page(cutOff))
        phone.page("document.querySelector('.page').scrollTo(0, 0)")
        open("coordinates", "Coordinates")
        phone.picture("largest-text-choice")
        assertEquals("", phone.page(cutOff))
        back()
        waitForFront("Settings")
        open("sources", "Sources and licences")
        phone.picture("largest-text-sources")
        assertEquals("", phone.page(cutOff))
    }

    /** E02-REQ-27 */
    @Test
    fun aScreenReaderFindsItsWay() {
        keep("settings", """{"timings":true,"tiles":true}""")
        launchMap()
        for (line in listOf("Tiles height +horizon", "network 1 +\\d+", "storage 0 +0", "memory used \\d+ MiB")) waitUntilHeard(Regex(line))
        phone.pick("Settings")
        waitForFront("Settings")
        phone.pick("Coordinates Decimal")
        waitForFront("Coordinates")
        phone.pick("Cancel")
        waitForFront("Settings")
        phone.pick("Clear browsed tiles")
        waitUntilHeard("Browsed tiles cleared")
        phone.pick("Sources and licences")
        waitForFront("Sources and licences")
        waitUntilHeard("Icons: Material Symbols (Apache License 2.0)")
        phone.pick("Back")
        waitForFront("Settings")
        waitUntilHeard("Coordinates Decimal")
        phone.pick("Back")
        waitForFront("Map")
    }
}
