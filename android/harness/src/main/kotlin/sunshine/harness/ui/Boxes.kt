package sunshine.harness.ui

import androidx.compose.ui.geometry.Rect
import sunshine.harness.device.NotYet
import sunshine.harness.run.ScenarioRun

/**
 * Boxes on the screen (steps 124 to 133): bounds, edges, gaps and safe areas, in pt.
 * Package 12 writes it; package 02 only names the part, so that each package of wave 3 writes a
 * file of its own.
 */
class Boxes(private val run: ScenarioRun) {
    /** The box of [node] on the screen in pt, as the layout steps measure it. */
    fun box(node: Node): Rect = throw NotYet("a box (scenario ${run.scenario.id})", "12")
}
