package com.sunshine.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.sunshine.app.Phone.Companion.report
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitUntil
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** The page `Offline maps` in the app, and an area that was downloaded with it (section 3.8 of the spec). */
@RunWith(AndroidJUnit4::class)
class RegionTest : PhoneTest() {
    private val status: String?
        get() = phone.text(".region small")

    private val percent: Int
        get() = Regex("Downloading (\\d+) %").matchEntire(status ?: "")?.run { groupValues[1].toInt() } ?: -1

    private val dayAndSize = Regex("\\d{4}-\\d\\d-\\d\\d · [1-9]\\d* MiB")

    @Before
    fun prepare() = allowNotifications()

    @After
    fun endTheDownload() {
        Phone.connect()
        lateinit var regions: Regions
        onMain { regions = Sunshine.of(InstrumentationRegistry.getInstrumentation().targetContext).regions }
        val list = JSONObject(regions.content).getJSONArray("regions")
        for (i in 0 until list.length()) regions.delete(list.getJSONObject(i).getLong("id"))
        waitUntil("the end of the download") { !regions.isUnfinished }
    }

    private fun openPage() {
        openSettings()
        open("offlineMaps", "Offline maps")
    }

    /** What the user sees of a place: its height, when the sun shines there, and a spot of the map. */
    private fun place() = listOf(phone.altitude, periods, "${phone.colourAt(phone.picture(), phone.width / 2 - 30, phone.freeMap + 30)}")

    /** E07-REQ-01, E07-REQ-03, E07-REQ-06 to E07-REQ-08, E07-REQ-11, E07-REQ-14 */
    @Test
    fun aDownloadedAreaIsThereWithoutANetwork() {
        keepSettings("tiles" to true)
        launchAtInterlaken(zoom = 15)
        tilesArrive()
        val online = place()
        openPage()
        phone.picture("offline-maps")
        val cost = phone.text(".note")!!
        val (mebibytes, minutes) = Regex(".*, about (\\d+) MiB, about (\\d+) min").matchEntire(cost)!!.destructured
        phone.tapOn(".primary")
        waitUntil("the reason", 10) { phone.text(".note") == "Added to the list below." }
        // What the page has already stored counts at once.
        waitUntil("a part of it", 90) { percent in 40..90 }
        phone.picture("offline-maps-downloading")
        val begun = System.currentTimeMillis()
        waitUntil("the end", 240) { dayAndSize.matches(status ?: "") }
        phone.rest()
        phone.picture("offline-maps-complete")
        report("Offline: $cost. Complete: $status after more than ${(System.currentTimeMillis() - begun) / 1000} s, requests: ${TileServer.log().size} and ${TileServer.elevationLog().size}, planned: $mebibytes MiB, $minutes min")
        // Nothing but the region is left.
        phone.page("sunshineClearTiles.postMessage('')")
        back()
        waitForFront("Settings")
        back()
        waitForFront("Map")
        Phone.disconnect()
        scenario.close()
        TileServer.reset()
        launch(INTERLAKEN)
        sunIsThere()
        waitUntil("the same place, $online and not ${place()}", 30) { place() == online }
        assertEquals("unavailable", 0, phone.debugCounts("unavailable").sum())
        phone.tapOn(".overlay-switch")
        waitUntil("the overlay", 90) { phone.page("document.querySelector('.overlay-switch').dataset.computing") == "false" }
        assertEquals("unavailable", 0, phone.debugCounts("unavailable").sum())
        phone.tapOn(".overlay-switch")
        assertEquals(emptyList<String>(), TileServer.everything().map { it.path })
        // From zoom 15.5 on, there are the images of zoom 16, enlarged. The tests' server answers without a network, too.
        TileServer.rule("path" to "^/17/", "status" to 500)
        repeat(2) {
            phone.doubleTap(phone.width / 2, phone.freeMap)
            phone.rest()
        }
        phone.picture("offline-region")
        val fog = listOf(0xe1, 0xe6, 0xeb)
        waitUntil("a map at zoom 17", 20) { phone.colourAt(phone.picture(), phone.width / 2 - 30, phone.freeMap + 30) != fog }
        assertEquals(emptyList<String>(), TileServer.everything().map { it.path }.filterNot { it.startsWith("/17/") })
    }

    private fun moveTheMap(whenever: String) {
        phone.tapOn(".pause")
        repeat(4) { i -> phone.fingers({ phone.width / 2 + (if (i % 2 == 0) 100 else -100) * (it - 0.5) to phone.freeMap }) }
        report("PAUSE $whenever: ${phone.longestPause} ms")
    }

    /** E07-REQ-15, E07-REQ-18, E07-REQ-32, E07-REQ-34. A simulated phone is slower than a real one, so that its pauses are only reported. */
    @Test
    fun aRegionIsRenamedAndDeletedAndStaysOverARestart() {
        keepSettings("timings" to true)
        launchAtInterlaken(zoom = 15)
        tilesArrive()
        moveTheMap("while the map moves")
        openPage()
        phone.tapOn(".primary")
        waitUntil("the download", 30) { percent >= 0 }
        // So slow, it lasts longer than all that follows.
        TileServer.rule("delay" to 1500)
        back()
        waitForFront("Settings")
        back()
        waitForFront("Map")
        moveTheMap("while the map moves and a region downloads")
        openPage()
        phone.tapOn("[aria-label=\"Rename region\"]")
        waitUntil("the dialog", 10) { phone.page("document.querySelector('dialog input') === document.activeElement") == true }
        phone.rest()
        phone.picture("rename")
        phone.page("{ const input = document.querySelector('dialog input'); input.setSelectionRange(0, input.value.length); }")
        shell("input text Harder")
        waitUntil("the text", 20) { phone.page("document.querySelector('dialog input').value") == "Harder" }
        shell("input keyevent KEYCODE_ENTER")
        waitUntil("the new name", 20) { phone.text(".region button")?.startsWith("Harder") == true }
        scenario.recreate()
        waitUntil("the page as it was", 60) { front == "Offline maps" && phone.text(".region button")?.startsWith("Harder") == true }
        val before = percent
        scenario.close()
        launch(INTERLAKEN)
        openPage()
        waitUntil("the region", 20) { phone.text(".region button")?.startsWith("Harder") == true && percent >= before }
        phone.tapOn("[aria-label=\"Delete region\"]")
        waitUntil("the question", 10) { phone.text("dialog h2") == "Delete the offline region Harder?" }
        phone.rest()
        phone.picture("delete")
        phone.tapOn("dialog .destructive")
        waitUntil("an empty list", 10) { phone.text(".none") == "No offline regions yet" }
        val requests = TileServer.everything().size
        Thread.sleep(2000)
        // One of them may have been on its way.
        assertTrue(TileServer.everything().size <= requests + 2)
    }
}
