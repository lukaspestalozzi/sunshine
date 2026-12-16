package sunshine.harness.ui

import sunshine.harness.device.NotYet
import sunshine.harness.run.ScenarioRun

/**
 * Typing, keys, back, sliders, switches and choices (steps 80 to 99).
 * Package 10 writes it; package 02 only names the part, so that each package of wave 3 writes a
 * file of its own.
 */
class Controls(private val run: ScenarioRun) {
    /** Types [text] into the focused field, one character at a time (step 84). */
    fun type(text: String): Unit = throw NotYet("typing (scenario ${run.scenario.id})", "10")
}
