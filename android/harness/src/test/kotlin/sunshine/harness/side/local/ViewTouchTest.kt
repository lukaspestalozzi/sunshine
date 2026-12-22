package sunshine.harness.side.local

import android.content.Context
import android.view.MotionEvent
import android.view.View
import androidx.compose.ui.geometry.Offset
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.harness.side.TouchEvent

/** The events that [ViewTouch] sends, as Compose's `performTouchInput` sends them (step 3a.5, R7). */
@RunWith(RobolectricTestRunner::class)
class ViewTouchTest {
    /** One event as the view received it: action, index, times, raw and local position of pointer 0, pointers. */
    private data class Seen(
        val action: Int,
        val index: Int,
        val downTime: Long,
        val time: Long,
        val raw: Offset,
        val local: Offset,
        val ids: List<Int>
    )

    /** A Compose root's stand-in at (10, 20) on the screen. */
    private class Recorder(context: Context) : View(context) {
        val seen = ArrayList<Seen>()

        override fun getLocationOnScreen(outLocation: IntArray) {
            outLocation[0] = 10
            outLocation[1] = 20
        }

        override fun dispatchTouchEvent(event: MotionEvent): Boolean {
            seen +=
                Seen(
                    event.actionMasked,
                    event.actionIndex,
                    event.downTime,
                    event.eventTime,
                    Offset(event.rawX, event.rawY),
                    Offset(event.x, event.y),
                    (0 until event.pointerCount).map { event.getPointerId(it) }
                )
            return true
        }
    }

    /** T, with the advances and the runs of what is due that the touches made. */
    private class Clock(var t: Long) : ViewTouch.Clock {
        val moves = ArrayList<String>()
        override val nowMs: Long get() = t

        override fun advance(ms: Long) {
            t += ms
            moves += "+$ms"
        }

        override fun runCurrent() {
            moves += "run"
        }
    }

    private val view = Recorder(ApplicationProvider.getApplicationContext())
    private val clock = Clock(1000)
    private val touch = ViewTouch(clock)

    private fun inject(vararg events: TouchEvent) = touch.inject(view, events.toList(), { it }) { it() }

    @Test
    fun aClickIsDownAMoveOneEventPeriodLaterAndUp() {
        inject(TouchEvent.Click(Offset(5f, 6f)))

        val at = Offset(15f, 26f) to Offset(5f, 6f)
        assertEquals(
            listOf(
                Seen(MotionEvent.ACTION_DOWN, 0, 1000, 1000, at.first, at.second, listOf(0)),
                Seen(MotionEvent.ACTION_MOVE, 0, 1000, 1016, at.first, at.second, listOf(0)),
                Seen(MotionEvent.ACTION_UP, 0, 1000, 1016, at.first, at.second, listOf(0))
            ),
            view.seen
        )
        assertEquals(listOf("+16", "run"), clock.moves)
    }

    @Test
    fun aGestureGoesOnInTheNextInjectionAndASecondFingerIsAPointerDown() {
        inject(TouchEvent.Down(3, Offset(1f, 1f)))
        clock.t += 100
        inject(TouchEvent.Down(1, Offset(2f, 2f)), TouchEvent.Move(mapOf(3 to Offset(4f, 4f)), delayMs = 10), TouchEvent.Up(1))
        inject(TouchEvent.Hold(5), TouchEvent.Up(3))

        assertEquals(
            listOf(
                MotionEvent.ACTION_DOWN,
                MotionEvent.ACTION_POINTER_DOWN,
                MotionEvent.ACTION_MOVE,
                MotionEvent.ACTION_POINTER_UP,
                MotionEvent.ACTION_UP
            ),
            view.seen.map { it.action }
        )
        // The pointers in the order of their ids: the new finger 1 comes first.
        assertEquals(0, view.seen[1].index)
        assertEquals(listOf(1, 3), view.seen[1].ids)
        assertEquals(listOf(1000L, 1100L, 1110L, 1110L, 1115L), view.seen.map { it.time })
        assertEquals(setOf(1000L), view.seen.map { it.downTime }.toSet())
        assertEquals(listOf("run", "+10", "run", "+5", "run"), clock.moves)
    }
}
