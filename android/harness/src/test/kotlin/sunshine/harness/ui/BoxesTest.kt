package sunshine.harness.ui

import androidx.compose.ui.geometry.Rect
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The geometry of the layout steps (124 to 131, 226 to 229), in pt with ±0.5 pt (STEPS.md 6.11). */
class BoxesTest {
    private val a = Rect(0f, 0f, 48f, 48f)

    @Test
    fun theSeparationIsTheLargerGapOrTheOverlapNegated() {
        assertEquals(12f, Boxes.separation(a, Rect(0f, 60f, 48f, 108f)), 0f)
        assertEquals(12f, Boxes.separation(Rect(60f, 10f, 70f, 20f), a), 0f)
        assertEquals(0f, Boxes.separation(a, Rect(48f, 0f, 96f, 48f)), 0f)
        assertEquals(-8f, Boxes.separation(a, Rect(40f, 10f, 90f, 20f)), 0f)
    }

    @Test
    fun theGapOnASideIsNegativeWhenTheBoxReachesPastTheEdge() {
        val b = Rect(0f, 60f, 48f, 108f)
        assertEquals(12f, Boxes.gapOn(a, "above", b), 0f)
        assertEquals(-108f, Boxes.gapOn(b, "above", a), 0f)
        assertEquals(12f, Boxes.gapOn(b, "below", a), 0f)
        assertEquals(10f, Boxes.gapOn(a, "left of", Rect(58f, 0f, 70f, 10f)), 0f)
        assertEquals(10f, Boxes.gapOn(Rect(58f, 0f, 70f, 10f), "right of", a), 0f)
    }

    @Test
    fun boxesOverlapOnlyBeyondTheTolerance() {
        assertFalse(Boxes.overlap(a, Rect(48f, 0f, 96f, 48f)))
        assertFalse(Boxes.overlap(a, Rect(47.6f, 0f, 96f, 48f)))
        assertTrue(Boxes.overlap(a, Rect(47f, 0f, 96f, 48f)))
    }

    @Test
    fun insideWithAMarginWithinTheTolerance() {
        val safe = Rect(0f, 24f, 400f, 802f)
        assertTrue(Boxes.inside(safe, Rect(16f, 40f, 216f, 72f), 16f))
        assertTrue(Boxes.inside(safe, Rect(16f, 39.6f, 216f, 72f), 16f))
        assertFalse(Boxes.inside(safe, Rect(16f, 40f, 216f, 72f), 20f))
        assertFalse(Boxes.inside(safe, Rect(16f, 10f, 116f, 30f)))
    }

    @Test
    fun theSameBoxesWithinTheTolerance() {
        assertTrue(Boxes.same(a, Rect(0.4f, -0.4f, 48.5f, 47.5f)))
        assertFalse(Boxes.same(a, Rect(0.6f, 0f, 48f, 48f)))
    }

    @Test
    fun roundedSwatchesLeaveTheirCornersOut() {
        val swatch = Rect(0f, 0f, 48f, 32f)
        assertTrue(Pixels.insideRounded(24f, 16f, swatch))
        assertFalse(Pixels.insideRounded(0.5f, 0.5f, swatch))
        assertTrue(Pixels.insideRounded(8f, 0.5f, swatch))
        assertFalse(Pixels.insideRounded(49f, 16f, swatch))
    }

    @Test
    fun theDistanceToASegment() {
        val a = androidx.compose.ui.geometry.Offset(0f, 0f)
        val b = androidx.compose.ui.geometry.Offset(10f, 0f)
        assertEquals(3f, Pixels.distanceToSegment(androidx.compose.ui.geometry.Offset(5f, 3f), a, b), 1e-6f)
        assertEquals(5f, Pixels.distanceToSegment(androidx.compose.ui.geometry.Offset(13f, 4f), a, b), 1e-6f)
    }
}
