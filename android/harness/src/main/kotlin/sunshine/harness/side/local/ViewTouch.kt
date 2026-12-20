package sunshine.harness.side.local

import android.view.MotionEvent
import android.view.View
import androidx.compose.ui.geometry.Offset
import java.util.WeakHashMap
import sunshine.harness.side.TouchEvent

/**
 * Touch input built from the app's views (change emulator-driver, R7): `MotionEvent`s whose times
 * are T, sent to a Compose root's view with `dispatchTouchEvent`, as the agent sends them where
 * Compose's test API is not there.
 *
 * It copies what Compose's `performTouchInput` does (ui-test 1.13.1, `InputDispatcher` and
 * `AndroidInputDispatcher`), event for event: each [inject] is one injection, whose time starts
 * at T; a move first advances the events' time by its delay; a down sends a move first when a
 * pointer moved without one; the events are sent after the injection's last one, each after T
 * moved to its time, and then what is due at T runs. A gesture that an injection leaves open goes
 * on in the next one on the same view.
 */
class ViewTouch(private val clock: Clock) {
    /** T as the events read it. */
    interface Clock {
        val nowMs: Long

        /** Moves T by [ms] and runs what became due. */
        fun advance(ms: Long)

        /** Runs what is due at T. */
        fun runCurrent()
    }

    private class Gesture(val downTime: Long, pointer: Int, at: Offset) {
        val positions = linkedMapOf(pointer to at)
        var moved = false
    }

    /** The gestures that an injection left open, by the root's view. */
    private val open = WeakHashMap<View, Gesture>()

    /**
     * One injection of [events] into [view], a Compose root; [toRoot] turns the events' positions
     * into positions in the root, and [onMain] runs the sending on the main thread.
     */
    fun inject(view: View, events: List<TouchEvent>, toRoot: (Offset) -> Offset, onMain: (() -> Unit) -> Unit) {
        val batch = Batch(view, open.remove(view), clock.nowMs)
        try {
            for (event in events) batch.add(event, toRoot)
        } finally {
            try {
                onMain { batch.send() }
            } finally {
                batch.gesture?.let { open[view] = it }
                batch.recycle()
            }
        }
    }

    private inner class Batch(private val view: View, var gesture: Gesture?, private val start: Long) {
        private var now = start
        private var lastSent = start
        private val queued = ArrayList<MotionEvent>()

        fun add(event: TouchEvent, toRoot: (Offset) -> Offset) {
            when (event) {
                is TouchEvent.Down -> down(event.pointer, toRoot(event.at))

                is TouchEvent.Move -> {
                    for ((pointer, at) in event.to) moveTo(pointer, toRoot(at))
                    move(event.delayMs)
                }

                is TouchEvent.Up -> up(event.pointer)

                // Compose's click: down, a move one event period later, up.
                is TouchEvent.Click -> {
                    down(0, toRoot(event.at))
                    move(EVENT_PERIOD_MS)
                    up(0)
                }

                is TouchEvent.Hold -> advance(event.ms)
            }
        }

        private fun advance(ms: Long) {
            require(ms >= 0) { "duration of a delay can only be positive, not $ms" }
            now = maxOf(start, now + ms)
        }

        private fun down(pointer: Int, at: Offset) {
            val current = gesture
            require(current == null || !current.positions.containsKey(pointer)) {
                "Cannot send DOWN event, a gesture is already in progress for pointer $pointer"
            }
            if (current?.moved == true) enqueueMove(current)
            val g = current?.also { it.positions[pointer] = at } ?: Gesture(now, pointer, at).also { gesture = it }
            val action = if (g.positions.size == 1) MotionEvent.ACTION_DOWN else MotionEvent.ACTION_POINTER_DOWN
            enqueue(g, action, g.positions.keys.sorted().indexOf(pointer))
        }

        private fun moveTo(pointer: Int, at: Offset) {
            val g = checkNotNull(gesture) { "Cannot move pointers, no gesture is in progress" }
            require(g.positions.containsKey(pointer)) { "Cannot move pointer $pointer, it is not active in the current gesture" }
            g.positions[pointer] = at
            g.moved = true
        }

        private fun move(delayMs: Long) {
            advance(delayMs)
            enqueueMove(checkNotNull(gesture) { "Cannot send MOVE event, no gesture is in progress" })
        }

        private fun enqueueMove(g: Gesture) {
            enqueue(g, MotionEvent.ACTION_MOVE, 0)
            g.moved = false
        }

        private fun up(pointer: Int) {
            val g = checkNotNull(gesture) { "Cannot send UP event, no gesture is in progress" }
            require(g.positions.containsKey(pointer)) {
                "Cannot send UP event for pointer $pointer, it is not active in the current gesture"
            }
            val action = if (g.positions.size == 1) MotionEvent.ACTION_UP else MotionEvent.ACTION_POINTER_UP
            enqueue(g, action, g.positions.keys.sorted().indexOf(pointer))
            g.positions.remove(pointer)
            if (g.positions.isEmpty()) gesture = null
        }

        /** One event of [g] at the injection's current time: its raw position on the screen, its position in the view, as Compose's own. */
        private fun enqueue(g: Gesture, action: Int, actionIndex: Int) {
            val screen = IntArray(2).also { view.getLocationOnScreen(it) }
            val entries = g.positions.entries.sortedBy { it.key }
            val properties = Array(entries.size) { i ->
                MotionEvent.PointerProperties().apply {
                    id = entries[i].key
                    toolType = MotionEvent.TOOL_TYPE_FINGER
                }
            }
            val coordinates = Array(entries.size) { i ->
                MotionEvent.PointerCoords().apply {
                    val at = entries[i].value
                    x = if (at.isValid()) screen[0] + at.x else Float.NaN
                    y = if (at.isValid()) screen[1] + at.y else Float.NaN
                }
            }
            queued +=
                MotionEvent.obtain(
                    g.downTime,
                    now,
                    action + (actionIndex shl MotionEvent.ACTION_POINTER_INDEX_SHIFT),
                    entries.size,
                    properties,
                    coordinates,
                    0,
                    0,
                    1f,
                    1f,
                    0,
                    0,
                    android.view.InputDevice.SOURCE_TOUCHSCREEN,
                    0
                ).apply {
                    // The raw position stays on the screen, the position becomes the view's.
                    offsetLocation(-screen[0].toFloat(), -screen[1].toFloat())
                }
        }

        /** On the main thread: each event after T moved to its time, then what is due at T. */
        fun send() {
            val events = queued.toList()
            queued.clear()
            for (event in events) {
                try {
                    val ahead = event.eventTime - lastSent
                    if (ahead > 0) clock.advance(ahead)
                    lastSent = event.eventTime
                    view.dispatchTouchEvent(event)
                } finally {
                    event.recycle()
                }
            }
            clock.runCurrent()
        }

        fun recycle() {
            queued.forEach { it.recycle() }
            queued.clear()
        }
    }

    companion object {
        /** Compose's `InputDispatcher.eventPeriodMillis`: the pause of a click's move. */
        const val EVENT_PERIOD_MS = 16L
    }
}
