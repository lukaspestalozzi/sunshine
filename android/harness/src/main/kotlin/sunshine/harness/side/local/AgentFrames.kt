package sunshine.harness.side.local

import android.graphics.Bitmap
import android.graphics.Point
import android.hardware.display.DisplayManager
import android.os.Handler
import android.os.Looper
import android.util.DisplayMetrics
import android.view.Display
import sunshine.harness.device.Device
import sunshine.harness.run.StepFailed
import sunshine.harness.side.AppProbe
import sunshine.harness.side.UiSource
import sunshine.harness.ui.MapPixels
import sunshine.harness.ui.MapRead
import sunshine.harness.ui.UiHost

/**
 * Step 239 in the app's process, for the driver's run (change emulator-driver, O4; STEPS.md 6.12,
 * design D6.2): after each frame of the map that the app reports, the main thread's next message,
 * at the front of its queue, copies the app's window ([FrameCopy]) and classes its counted pixels
 * ([MapPixels]) over the agent's own reading of the user interface, before the next frame, which
 * waits for it. Only the verdict crosses the seam ([send]): the times of the frames that it judges,
 * the counted pixels and the first one of no overlay class, or why the frame could not be read.
 * The in-process run's `Frames` judges alike in its own process.
 */
class AgentFrames(
    private val device: LocalDevice,
    ui: UiSource,
    probe: AppProbe,
    private val send: (frames: LongArray, counted: Int, failure: String?) -> Unit
) {
    private val lock = Any()
    private val pending = ArrayList<Long>()
    private var judging = false
    private val pixels = MapPixels(Host(ui, probe))

    /** The app reported a frame drawn at [atMs] of S (on the main thread, as the map draws). */
    fun framed(atMs: Long) {
        if (judging) return
        val post = synchronized(lock) {
            pending.add(atMs)
            pending.size == 1
        }
        if (post) Handler(Looper.getMainLooper()).postAtFrontOfQueue { judge() }
    }

    private fun judge() {
        val frames = synchronized(lock) { pending.toLongArray().also { pending.clear() } }
        if (frames.isEmpty()) return
        judging = true
        val verdict =
            try {
                pixels.judgeFrame()
            } catch (e: Throwable) {
                MapRead.FrameJudgement(0, "the frame could not be read: $e")
            } finally {
                judging = false
            }
        send(frames, verdict.counted, verdict.failure)
    }

    /** The reading of the screen in the app's process: only step 239's shot of the frame just drawn. */
    private inner class Host(override val ui: UiSource, private val probe: AppProbe) : UiHost {
        private val display: Display
            get() = device.process.app.getSystemService(DisplayManager::class.java).getDisplay(Display.DEFAULT_DISPLAY)

        @Suppress("DEPRECATION")
        override val density: Float
            get() = DisplayMetrics().also { display.getRealMetrics(it) }.density

        override val insets: Device.InsetsPx get() = probe.windowInsets()

        override fun shot(): Bitmap =
            throw StepFailed("the harness failed: the agent takes no shot of the screen but step 239's of a frame")

        override fun frameShot(): Bitmap {
            val activity = device.process.activity ?: throw StepFailed("the app has no activity, so no frame of its window can be copied")

            @Suppress("DEPRECATION")
            val size = Point().also { display.getRealSize(it) }
            return FrameCopy.of(activity, size.x, size.y)
        }

        override fun overlayOpacityPercent(): Int = probe.overlayOpacityPercent()
    }
}
