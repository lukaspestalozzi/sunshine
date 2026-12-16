package sunshine.harness.ui

import sunshine.harness.device.NotYet
import sunshine.harness.run.ScenarioRun

/**
 * Fonts by glyph comparison on the shot (step 232).
 * Package 12 writes it; package 02 only names the part, so that each package of wave 3 writes a
 * file of its own.
 */
class Fonts(private val run: ScenarioRun) {
    /** The font family that draws [node]'s text. */
    fun fontOf(node: Node): String = throw NotYet("a font (scenario ${run.scenario.id})", "12")
}
