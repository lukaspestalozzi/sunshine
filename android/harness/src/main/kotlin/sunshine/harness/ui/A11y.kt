package sunshine.harness.ui

import sunshine.harness.device.NotYet
import sunshine.harness.run.ScenarioRun

/**
 * What the platform's accessibility services read (steps 185 to 190, 222, 225): roles, labels,
 * actions, focus order.
 * Package 11 writes it; package 02 only names the part, so that each package of wave 3 writes a
 * file of its own.
 */
class A11y(private val run: ScenarioRun) {
    /** The label that a screen reader reads for [node]. */
    fun label(node: Node): String = throw NotYet("an accessibility label (scenario ${run.scenario.id})", "11")
}
