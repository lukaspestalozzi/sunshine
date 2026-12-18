package sunshine.harness.steps

import androidx.compose.ui.geometry.Offset
import java.util.WeakHashMap
import sunshine.harness.geo.Position
import sunshine.harness.run.Dir
import sunshine.harness.run.PointSpec
import sunshine.harness.run.Registry
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepContext
import sunshine.harness.run.WallTime
import sunshine.harness.ui.Gestures

/**
 * The steps of the map's gestures and the time tape (package 09, STEPS.md 6.7 and 6.8): 62 to 72
 * and 74 to 78. Each is an action: it injects touches through `ui/Gestures.kt`, which documents
 * every gesture's shape and timing, and the runner then waits for idle and adds the settle second
 * where the row's S column has σ (62 to 69, 72, 74, 75, 77, 78); steps 70, 71 and 76 take no S.
 * The finger of steps 70 and 76 stays down across steps until step 72 lifts it.
 *
 * The same definitions run on the JVM and on the emulator: both inject through Compose's test
 * input into the app's own windows (design D6.2), so none of these steps models the platform
 * (STEPS.md 4.8) and none is left to the emulator's device parts.
 */
fun gesturesSteps(r: Registry) = GestureSteps.register(r)

private object GestureSteps {
    /** One [Gestures] per scenario's run: it holds the finger of steps 70 and 76 between steps. */
    private val byRun = WeakHashMap<ScenarioRun, Gestures>()

    private fun StepContext.gestures(): Gestures {
        if (!device.process.running) fail("the app is not running, so it shows nothing to touch")
        return synchronized(byRun) { byRun.getOrPut(run) { Gestures(run) } }
    }

    private fun StepContext.point(i: Int): Offset = gestures().point(param<PointSpec>(i))

    /** A distance [pt] in the direction [dir], on the screen in px (y downwards). */
    private fun StepContext.vector(dir: Dir, pt: Double): Offset {
        val px = (pt * device.screen.density).toFloat()
        return when (dir) {
            Dir.LEFT -> Offset(-px, 0f)
            Dir.RIGHT -> Offset(px, 0f)
            Dir.UP -> Offset(0f, -px)
            Dir.DOWN -> Offset(0f, px)
        }
    }

    fun register(r: Registry) {
        // 62 `the user drags the map {n} pt {dir}` (σ): one drag from the crosshair, without a fling.
        r.step(62) {
            val g = gestures()
            val from = g.crosshair()
            g.drag(listOf(from, from + vector(param<Dir>(1), param<Double>(0))))
        }

        // 63 `the user drags the map from {point} to {point}` (σ): one drag, without a fling.
        r.step(63) {
            val g = gestures()
            g.drag(listOf(point(0), point(1)))
        }

        // 64 `the user pans the map to {position}` (σ): drags from the crosshair until the map centre is the position (±0.0001°).
        r.step(64) { gestures().panTo(param<Position>(0)) }

        // 65 `the user flings the map {dir}` (σ): a swipe through the crosshair at 2500 pt/s at the release (at least 2000).
        r.step(65) {
            val g = gestures()
            val unit = vector(param<Dir>(0), 1.0).let { it / it.getDistance() }
            val length = (g.flingLengthPt(Gestures.MAP_FLING_PT_PER_S) * device.screen.density).toFloat()
            val from = g.crosshair() - unit * (length / 2)
            val area = g.mapArea()
            if (!area.contains(from) || !area.contains(from + unit * length)) {
                fail(
                    "a fling of ${Gestures.fmt(length / device.screen.density.toDouble())} pt through the crosshair does not fit on the map"
                )
            }
            g.fling(from, unit, Gestures.MAP_FLING_PT_PER_S)
        }

        // 66 `the user pinches the map to zoom in/out by {n} level/levels( about {point})` (σ): a pinch of scale 2^n about the point.
        r.step(66) {
            val g = gestures()
            val n = param<Double>(0)
            val centre = if (has(1)) point(1) else g.crosshair()
            g.pinch(centre, if (alt(0) == "out") -n else n, g.mapArea())
        }

        // 67 `the user double-taps the map at {point}` (σ).
        r.step(67) { gestures().doubleTap(point(0)) }

        // 68 `the user taps the map at {point}` (σ).
        r.step(68) { gestures().tap(point(0)) }

        // 69 `the user tries to rotate/tilt the map with two fingers` (σ): a rotation by 45°, or a two-finger vertical drag
        // by 100 pt, about the crosshair.
        r.step(69) {
            val g = gestures()
            if (alt(0) == "rotate") g.rotate(g.crosshair()) else g.tilt(g.crosshair())
        }

        // 70 `the user starts dragging the map at {point}` (0): finger down and a first move of 10 pt to the right; the finger stays down.
        r.step(70) {
            val g = gestures()
            g.press(point(0), Offset(Gestures.START_PT * device.screen.density, 0f))
        }

        // 71 `the user moves the finger {n} pt {dir}` (0): while a drag of step 70 or 76 is held.
        r.step(71) { gestures().moveHeld(vector(param<Dir>(1), param<Double>(0))) }

        // 72 `the user lifts the finger` (σ): ends the held drag, without a fling.
        r.step(72) { gestures().liftHeld() }

        // 74 `the user drags the time tape {n} pt left/right` (σ): one drag on the tape, centred on the needle, without a fling.
        r.step(74) {
            val n = param<Double>(0)
            gestures().dragTape(if (alt(0) == "left") -n else n)
        }

        // 75 `the user drags the time tape until the needle is at {time}` (σ).
        r.step(75) { gestures().dragTapeTo(param<WallTime>(0)) }

        // 76 `the user starts dragging the time tape` (0): finger down on the tape and a first move of 10 pt to the left; it stays down.
        r.step(76) { gestures().pressTape() }

        // 77 `the user flings the time tape left/right` (σ): a swipe at 1875 pt/s at the release (at least 1500).
        r.step(77) { gestures().flingTape(alt(0) == "left") }

        // 78 `the user taps the time tape at {time}` (σ): where that time of the selected day is drawn, within the visible span.
        r.step(78) { gestures().tapTape(param<WallTime>(0)) }
    }
}
