package sunshine.harness.ui

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color

/**
 * A copy of one window placed where the window lies on the screen (step 239 on the emulator,
 * design D6.2): the readers of the map take the tree's boxes in the screen's px, and a copy of
 * the app's window (`PixelCopy`) has the window's own px. A full-screen window at (0, 0) is the
 * screen already; any other is drawn at its place on a transparent screen, so that a pixel
 * outside the window is of no overlay class and no box of the window moves.
 */
object WindowShot {
    /** [copy] of a window whose top left corner lies at ([left], [top]) px on a screen of [width] × [height] px. */
    fun onScreen(copy: Bitmap, left: Int, top: Int, width: Int, height: Int): Bitmap {
        require(width > 0 && height > 0) { "a screen of $width × $height px" }
        if (left == 0 && top == 0 && copy.width == width && copy.height == height) return copy
        val screen = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        screen.eraseColor(Color.TRANSPARENT)
        Canvas(screen).drawBitmap(copy, left.toFloat(), top.toFloat(), null)
        copy.recycle()
        return screen
    }
}
