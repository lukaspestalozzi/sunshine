package sunshine.harness.ui

import sunshine.harness.device.NotYet
import sunshine.harness.geo.Position
import sunshine.harness.run.ScenarioRun

/**
 * Reading the map, the overlay, the sun line, the strip and the position from the shot, the boxes
 * and the readable states (steps 141 to 162).
 * Package 13 writes it; package 02 only names the part, so that each package of wave 3 writes a
 * file of its own.
 */
class MapRead(private val run: ScenarioRun) {
    /** The camera's centre and map zoom, from AppGraph. */
    fun camera(): Pair<Position, Double> = throw NotYet("the camera (scenario ${run.scenario.id})", "13")
}
