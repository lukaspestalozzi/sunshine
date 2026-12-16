package sunshine.app.ui.pages

import org.junit.Assert.assertEquals
import org.junit.Test

/** The stop under the finger on a page's slider ([stopAt]). */
class PageSliderTest {
    private val opacity = 20f..90f

    @Test
    fun theEndsOfTheThumbsTravelAreTheFirstAndTheLastStop() {
        assertEquals(20f, stopAt(4f, 736f, 4f, opacity, 6), 0f)
        assertEquals(90f, stopAt(732f, 736f, 4f, opacity, 6), 0f)
    }

    @Test
    fun beyondTheThumbsTravelTheEndStopsHold() {
        assertEquals(20f, stopAt(0f, 736f, 4f, opacity, 6), 0f)
        assertEquals(20f, stopAt(-50f, 736f, 4f, opacity, 6), 0f)
        assertEquals(90f, stopAt(736f, 736f, 4f, opacity, 6), 0f)
        assertEquals(90f, stopAt(900f, 736f, 4f, opacity, 6), 0f)
    }

    @Test
    fun theStopChangesHalfwayBetweenTwoStops() {
        // Stops every 104 px from 4 px: 20 % at 4, 30 % at 108; halfway at 56.
        assertEquals(20f, stopAt(55.9f, 736f, 4f, opacity, 6), 0f)
        assertEquals(30f, stopAt(56.1f, 736f, 4f, opacity, 6), 0f)
        assertEquals(80f, stopAt(679.9f, 736f, 4f, opacity, 6), 0f)
        assertEquals(90f, stopAt(680.1f, 736f, 4f, opacity, 6), 0f)
    }

    @Test
    fun anIndexSliderGivesWholeIndices() {
        // Eight cell sizes: indices 0 to 7.
        val stops = (0..70).map { stopAt(it * 10f, 700f, 0f, 0f..7f, 6) }.distinct()
        assertEquals((0..7).map { it.toFloat() }, stops)
    }

    @Test
    fun aSliderWithoutRoomShowsItsFirstStop() {
        assertEquals(20f, stopAt(3f, 8f, 4f, opacity, 6), 0f)
    }
}
