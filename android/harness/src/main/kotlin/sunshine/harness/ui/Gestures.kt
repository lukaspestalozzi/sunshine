package sunshine.harness.ui

import androidx.compose.ui.geometry.Offset
import sunshine.harness.device.NotYet
import sunshine.harness.run.ScenarioRun

/**
 * The gestures on the map and the time tape (steps 62 to 78): drags, flings, pinches, double taps
 * and long presses, injected through the root's input at screen positions (design D6.2).
 * Package 09 writes it; package 02 only names the part, so that each package of wave 3 writes a
 * file of its own.
 */
class Gestures(private val run: ScenarioRun) {
    /** One drag from [fromPx] to [toPx] on the screen, taking [durationMs] of T. */
    fun drag(fromPx: Offset, toPx: Offset, durationMs: Long): Unit = throw NotYet("a drag (scenario ${run.scenario.id})", "09")
}
