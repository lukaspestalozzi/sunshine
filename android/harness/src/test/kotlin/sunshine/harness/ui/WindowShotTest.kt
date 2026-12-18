package sunshine.harness.ui

import android.graphics.Bitmap
import android.graphics.Color
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode

/** Step 239 on the emulator: a copy of the app's window, placed in the screen's px. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class WindowShotTest {
    private fun filled(w: Int, h: Int, colour: Int): Bitmap =
        Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also { it.eraseColor(colour) }

    @Test
    fun aFullScreenWindowIsTheScreenAsItIs() {
        val copy = filled(8, 12, Color.WHITE)
        assertSame(copy, WindowShot.onScreen(copy, 0, 0, 8, 12))
    }

    @Test
    fun aWindowLowerOnTheScreenKeepsItsPixelsAtTheirScreenPlaces() {
        // The lower half of a split screen: the window starts 5 px down.
        val copy = filled(8, 6, Color.rgb(0x89, 0xA2, 0xC0))
        copy.setPixel(2, 1, Color.WHITE)
        val screen = WindowShot.onScreen(copy, 0, 5, 8, 12)
        assertEquals(8, screen.width)
        assertEquals(12, screen.height)
        assertEquals(Color.WHITE, screen.getPixel(2, 6))
        assertEquals(Color.rgb(0x89, 0xA2, 0xC0), screen.getPixel(0, 5))
        assertEquals(Color.rgb(0x89, 0xA2, 0xC0), screen.getPixel(7, 10))
        // Above the window nothing is drawn: transparent, of no overlay class.
        assertEquals(Color.TRANSPARENT, screen.getPixel(3, 4))
        assertTrue(copy.isRecycled)
    }

    @Test
    fun aFreeWindowIsCutAtTheScreensEdges() {
        val copy = filled(6, 6, Color.WHITE)
        val screen = WindowShot.onScreen(copy, 4, 8, 8, 12)
        assertEquals(Color.WHITE, screen.getPixel(4, 8))
        assertEquals(Color.WHITE, screen.getPixel(7, 11))
        assertEquals(Color.TRANSPARENT, screen.getPixel(3, 8))
    }
}
