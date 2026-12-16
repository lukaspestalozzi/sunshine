package sunshine.harness.ui

import sunshine.harness.device.NotYet
import sunshine.harness.run.ScenarioRun

/**
 * Contrast ratios of text and icons against their background (step 231).
 * Package 12 writes it; package 02 only names the part, so that each package of wave 3 writes a
 * file of its own.
 */
class Contrast(private val run: ScenarioRun) {
    /** The contrast ratio of [node]'s foreground against its background. */
    fun ratio(node: Node): Double = throw NotYet("a contrast ratio (scenario ${run.scenario.id})", "12")
}
