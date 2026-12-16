package sunshine.jvm.device

import android.app.Dialog
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import androidx.activity.ComponentActivity
import kotlin.math.abs
import kotlin.math.roundToInt
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.harness.app.HarnessApplication
import sunshine.harness.device.Device

/**
 * The composed screen of the JVM (design D6.2, spike S6): every window at the place that its layout
 * parameters give it, a dialog's dimming over what lies below it, the system bars as the profile's
 * insets say. The activity shows four stripes of known colours; a platform dialog shows a green
 * block over them.
 */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w400dp-h850dp-xhdpi", application = HarnessApplication::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class JvmScreenTest {
    private lateinit var device: JvmDevice

    @Before
    fun setUp() {
        device = JvmDevice()
        device.window.prepare()
    }

    @After
    fun tearDown() {
        device.window.finish()
    }

    private fun idle() = shadowOf(Looper.getMainLooper()).idle()

    /** Four vertical stripes of 200 px, [STRIPES] from left to right, over the whole window. */
    private class Stripes(context: Context) : View(context) {
        private val paint = Paint()

        override fun onDraw(canvas: Canvas) {
            for ((i, colour) in STRIPES.withIndex()) {
                paint.color = colour
                canvas.drawRect(i * 200f, 0f, (i + 1) * 200f, height.toFloat(), paint)
            }
        }
    }

    private fun activity(): ComponentActivity {
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        activity.setContentView(Stripes(activity))
        idle()
        return activity
    }

    private fun rgb(b: Bitmap, x: Int, y: Int): Int = b.getPixel(x, y) and 0xFFFFFF

    @Test
    fun theActivityFillsTheScreenAndTheBarsAreTheProfilesInsets() {
        activity()
        val screen = device.screen
        val shot = screen.shot()
        assertEquals(800, shot.width)
        assertEquals(1700, shot.height)
        assertEquals(2f, screen.density)
        assertEquals(Device.InsetsPx(top = 48, bottom = 96, left = 0, right = 0), screen.insets)
        for ((i, colour) in STRIPES.withIndex()) assertEquals(colour and 0xFFFFFF, rgb(shot, i * 200 + 100, 850))
        // The status bar is transparent over the window, which draws edge to edge under it.
        assertEquals(STRIPES[0] and 0xFFFFFF, rgb(shot, 100, 10))
        // The navigation bar's area holds the platform's contrast scrim, lighter than the window.
        val under = rgb(shot, 100, 1700 - 10)
        assertNotEquals(STRIPES[0] and 0xFFFFFF, under)
        for (shift in intArrayOf(16, 8, 0)) assertTrue((under shr shift and 0xFF) >= (STRIPES[0] shr shift and 0xFF))
    }

    @Test
    fun aDialogIsPlacedByItsGravityAndDimsWhatLiesBelowIt() {
        val activity = activity()
        val dialog = Dialog(activity)
        dialog.setContentView(View(activity).apply { setBackgroundColor(Color.GREEN) }, ViewGroup.LayoutParams(400, 200))
        dialog.show()
        idle()
        val windows = JvmScreen.windows()
        assertEquals(2, windows.size)
        val top = windows[1]
        val lp = top.view.layoutParams as WindowManager.LayoutParams
        assertTrue(lp.flags and WindowManager.LayoutParams.FLAG_DIM_BEHIND != 0)
        assertEquals(lp.dimAmount, top.dimBehind)
        // Centred horizontally on the screen, vertically between the status bar and the navigation bar.
        val w = top.view.width
        val h = top.view.height
        assertEquals((800 - w) / 2, top.left)
        assertEquals(48 + (1700 - 48 - 96 - h) / 2, top.top)
        val shot = device.screen.shot()
        assertEquals(Color.GREEN and 0xFFFFFF, rgb(shot, top.left + w / 2, top.top + h / 2))
        // Outside the dialog every stripe is darkened by the dim amount, nothing else changes.
        for ((i, colour) in STRIPES.withIndex()) {
            val dimmed = rgb(shot, i * 200 + 100, 300)
            for (shift in intArrayOf(16, 8, 0)) {
                val expected = ((colour shr shift and 0xFF) * (1f - lp.dimAmount)).roundToInt()
                assertTrue("stripe $i: ${Integer.toHexString(dimmed)}", abs((dimmed shr shift and 0xFF) - expected) <= 1)
            }
        }
        dialog.dismiss()
        idle()
        assertEquals(1, JvmScreen.windows().size)
        assertEquals(STRIPES[1] and 0xFFFFFF, rgb(device.screen.shot(), 300, 300))
    }

    @Test
    fun whereNoWindowDrawsTheScreenIsBlack() {
        val shot = JvmScreen.compose(emptyList(), 20, 10)
        assertEquals(Color.BLACK, shot.getPixel(5, 5))
    }

    private companion object {
        val STRIPES = intArrayOf(0xFF3A6496.toInt(), 0xFFFFC400.toInt(), 0xFFE1E6EB.toInt(), 0xFF14202B.toInt())
    }
}
