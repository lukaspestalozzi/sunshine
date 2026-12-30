package com.sunshine.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

/** How often the page's process may end, without the page. */
@RunWith(AndroidJUnit4::class)
class PageEndsTest {
    private fun tooMany(vararg seconds: Int) = PageEnds().let { ends -> seconds.map { ends.areTooMany(it * 1000L) } }

    @Test
    fun theThirdEndWithin60SecondsIsOneTooMany() {
        assertEquals(listOf(false, false, true), tooMany(100, 101, 102))
        assertEquals(listOf(false, false, true), tooMany(100, 130, 160))
        assertEquals("The first one is too long ago", listOf(false, false, false, true), tooMany(100, 130, 161, 190))
        assertEquals("A few now and then", List(6) { false }, tooMany(0, 40, 80, 120, 160, 200))
    }

    @Test
    fun onlyTheOverlayChanges() {
        val changed = JSONObject(PageEnds.withoutOverlay("""{"coordinates":"LV95","overlayOpacity":40,"overlay":true}"""))
        assertEquals(listOf("LV95", 40, false), listOf("coordinates", "overlayOpacity", "overlay").map(changed::get))
        assertEquals(3, changed.length())
        for (text in listOf("", "null", "[]", "{")) assertEquals(text, PageEnds.withoutOverlay(text))
    }
}
