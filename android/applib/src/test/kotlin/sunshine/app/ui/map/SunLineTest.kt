package sunshine.app.ui.map

import androidx.compose.ui.geometry.Rect
import org.junit.Assert.assertEquals
import org.junit.Test
import sunshine.app.testhook.SunshineValues
import sunshine.core.StepState

/**
 * The sun line's length (INFO-10): two ninths of the map's shorter side, stopping before the floating
 * elements and the map's edge with the symbol and its clearance; and its style and symbol by state.
 */
class SunLineTest {
    /** A map of 400 × 850 pt at 2 px a pt; the symbol's radius 16 px and a clearance of 8 px. */
    private val w = 800f
    private val h = 1700f
    private val radius = 16f
    private val clearance = 8f

    private fun length(azimuth: Double, obstacles: List<Rect> = emptyList(), width: Float = w, height: Float = h): Float =
        sunLineLengthPx(width, height, azimuth, obstacles, radius, clearance)

    @Test
    fun withNothingInTheWayItIsTwoNinthsOfTheShorterSide() {
        for (azimuth in listOf(0.0, 45.0, 90.0, 127.0, 180.0, 270.0, 359.0)) {
            assertEquals("$azimuth°", 800f * 2 / 9, length(azimuth), 0.01f)
        }
        assertEquals("landscape", 800f * 2 / 9, length(90.0, width = 1700f, height = 800f), 0.01f)
    }

    @Test
    fun itStopsBeforeAPanelBelowWithTheSymbolAndItsClearance() {
        val panel = Rect(0f, 1000f, 800f, 1700f)
        // The centre is at 850 px: the symbol's centre stops 24 px above the panel's top.
        assertEquals(1000f - 850f - radius - clearance, length(180.0, listOf(panel)), 0.01f)
        // Sideways it passes the panel.
        assertEquals(800f * 2 / 9, length(90.0, listOf(panel)), 0.01f)
    }

    @Test
    fun itStopsBeforeAControlAboveAlongASlantedRay() {
        val toggle = Rect(16f, 100f, 500f, 700f)
        val l = length(0.0, listOf(toggle))
        assertEquals(850f - 700f - radius - clearance, l, 0.01f)
        // At 45° to the right the ray enters the grown box through its right side: x = 524 at 124 px right of the centre.
        val slanted = length(315.0, listOf(Rect(16f, 100f, 300f, 800f)))
        assertEquals(((400f - 300f - radius - clearance) / Math.sin(Math.toRadians(45.0))).toFloat(), slanted, 0.01f)
    }

    @Test
    fun itStaysInsideTheMapAndIgnoresABoxThatHoldsTheCrosshair() {
        // A short map: the edge comes first.
        assertEquals(40f - radius - clearance, length(0.0, width = 800f, height = 80f), 0.01f)
        val around = Rect(300f, 800f, 500f, 900f)
        assertEquals(800f * 2 / 9, length(180.0, listOf(around)), 0.01f)
        val behind = Rect(0f, 0f, 800f, 300f)
        assertEquals("a box behind the line does not shorten it", 800f * 2 / 9, length(180.0, listOf(behind)), 0.01f)
    }

    @Test
    fun theStyleAndTheSymbolFollowTheBadgesState() {
        assertEquals(SunshineValues.SOLID, sunLineStyle(StepState.SUN))
        assertEquals(SunshineValues.DASHED, sunLineStyle(StepState.SHADE))
        assertEquals(SunshineValues.DASHED, sunLineStyle(StepState.NIGHT))
        assertEquals(SunshineValues.DOTTED, sunLineStyle(StepState.UNKNOWN))
        assertEquals(SunshineValues.DOTTED, sunLineStyle(StepState.NOT_COMPUTED))
        assertEquals(SunshineValues.SUN, symbolFillOf(StepState.SUN))
        assertEquals(SunshineValues.EMPTY, symbolFillOf(StepState.SHADE))
        assertEquals(SunshineValues.NIGHT, symbolFillOf(StepState.NIGHT))
        assertEquals(SunshineValues.HATCHED, symbolFillOf(StepState.UNKNOWN))
        assertEquals(SunshineValues.FOG, symbolFillOf(StepState.NOT_COMPUTED))
    }
}
