package sunshine.app.platform

import android.view.Choreographer

/**
 * The frame ticker of the motions that never end: the waiting pulse of the location button
 * (LOOK-4, design D4.11). They run on real time and never hold up "idle" (STEPS 5.2), so they do
 * not run on the UI toolkit's clock; in a scenario run the harness's ambient ticks only when the
 * harness asks it to.
 */
interface Ambient {
    /**
     * Calls [onFrame] on the main thread once a frame, with the frame's time in ns of real time,
     * until the returned [Cancellable] is cancelled. Called on the main thread. [label] names the
     * motion in diagnostics.
     */
    fun frames(label: String, onFrame: (frameTimeNanos: Long) -> Unit): Cancellable
}

/** The device's frames, from the main thread's `Choreographer`. */
class RealAmbient : Ambient {
    private val listeners = LinkedHashSet<(Long) -> Unit>()
    private var posted = false

    private val callback =
        Choreographer.FrameCallback { frameTimeNanos ->
            posted = false
            for (listener in listeners.toList()) {
                if (listener in listeners) listener(frameTimeNanos)
            }
            postIfNeeded()
        }

    override fun frames(label: String, onFrame: (frameTimeNanos: Long) -> Unit): Cancellable {
        val listener: (Long) -> Unit = { onFrame(it) }
        listeners.add(listener)
        postIfNeeded()
        return Cancellable { listeners.remove(listener) }
    }

    private fun postIfNeeded() {
        if (!posted && listeners.isNotEmpty()) {
            posted = true
            Choreographer.getInstance().postFrameCallback(callback)
        }
    }
}
