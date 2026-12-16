package sunshine.harness.world

import sunshine.harness.device.NotYet
import sunshine.harness.geo.Position

/**
 * Horizon profiles that a scenario gives in place of the computed ones (STEPS.md 4.3 and 4.6
 * item 5, the steps of 6.3), and the sun positions of step 202 (4.6 item 7). Package 06 writes it;
 * by default (4.1) the app computes the horizon from the terrain and nothing is given.
 */
class Horizons {
    /** The profiles given so far, by position: none by default. */
    fun given(): Map<Position, List<Double>> = emptyMap()

    /** Gives the horizon at [position] as the heights in degrees at evenly spaced azimuths from north. */
    fun give(position: Position, degrees: List<Double>): Unit =
        throw NotYet("a given horizon at $position (${degrees.size} azimuths)", "06")
}
