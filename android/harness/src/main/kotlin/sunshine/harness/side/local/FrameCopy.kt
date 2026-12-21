package sunshine.harness.side.local

import android.app.Activity
import android.graphics.Bitmap
import android.os.Handler
import android.os.HandlerThread
import android.view.PixelCopy
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import sunshine.harness.run.StepFailed
import sunshine.harness.ui.WindowShot

/**
 * Step 239's shot of the frame just drawn on a device (design D6.2), in the app's process: a copy
 * of the activity's window, taken on the main thread, which waits for it, right after the frame,
 * so that no later frame is drawn first. `PixelCopy` hands the copy to the window's render thread,
 * which runs it after the frame that it is drawing and reads the window's last queued buffer, the
 * frame just drawn. The copy holds the app's window only (no dialog of the platform, no system
 * bar, which 6.12 leaves out anyway), placed at the window's place on a screen of
 * [screenWidthPx] × [screenHeightPx] px ([WindowShot]). The in-process run's screen and the
 * driver's agent take it alike (change emulator-driver, O4).
 */
object FrameCopy {
    fun of(activity: Activity, screenWidthPx: Int, screenHeightPx: Int): Bitmap {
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
        return WindowShot.onScreen(copy, at[0], at[1], screenWidthPx, screenHeightPx)
    }

    /** How long the main thread waits for the copy of the app's window after a frame. */
    private const val COPY_MS = 2_000L

    /** No answer of `PixelCopy` yet. */
    private const val NO_RESULT = Int.MIN_VALUE

    /** The thread that receives `PixelCopy`'s answers while the main thread waits for them. */
    private val copier: Handler by lazy { Handler(HandlerThread("frame copies").apply { start() }.looper) }
}
