package sunshine.harness.ui

import sunshine.harness.device.NotYet
import sunshine.harness.run.ScenarioRun

/**
 * Pixel checks on the screen's shot (steps 134 to 140): colours, backgrounds and foregrounds. A
 * check that finds nothing drawn where its step expects drawing fails; it never passes on an empty
 * area (design D6.2).
 * Package 12 writes it; package 02 only names the part, so that each package of wave 3 writes a
 * file of its own.
 */
class Pixels(private val run: ScenarioRun) {
    /** The colour (0xRRGGBB) of the screen's pixel at (x, y) in px. */
    fun colourAt(xPx: Int, yPx: Int): Int = throw NotYet("a pixel's colour (scenario ${run.scenario.id})", "12")
}
