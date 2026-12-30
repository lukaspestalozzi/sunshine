package com.sunshine.app

import androidx.lifecycle.Lifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.webkit.WebViewCompat
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitUntil
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/** The app without network, and what is left of it after it was ended. */
@RunWith(AndroidJUnit4::class)
class OfflineTest : PhoneTest() {
    private val notice: String?
        get() = phone.page("document.querySelector('.notice')?.textContent") as? String

    private val cardIsOpen: Boolean
        get() = phone.page("document.querySelector('.card') !== null") == true

    /**
     * The coordinates, as soon as the page is another one than the last (`window.before`). In a single look, because the
     * last page may end between two.
     */
    private val newCoordinates: String?
        get() = phone.page("window.before === undefined ? document.querySelector('.coordinates')?.textContent : null") as? String

    private fun tilesOfTheHeight(source: String) = phone.debugCounts(source).first()

    private val fog = listOf(0xe1, 0xe6, 0xeb)

    private fun colour() = phone.colourAt(phone.picture(), phone.width / 2 - 16, phone.height * 0.41 - 16)

    /** The tile of zoom 11 beside the crosshair at the start. */
    private val alps = TileServer.colour(11, 1070, 721)

    @After
    fun reconnect() = Phone.connect()

    /** E01-REQ-22 to E01-REQ-25 */
    @Test
    fun inFlightModeAnAreaSeenBeforeIsThereAndTheRestComesWithTheNetwork() {
        keepSettings("timings" to true, "tiles" to true)
        // The time of these tiles has run out when they arrive.
        TileServer.rule("headers" to mapOf("Cache-Control" to "max-age=0"))
        launchMap()
        assertEquals(null, notice)
        waitUntil("the height") { phone.altitude == "Altitude 1446 m" }
        waitUntil("the map", 10) { colour() == alps }
        // Those of the horizon, too: the page asks for them last.
        tilesArrive()

        Phone.disconnect()
        waitUntil("the notice", 5) { notice == "You are offline. Map tiles may be missing." }
        TileServer.reset()
        scenario.close()
        launch()
        waitUntil("the height") { phone.altitude == "Altitude 1446 m" }
        waitUntil("the map", 10) { colour() == alps }
        phone.picture("offline")
        assertEquals("You are offline. Map tiles may be missing.", notice)
        assertEquals(emptyList<String>(), TileServer.everything().map { it.path })
        assertEquals(listOf(0, 1, 0), listOf("network", "storage", "unavailable").map(::tilesOfTheHeight))

        // A view that was never there. The tests' server can still be reached, and plays the missing network.
        TileServer.rule("status" to 500)
        // The fingers start below the crosshair, where nothing stands on the map.
        repeat(4) { phone.fingers({ phone.width / 2 to phone.height * (0.5 + 0.4 * it) }) }
        waitUntil("the unknown height") { phone.altitude == "Altitude unknown" }
        assertEquals(0, tilesOfTheHeight("network"))
        assertTrue(tilesOfTheHeight("unavailable") > 0)
        waitUntil("missing tiles", 10) { colour() == fog }
        phone.picture("offline-missing")
        // The repeats are far apart by now.
        Thread.sleep(8000)
        TileServer.reset()
        Phone.connect()
        waitUntil("the end of the notice", 5) { notice == null }
        waitUntil("the height", 5) { phone.altitude.endsWith(" m") }
        waitUntil("the map", 5) { colour() != fog }
        tilesArrive()
        val asked = TileServer.elevationLog().map { it.path }
        assertEquals("each tile once", asked.distinct(), asked)
    }

    /** E01-REQ-28, E01-REQ-33 */
    @Test
    fun backLeavesTheAppAndTheNextStartIsALaunchWithTheLastView() {
        launchMap()
        phone.fingers({ 250 - 100 * it to phone.freeMap })
        phone.tapOn(".information")
        waitUntil("the card") { cardIsOpen }
        phone.rest()
        val view = phone.coordinates
        assertTrue(view != ALPS)
        shell("input keyevent KEYCODE_BACK")
        waitForState(Lifecycle.State.DESTROYED, 10)
        launch(view)
        phone.rest()
        assertEquals(false, cardIsOpen)
        assertNear(10.0, phone.zoom(), 0.06)
    }

    /** E01-REQ-29: Android has ended the app, and gives its saved state back. */
    @Test
    fun aReturnRestoresTheViewAndTheCard() {
        launchMap()
        phone.fingers({ 250 - 100 * it to phone.freeMap })
        phone.tapOn(".information")
        waitUntil("the card") { cardIsOpen }
        phone.rest()
        val view = phone.coordinates
        val place = phone.box(".pill", "top") to phone.height
        phone.page("window.before = 'the same page'")
        scenario.recreate()
        waitUntil("the view") { newCoordinates == view }
        assertEquals(place, phone.box(".pill", "top") to phone.height)
        assertTrue(cardIsOpen)

        // Android ends the page alone when it needs the memory.
        phone.page("window.before = 'the same page'")
        scenario.onActivity { WebViewCompat.getWebViewRenderProcess(it.web!!)!!.terminate() }
        waitUntil("a new page") { newCoordinates == view }
        assertTrue(cardIsOpen)
    }

    /** E01-REQ-37, PRIVACY-3 */
    @Test
    fun theTilesAreInAFolderThatNoBackupTakes() {
        launchMap()
        val context = androidx.test.platform.app.InstrumentationRegistry.getInstrumentation().targetContext
        val files = { context.dataDir.walk().filter { it.isFile && "app_webview" !in it.path && "cache" !in it.path }.toList() }
        val large = { files().filter { it.length() > 100_000 } }
        // The phone writes a tile after its request has ended, and a file is this large only with several tiles in it.
        val end = System.nanoTime() + 10_000_000_000
        while (large().isEmpty() && System.nanoTime() < end) Thread.sleep(100)
        assertTrue("A large file among ${files().map { "${it.path}: ${it.length()}" }}", large().isNotEmpty())
        assertEquals(emptyList<String>(), large().map { it.path }.filterNot { it.startsWith(context.noBackupFilesDir.path) })
    }
}
