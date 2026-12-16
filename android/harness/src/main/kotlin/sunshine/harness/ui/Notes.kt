package sunshine.harness.ui

import sunshine.harness.device.NotYet
import sunshine.harness.run.ScenarioRun

/**
 * Noted texts and bounds (step 221), which later steps compare.
 * Package 10 writes it; package 02 only names the part, so that each package of wave 3 writes a
 * file of its own.
 */
class Notes(private val run: ScenarioRun) {
    /** Notes [node]'s text and bounds under [label]. */
    fun note(label: String, node: Node): Unit = throw NotYet("a note (scenario ${run.scenario.id})", "10")
}
