package sunshine.harness.stub

import androidx.compose.ui.geometry.Offset
import org.junit.Assert.assertEquals
import org.junit.Test

/** How the stub's stand-in writes the paths and numbers of what arrived (package 09). */
class StubGesturesTest {
    @Test
    fun aPathKeepsOnlyItsCorners() {
        // Points on a straight line and repeated points are left out.
        assertEquals(
            listOf(Offset(0f, 0f), Offset(20f, 0f), Offset(20f, 10f)),
            StubGestures.corners(listOf(Offset(0f, 0f), Offset(10f, 0f), Offset(20f, 0f), Offset(20f, 0f), Offset(20f, 10f)))
        )
        // A turn back is a corner.
        assertEquals(
            listOf(Offset(0f, 0f), Offset(0f, 34f), Offset(0f, 10f)),
            StubGestures.corners(listOf(Offset(0f, 0f), Offset(0f, 10f), Offset(0f, 34f), Offset(0f, 10f)))
        )
        assertEquals(listOf(Offset(3f, 4f)), StubGestures.corners(listOf(Offset(3f, 4f), Offset(3f, 4f))))
    }

    @Test
    fun numbersAreRoundedToATenth() {
        assertEquals("2.3", StubGestures.num(2.25))
        assertEquals("0", StubGestures.num(-0.04))
        assertEquals("12", StubGestures.num(12.0))
        assertEquals("1875", StubGestures.num(1875.0))
        assertEquals("-150", StubGestures.num(-150f))
    }
}
