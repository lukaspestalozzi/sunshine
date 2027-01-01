package com.sunshine.app

import androidx.lifecycle.Lifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.webkit.WebViewCompat
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitFor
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

    /** E09-REQ-02 to E09-REQ-06, E09-REQ-15, E09-REQ-16, KEEP-1 */
    @Test
    fun theSwissWinterMapIsThereAfterARestartWithoutANetwork() {
        launchMap()
        phone.startScreenReader()
        waitUntil("the map", 10) { colour() == alps }
        // The page asks for the tiles of the horizon last.
        sunIsThere()
        tilesArrive()
        TileServer.reset()
        phone.pick("Map layers")
        waitUntil("the card", 10) { phone.text("dialog h2") == "Map" && phone.isChecked("OpenTopoMap") == true }
        phone.pick("Swiss winter map")
        // A choice leaves the card open.
        waitUntil("the choice", 10) { phone.isChecked("Swiss winter map") == true && phone.isChecked("OpenTopoMap") == false }
        phone.picture("map-layers")
        phone.pick("Close")
        waitUntil("the map alone", 10) { phone.text("dialog h2") == null }
        tilesArrive()
        assertEquals(setOf(12), TileServer.winterLog().map { it.zoom }.toSet())
        assertEquals(emptyList<String>(), TileServer.log().map { it.path })
        waitUntil("another map", 10) { colour() !in listOf(alps, fog) }
        phone.rest()
        val winter = colour()
        assertEquals(ALPS, phone.coordinates)
        phone.picture("winter-map")

        Phone.disconnect()
        scenario.close()
        TileServer.reset()
        launch()
        waitUntil("the winter map", 30) { colour() == winter }
        phone.picture("winter-map-offline")
        assertEquals(emptyList<String>(), TileServer.everything().map { it.path })
    }

    /** Chooses a map on the card `Map`. */
    private fun choose(map: String) {
        phone.pick("Map layers")
        waitUntil("the card", 10) { phone.text("dialog h2") == "Map" }
        phone.pick(map)
        waitUntil("the choice", 10) { phone.isChecked(map) == true }
        phone.pick("Close")
        waitUntil("the map alone", 10) { phone.text("dialog h2") == null }
    }

    /** E09-REQ-18, REG-4, VIEW-15 */
    @Test
    fun offlineOpenTopoMapShowsWhereNoTileOfTheWinterMapIsStored() {
        launchMap()
        phone.startScreenReader()
        waitUntil("the map", 10) { colour() == alps }
        sunIsThere()
        tilesArrive()
        Phone.disconnect()
        waitUntil("the notice", 5) { notice == "You are offline. Map tiles may be missing." }
        // The tests' server can still be reached, and plays the missing network.
        TileServer.reset()
        TileServer.rule("status" to 500)
        choose("Swiss winter map")
        assertEquals("© swisstopo, OpenStreetMap, OpenTopoMap, Mapterhorn", phone.text(".information"))
        tilesArrive()
        waitUntil("the other map", 10) { colour() == alps }
        phone.picture("winter-map-missing")
        assertEquals(emptyList<String>(), TileServer.log().map { it.path })
        // With the network, the winter map is there.
        TileServer.rule()
        Phone.connect()
        waitUntil("the winter map", 20) { colour() !in listOf(alps, fog) }
        assertEquals("© swisstopo, Mapterhorn", phone.text(".information"))
    }

    /**
     * The shell's answer to a path (`app/src/platform/shell.ts`): its number, and the first bytes of the content. The page
     * counts its questions from 1 and never comes to this one.
     */
    private fun answerTo(path: String): String {
        val id = 2_000_000_000
        phone.page(
            "{ window.answer = null; const hear = ({ data }) => { const header = new DataView(data); " +
                "if (header.getUint32(0, true) !== $id) return; sunshineAsk.removeEventListener('message', hear); " +
                "window.answer = [header.getUint32(4, true), ...new Uint8Array(data.slice(8, 11))].join(' '); }; " +
                "sunshineAsk.addEventListener('message', hear); sunshineAsk.postMessage('get $id $path'); }",
        )
        return waitFor("the answer to $path") { phone.page("window.answer") as? String }
    }

    /** E09-REQ-16, REG-1, REG-7: what the page asks for, whichever map it shows. */
    @Test
    fun aTileOfTheWinterMapComesFromTheNetworkAndThenFromTheStorage() {
        fun bytes() = (phone.page("window.sunshineRegions.bytes.winter") as Number).toInt()
        val tile = "winter/12/2138/1446"
        val (network, storage, unavailable) = listOf("0 255 216 255", "1 255 216 255", "3")
        launchMap()
        assertEquals(unavailable to 0, answerTo("stored/$tile") to bytes())
        // Its time has run out when it arrives.
        TileServer.rule("headers" to mapOf("Cache-Control" to "max-age=0"))
        assertEquals(network, answerTo("tiles/$tile"))
        waitUntil("its bytes", 10) { bytes() > 0 }
        Phone.disconnect()
        assertEquals(listOf(storage, storage), listOf("tiles", "stored").map { answerTo("$it/$tile") })
        assertEquals(listOf("/12/2138/1446.jpeg"), TileServer.winterLog().map { it.path })
        phone.page("sunshineClearTiles.postMessage('')")
        waitUntil("no bytes", 10) { bytes() == 0 }
        assertEquals(unavailable, answerTo("stored/$tile"))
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
