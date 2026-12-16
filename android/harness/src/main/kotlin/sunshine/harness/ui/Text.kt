package sunshine.harness.ui

import sunshine.harness.device.NotYet
import sunshine.harness.run.ScenarioRun

/**
 * Reading text as the element checks compare it (STEPS.md 3.4, 3.8, steps 101 to 120): letter
 * case, wrapping, truncation, text tolerances beyond step 102's.
 * Package 11 writes it; package 02 only names the part, so that each package of wave 3 writes a
 * file of its own.
 */
class Text(private val run: ScenarioRun) {
    /** The lines of [node]'s text as drawn on the screen, in order. */
    fun lines(node: Node): List<String> = throw NotYet("the lines of a text (scenario ${run.scenario.id})", "11")
}
