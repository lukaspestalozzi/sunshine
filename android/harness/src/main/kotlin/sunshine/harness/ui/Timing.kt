package sunshine.harness.ui

import sunshine.harness.device.NotYet
import sunshine.harness.run.ScenarioRun

/**
 * The timing steps (6.16, steps 194 to 198): works run through the app's code, measured on real
 * time.
 * Package 13 writes it; package 02 only names the part, so that each package of wave 3 writes a
 * file of its own.
 */
class Timing(private val run: ScenarioRun) {
    /** Runs [work] through the app's own code and returns its duration in ns. */
    fun measure(work: String): Long = throw NotYet("a timed work (scenario ${run.scenario.id})", "13")
}
