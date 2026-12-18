package sunshine.jvm.device

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.view.View
import android.view.WindowManager
import android.view.inspector.WindowInspector
import kotlin.math.roundToInt
import sunshine.harness.device.Device

/**
 * The screen on the JVM (design D6.2, spike S6). Robolectric's own screenshot draws every window
 * at the top left and without the dimming behind a dialog, so the shot is composed here from each
 * window's own drawing. **This composition is a model** (STEPS.md 4.8) of what the platform's
 * compositor shows; on the emulator the shot is the platform's own (`UiAutomation`).
 *
 * The model:
 *
 * - **The screen** is the display's size in px (its metrics, which turn with a rotation). Where no
 *   window draws, it is black.
 * - **The windows** are every window of the app's process that the platform holds
 *   (`WindowInspector.getGlobalWindowViews`), bottom to top in the order in which they were added:
 *   the activity's window, then dialogs and popups. Each draws itself (its root view's software
 *   drawing, the window's background included) at its place on the screen.
 * - **The place of a window** is its frame as the platform lays it out: its layout parameters'
 *   gravity, size, offsets and margins, inside the display less the insets that the window fits
 *   (`fitInsetsTypes`, `fitInsetsSides`). Robolectric computes that frame itself (its window
 *   session applies `Gravity.apply` to the window's requested size) when the system property
 *   `robolectric.windowManager.useRequestedSize` is true, which this part sets for the whole
 *   run; otherwise it gives every window the whole display and puts a dialog at the top left.
 *   With it, the semantics tree, the touches that the harness injects and this shot all place a
 *   dialog where the platform does: a 464 × 264 px dialog on the 800 × 1700 px screen of the
 *   default profile is centred between the status bar and the navigation bar, at (168, 694).
 * - **The dimming** of a window with `FLAG_DIM_BEHIND`: everything below it is covered with black
 *   at the window's `dimAmount` before it is drawn (the platform's dim layer, which spans the
 *   display).
 * - **The system bars** take the areas that the device profile's insets give (package 08's model
 *   in `JvmWindow`: the status bar 24 dp at the top, gesture navigation's bar 24 dp at the bottom,
 *   32 dp on a large screen). The app's window draws edge to edge under them, so what is
 *   drawn there is the window's own drawing, together with what the platform's `DecorView` draws
 *   for the bars: Robolectric's `DecorView` still draws the navigation bar's contrast scrim (white
 *   at 90 % over the window), which the emulator's gesture navigation does not; no step reads the
 *   bars' area (it lies outside the safe area). The bars' own content (the clock, the
 *   status icons, the navigation buttons) belongs to the platform's windows and is not drawn: no
 *   step reads it, and a check that needs it runs on the emulator.
 * - **Not modelled:** rounded display corners, a display cutout, the keyboard's window (the JVM has
 *   no on-screen keyboard; `Controls.keyboardShown` models it), toasts and the platform's own
 *   windows.
 */
class JvmScreen(private val device: JvmDevice) : Device.Screen {
    init {
        // The windows' frames by their layout parameters (see above). Read by Robolectric's window
        // session at every relayout, so it holds for every window of the run from now on.
        System.setProperty(REQUESTED_SIZE, "true")
    }

    private val metrics get() = device.process.app.resources.displayMetrics

    override fun shot(): Bitmap = compose(windows(), widthPx, heightPx)

    override val widthPx: Int get() = metrics.widthPixels

    override val heightPx: Int get() = metrics.heightPixels

    override val density: Float get() = metrics.density

    /** The system bars' insets of the device profile's model (package 08: `JvmWindow.insetsPx`). */
    override val insets: Device.InsetsPx get() = device.window.insetsPx()

    /** One window as the composition reads it: its root view, its place on the screen and its dimming. */
    data class Window(val view: View, val left: Int, val top: Int, val dimBehind: Float?)

    companion object {
        /** Robolectric's switch that lays out each window by its requested size and its gravity. */
        const val REQUESTED_SIZE = "robolectric.windowManager.useRequestedSize"

        /** Every window that the platform holds, bottom to top, with its place and its dimming. */
        fun windows(): List<Window> = WindowInspector.getGlobalWindowViews().filter { it.isAttachedToWindow && it.isShown }.map {
            val at = IntArray(2)
            it.getLocationOnScreen(at)
            val lp = it.layoutParams as? WindowManager.LayoutParams
            val dim = lp?.takeIf { p -> p.flags and WindowManager.LayoutParams.FLAG_DIM_BEHIND != 0 }?.dimAmount
            Window(it, at[0], at[1], dim)
        }

        /**
         * The screen of [widthPx] × [heightPx] px with [windows] drawn on it, bottom to top: black
         * where none draws, each window dimming what lies below it when it asks to.
         */
        fun compose(windows: List<Window>, widthPx: Int, heightPx: Int): Bitmap {
            val bitmap = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            canvas.drawColor(Color.BLACK)
            for (w in windows) {
                w.dimBehind?.let { amount ->
                    val alpha = (amount.coerceIn(0f, 1f) * 255f).roundToInt()
                    if (alpha > 0) canvas.drawColor(Color.argb(alpha, 0, 0, 0))
                }
                if (w.view.width <= 0 || w.view.height <= 0) continue
                val saved = canvas.save()
                canvas.translate(w.left.toFloat(), w.top.toFloat())
                canvas.clipRect(0, 0, w.view.width, w.view.height)
                w.view.draw(canvas)
                canvas.restoreToCount(saved)
            }
            return bitmap
        }
    }
}
