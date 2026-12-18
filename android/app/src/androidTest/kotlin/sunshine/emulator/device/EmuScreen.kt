package sunshine.emulator.device

import android.graphics.Bitmap
import android.graphics.Point
import android.hardware.display.DisplayManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.util.DisplayMetrics
import android.view.Display
import android.view.PixelCopy
import android.view.WindowInsets
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import sunshine.harness.device.Device
import sunshine.harness.run.StepFailed
import sunshine.harness.ui.WindowShot

/**
 * The screen on the emulator (design D6.2): the platform's own screenshot of the whole display,
 * every window at its place, dialogs with their dimming and the system bars included
 * (`UiAutomation.takeScreenshot`), which the JVM run can only compose (spike S6). The size and the
 * density are the display's as the platform reports them now, after `wm size` and `wm density`
 * (risk R5: whether a shot then has the window's size is seen in CI first); the insets are those
 * of the app's window, as the platform dispatches them to it.
 *
 * A shot is of a still screen (STEPS.md 5.2: the platform's drawing, its window transitions and
 * the fade of the splash screen run on real time, and a step waits for them): shots are taken
 * until two in a row are equal, for at most [STILL_MS]; then the last one is read. The app's own
 * motions run on the test clock and stand still between frames, so a screen that never stands
 * still is one of the platform's (round 4: the splash screen's fade still veiled the app's first
 * frame, `docs/generation/android-emulator-rounds.md`, group A).
 *
 * Step 239's shot after a frame ([frameShot]) is a copy of the app's window instead: taken on the
 * main thread, which waits for it, right after the frame, so that no later frame is drawn first.
 * `PixelCopy` hands the copy to the window's render thread, which runs it after the frame that it
 * is drawing and reads the window's last queued buffer, the frame just drawn. The copy holds the
 * app's window only (no dialog of the platform, no system bar, which 6.12 leaves out anyway),
 * placed at the window's place on the screen ([WindowShot]).
 */
class EmuScreen(private val device: EmuDevice) : Device.Screen {
    private val display: Display
        get() = device.process.app.getSystemService(DisplayManager::class.java).getDisplay(Display.DEFAULT_DISPLAY)

    override fun shot(): Bitmap {
        val until = System.nanoTime() + STILL_MS * 1_000_000
        var last = take()
        while (System.nanoTime() - until < 0) {
            Thread.sleep(GAP_MS)
            val next = take()
            if (next.sameAs(last)) {
                next.recycle()
                return last
            }
            last.recycle()
            last = next
        }
        return last
    }

    override fun frameShot(): Bitmap {
        // Off the main thread nothing holds the next frame back: the screen's own shot.
        if (Looper.myLooper() != Looper.getMainLooper()) return shot()
        val activity = device.process.activity ?: throw StepFailed("the app has no activity, so no frame of its window can be copied")
        val window = activity.window
        val decor = window.peekDecorView() ?: throw StepFailed("the app's window has no view, so no frame of it can be copied")
        val width = decor.width
        val height = decor.height
        if (width <= 0 || height <= 0) throw StepFailed("the app's window is $width × $height px, so no frame of it can be copied")
        val copy = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val result = AtomicInteger(NO_RESULT)
        val done = CountDownLatch(1)
        val answered =
            PixelCopy.OnPixelCopyFinishedListener { answer ->
                result.set(answer)
                done.countDown()
            }
        PixelCopy.request(window, copy, answered, copier)
        if (!done.await(COPY_MS, TimeUnit.MILLISECONDS)) {
            throw StepFailed("the copy of the app's window after a frame (PixelCopy) did not end within $COPY_MS ms of real time")
        }
        if (result.get() != PixelCopy.SUCCESS) {
            copy.recycle()
            throw StepFailed("the copy of the app's window after a frame failed: PixelCopy answered ${result.get()}")
        }
        val at = IntArray(2).also { decor.getLocationOnScreen(it) }
        val size = realSize()
        return WindowShot.onScreen(copy, at[0], at[1], size.x, size.y)
    }

    /** One shot of the whole display, readable pixel by pixel. */
    private fun take(): Bitmap {
        // The main thread's frame is drawn before the platform composes the screen.
        device.main.drain()
        val shot =
            device.instrumentation.uiAutomation.takeScreenshot()
                ?: throw StepFailed("the platform gave no screenshot (UiAutomation.takeScreenshot)")
        // A hardware bitmap (Android 12 and newer) cannot be read pixel by pixel: copy it.
        val readable = shot.copy(Bitmap.Config.ARGB_8888, false) ?: throw StepFailed("the screenshot could not be copied for reading")
        if (readable !== shot) shot.recycle()
        return readable
    }

    @Suppress("DEPRECATION")
    private fun realSize(): Point = Point().also { display.getRealSize(it) }

    override val widthPx: Int get() = realSize().x

    override val heightPx: Int get() = realSize().y

    @Suppress("DEPRECATION")
    override val density: Float
        get() = DisplayMetrics().also { display.getRealMetrics(it) }.density

    override val insets: Device.InsetsPx
        get() {
            val activity = device.process.activity ?: return Device.InsetsPx(0, 0, 0, 0)
            return device.main.run {
                val root = activity.window?.decorView?.rootWindowInsets ?: return@run Device.InsetsPx(0, 0, 0, 0)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    val i = root.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                    Device.InsetsPx(i.top, i.bottom, i.left, i.right)
                } else {
                    @Suppress("DEPRECATION")
                    Device.InsetsPx(
                        root.systemWindowInsetTop,
                        root.systemWindowInsetBottom,
                        root.systemWindowInsetLeft,
                        root.systemWindowInsetRight
                    )
                }
            }
        }

    private companion object {
        /** How long a shot waits for a still screen. */
        const val STILL_MS = 4_000L

        /** How long the main thread waits for the copy of the app's window after a frame. */
        const val COPY_MS = 2_000L

        /** No answer of `PixelCopy` yet. */
        const val NO_RESULT = Int.MIN_VALUE

        /** The thread that receives `PixelCopy`'s answers while the main thread waits for them. */
        val copier: Handler by lazy { Handler(HandlerThread("EmuScreen frame copies").apply { start() }.looper) }

        /** The pause between two shots that are compared. */
        const val GAP_MS = 50L
    }
}
