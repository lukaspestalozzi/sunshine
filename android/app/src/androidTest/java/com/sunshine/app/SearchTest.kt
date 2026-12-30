package com.sunshine.app

import android.app.UiAutomation
import android.os.Build
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.Lifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.sunshine.app.Phone.Companion.report
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitUntil
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/** The search on a phone: its keyboard, the way to the server, and what the phone keeps of it. */
@RunWith(AndroidJUnit4::class)
class SearchTest : PhoneTest() {
    private val isOpen: Boolean
        get() = phone.page("document.querySelector('.search').inert") == false

    private val field: String?
        get() = phone.page("document.querySelector('.search input').value") as? String

    private val hasFocus: Boolean
        get() = phone.page("document.activeElement === document.querySelector('.search input')") == true

    /** The titles in the list. */
    private val titles: List<String>
        get() {
            val all = phone.page("[...document.querySelectorAll('.search .row > span')].map((row) => row.firstChild.textContent).join('|')")
            return (all as String).split('|').filter(String::isNotEmpty)
        }

    private val status: String?
        get() = phone.text(".search [role=status]")

    /** How far the keyboard reaches up from the lower edge of the window, in pt. */
    private val keyboard: Double
        get() {
            var height = 0
            scenario.onActivity {
                height = ViewCompat.getRootWindowInsets(it.window.decorView)!!.getInsets(WindowInsetsCompat.Type.ime()).bottom
            }
            return height / phone.density.toDouble()
        }

    private fun openSearch() {
        phone.tapOn(".open-search")
        waitUntil("the search", 10) { isOpen && hasFocus }
        waitUntil("the keyboard", 20) { keyboard > 100 }
        phone.rest()
    }

    private fun waitForMap() {
        waitUntil("the map", 10) { !isOpen }
        waitUntil("the keyboard to go", 20) { keyboard == 0.0 }
        phone.rest()
    }

    /** Types as a keyboard does, letter by letter. A space is `%s`. */
    private fun type(text: String) = shell("input text $text")

    private fun find(text: String, first: String = text) {
        type(text)
        waitUntil("$first", 20) { titles.firstOrNull() == first }
    }

    private fun launchNear() {
        keep("state", """{"view":{"lat":46.58,"lon":7.964,"zoom":14}}""")
        launch("46.5800° N, 7.9640° E")
    }

    private val context = InstrumentationRegistry.getInstrumentation().targetContext

    private fun speak(language: String) {
        if (Build.VERSION.SDK_INT >= 33) shell("cmd locale set-app-locales ${context.packageName} --user 0 --locales $language")
    }

    @After
    fun speakEnglish() = speak("en-US")

    /** E05-REQ-01, E05-REQ-08, E05-REQ-14, E05-REQ-21, E05-REQ-23, E05-REQ-34, E05-REQ-37 */
    @Test
    fun aPlaceIsFoundWithTheKeyboardAndThenLiesUnderTheCrosshair() {
        speak("fr-CH")
        launchNear()
        choose(15, 30)
        val (time, height, crosshair) = Triple(time, phone.height, phone.box(".crosshair", "top"))
        openSearch()
        assertEquals("", field)
        phone.picture("search")
        assertEquals("the page as high as before", height, phone.height, 0.0)
        assertEquals(crosshair, phone.box(".crosshair", "top"), 0.0)
        type("%sLauter%s%sBRUNNEN%s")
        waitUntil("no place", 20) { status == "No places found" }
        phone.tapOn(".search .clear")
        waitUntil("an empty field", 10) { field == "" && hasFocus }
        assertTrue("the keyboard stays", keyboard > 100)

        find("lau", "Lauterbrunnen")
        val centre = "lat=46.6&lon=8.0&limit=10&lang=default"
        assertEquals(listOf("q=lauter%20brunnen&$centre", "q=lau&$centre"), TileServer.searchLog())
        phone.rest()
        phone.picture("search-lau")
        assertTrue("$titles", titles.size > 5)
        // The last line can be read above the keyboard.
        phone.page("document.querySelector('.search').scrollTo(0, 10000)")
        phone.rest()
        assertTrue(phone.box(".search .found", "bottom") <= phone.height - keyboard + 1)
        phone.picture("search-end")
        phone.page("document.querySelector('.search').scrollTo(0, 0)")
        phone.rest()

        phone.tapOn(".search .row")
        waitForMap()
        assertEquals("46.5939° N, 7.9078° E", phone.coordinates)
        assertEquals(time, this.time)
        phone.picture("search-chosen")
    }

    /** E05-REQ-03, E05-REQ-05, VIEW-4 */
    @Test
    fun theKeyboardGoesFirstAndTheTurnedPhoneKeepsTheList() {
        launchNear()
        openSearch()
        find("lau", "Lauterbrunnen")
        val before = titles
        Phone.turn(UiAutomation.ROTATION_FREEZE_90)
        waitUntil("the phone on its side") { phone.width > phone.height }
        phone.rest()
        phone.picture("search-side")
        assertEquals("lau" to before, field to titles)
        Phone.turn(UiAutomation.ROTATION_FREEZE_0)
        waitUntil("the phone upright again") { phone.width < phone.height }
        phone.rest()
        assertEquals("lau" to before, field to titles)
        // The key of the keyboard that searches makes room for the list.
        if (keyboard == 0.0) phone.tapOn(".search input")
        waitUntil("the keyboard", 20) { keyboard > 100 }
        shell("input keyevent KEYCODE_ENTER")
        waitUntil("the keyboard to go", 20) { keyboard == 0.0 }
        assertEquals(true to before, isOpen to titles)
        phone.tapOn(".search input")
        waitUntil("the keyboard", 20) { keyboard > 100 }
        back()
        waitUntil("the keyboard to go", 20) { keyboard == 0.0 }
        phone.rest()
        assertEquals(true to "lau", isOpen to field)
        back()
        waitForMap()
        assertEquals("46.5800° N, 7.9640° E", phone.coordinates)
        assertEquals(Lifecycle.State.RESUMED, scenario.state)
        assertEquals(1, TileServer.searchLog().size)
    }

    /** E05-REQ-07, E05-REQ-10, E05-REQ-11, E05-REQ-24, E05-REQ-27 to E05-REQ-31, E05-REQ-36 */
    @Test
    fun whatWasFoundIsThereAfterARestartAndWithoutANetwork() {
        launchNear()
        openSearch()
        find("oeschinensee", "Oeschinensee")
        phone.tapOn(".search .row")
        waitForMap()
        assertEquals("46.4985° N, 7.7268° E", phone.coordinates)
        openSearch()
        type("lobhorn")
        waitUntil("no place", 20) { status == "No places found" }
        phone.tapOn(".search .back")
        waitForMap()

        scenario.close()
        launch("46.4985° N, 7.7268° E")
        openSearch()
        waitUntil("the recent entries", 10) { titles == listOf("lobhorn", "Oeschinensee") }
        assertEquals("Recent", phone.text(".search h2"))
        phone.picture("search-recent")
        phone.tapOn(".search .row")
        waitUntil("the text", 10) { field == "lobhorn" && status == "No places found" }
        phone.tapOn(".search .clear")

        try {
            Phone.disconnect()
            TileServer.reset()
            type("oe")
            waitUntil("the saved place", 10) { titles.firstOrNull() == "Oeschinensee" }
            // The count is for a screen reader alone.
            val found = if (titles.size == 1) "1 place found" else "${titles.size} places found"
            assertEquals("Offline · showing saved places$found", status)
            phone.picture("search-offline")
            phone.tapOn(".search .clear")
            type("davos")
            waitUntil("no saved place", 10) { status == "Offline · showing saved placesNo places found" }
            assertEquals(emptyList<String>(), TileServer.searchLog())
            TileServer.rule("path" to "^/api/", "status" to 500)
        } finally {
            Phone.connect()
        }
        waitUntil("the failure", 20) { status == "Search unavailable · showing saved placesNo places found" }
        phone.rest()
        assertEquals("a single question", 1, TileServer.searchLog().size)

        // Neither the backup nor another folder has a place (E05-REQ-31).
        val files = context.dataDir.walk().filter { it.isFile && "app_webview" !in it.path && "cache" !in it.path }
        val (inside, outside) = files.partition { it.startsWith(context.noBackupFilesDir) }
        fun List<java.io.File>.know(name: String) = any { name in it.readBytes().toString(Charsets.UTF_8) }
        assertEquals(true to false, inside.know("Oeschinensee") to outside.know("Oeschinensee"))
    }

    /** E05-REQ-06, E05-REQ-28 */
    @Test
    fun aReturnAfterAndroidHasEndedTheAppOpensAnEmptySearch() {
        launchNear()
        openSearch()
        type("lobhorn")
        waitUntil("the text", 10) { field == "lobhorn" }
        phone.page("window.before = 'the same page'")
        scenario.recreate()
        waitUntil("a new page") { phone.page("window.before === undefined") == true && isOpen && hasFocus }
        phone.rest()
        assertEquals("", field)
        assertEquals("Nothing was recorded", emptyList<String>(), titles)
        if (keyboard > 0) back()
        waitUntil("the keyboard to go", 20) { keyboard == 0.0 }
        phone.rest()
        back()
        waitForMap()
        assertEquals("46.5800° N, 7.9640° E", phone.coordinates)
    }

    /** E05-REQ-32, E05-REQ-33 */
    @Test
    fun theSettingsOfTheSearch() {
        launchNear()
        phone.startScreenReader()
        openSearch()
        find("lau", "Lauterbrunnen")
        phone.tapOn(".search .back")
        waitForMap()
        phone.tapOn(".open-settings")
        phone.rest()
        fun value() = phone.text("[data-opens=reuseSearches] small")
        assertEquals("30 days", value())
        phone.page("document.querySelector('[data-opens=reuseSearches]').scrollIntoView({ block: 'center' })")
        phone.tapOn("[data-opens=reuseSearches]")
        waitUntil("the dialog", 10) { phone.text("dialog h2") == "Reuse searches for" }
        phone.rest()
        phone.tapOn("dialog .row:nth-child(1)")
        waitUntil("the choice", 10) { value() == "1 hour" }
        phone.rest()
        phone.pick("Clear saved places")
        waitUntil("the message", 10) { phone.page("document.querySelectorAll('.action small')[1].textContent") == "Saved places cleared" }
        phone.picture("search-settings")
        scenario.close()

        launchNear()
        assertEquals("1 hour", value())
        openSearch()
        phone.rest()
        assertEquals(emptyList<String>(), titles)
        assertEquals("", status)
        // Nothing is there to answer it.
        TileServer.reset()
        find("lau", "Lauterbrunnen")
        assertEquals(1, TileServer.searchLog().size)
    }

    /** E05-REQ-37, INV-6 */
    @Test
    fun theLargestTextCanBeReadInFull() {
        shell("settings put system font_scale 2.0")
        launchNear()
        openSearch()
        phone.picture("largest-text-search")
        find("lau", "Lauterbrunnen")
        phone.rest()
        phone.picture("largest-text-search-lau")
        val cutOff =
            "[...document.querySelectorAll('.search :is(input, .row, .row *, .found p, .found a)')]" +
                ".filter((part) => { part.scrollIntoView({ block: 'center' }); const box = part.getBoundingClientRect(); " +
                "const isCut = getComputedStyle(part).display !== 'inline' && part.scrollWidth > part.clientWidth + 1; " +
                "return isCut || box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight - $keyboard })" +
                ".map((part) => part.textContent).join()"
        assertEquals("", phone.page(cutOff))
    }

    /** E05-REQ-39, INV-3: the time until the list has changed. The pauses are only reported, as this phone has no graphics chip. */
    @Test
    fun with20000SavedPlacesEachLetterHasItsListAtOnce() {
        val words = listOf("Alp", "Lauch", "Lauter", "Gross", "Chli", "Ober", "Unter", "Hinter", "Vorder", "Bären")
        val places =
            List(20_000) { i ->
                val title = "${words[i % 10]}${words[i / 10 % 10].lowercase()} ${words[i / 100 % 10]}horn $i"
                val position = mapOf("lat" to 45.8 + i % 200 / 100.0, "lon" to 6 + i / 5000.0)
                "N$i" to JSONObject(mapOf("id" to "N$i", "title" to title, "detail" to "peak · Bern/Berne, CH") + position).toString()
            }
        onMain { Sunshine.of(context).shelves.put(Shelf.PLACES, 20_000, places) }
        TileServer.rule("path" to "^/api/", "delay" to -1)
        launchNear()
        openSearch()
        type("l")
        waitUntil("the saved places") { titles.size == 10 }
        phone.page(
            """
            window.gaps = [];
            {
              let last = performance.now();
              const look = (now) => { gaps.push(now - last); last = now; requestAnimationFrame(look); };
              requestAnimationFrame(look);
            }
            """.trimIndent(),
        )
        val rounds =
            List(3) {
                phone.page("gaps.length = 0; window.slowest = undefined")
                phone.page(
                    """
                    (async () => {
                      const field = document.querySelector('.search input');
                      let slowest = 0;
                      for (let i = 1; i <= 10; i++) {
                        const text = 'lauter ober'.slice(0, i);
                        const start = performance.now();
                        field.value = text;
                        field.dispatchEvent(new InputEvent('input', { bubbles: true }));
                        const words = () => document.querySelector('.search .row > span')?.firstChild.textContent.toLowerCase().split(' ');
                        const isFound = () => text.trim().split(' ').every((part) => words()?.some((word) => word.startsWith(part)));
                        do await new Promise((resolve) => setTimeout(resolve)); while (!isFound());
                        slowest = Math.max(slowest, performance.now() - start);
                        await new Promise((resolve) => setTimeout(resolve, 200));
                      }
                      window.slowest = slowest;
                    })()
                    """.trimIndent(),
                )
                waitUntil("ten letters") { phone.page("window.slowest") != null }
                (phone.page("slowest") as Number).toInt() to (phone.page("Math.max(...gaps)") as Number).toInt()
            }
        report("SEARCH the slowest letter and the longest pause with 20 000 places: $rounds ms")
        assertTrue("$rounds", rounds.minOf { it.first } < 100)
    }
}
