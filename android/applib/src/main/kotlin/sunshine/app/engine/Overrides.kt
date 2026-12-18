package sunshine.app.engine

import kotlin.math.abs
import sunshine.core.Horizon
import sunshine.core.LatLon
import sunshine.core.SunPosition

/**
 * What a scenario states in place of the app's own calculation (STEPS 4.3, 4.6 items 5 and 7):
 * horizons of locations (steps 23, 24) and a sun at the crosshair (step 202). Empty in use: only
 * the harness fills it, through `AppGraph.overrides`. The app asks it before it computes a horizon
 * or the sun's position at the crosshair; nothing else of the app is replaced (QA-4). Thread-safe:
 * the harness writes it on its own thread, the app reads it on any.
 */
class Overrides {
    private val horizons = ArrayList<Pair<LatLon, Horizon>>()

    /** States the horizon of a location (steps 23, 24); a later horizon of the same location replaces it. */
    @Synchronized
    fun stateHorizon(location: LatLon, horizon: Horizon) {
        horizons.removeAll { it.first == location }
        horizons.add(location to horizon)
    }

    /**
     * The stated horizon that holds for the crosshair at [p]: that of a location within 0.00015° of
     * it in latitude and in longitude (STEPS 4.3), the nearer one where two are that near; null
     * where none is stated there.
     */
    @Synchronized
    fun horizonAt(p: LatLon): Horizon? = horizons
        .filter { abs(it.first.lat - p.lat) <= NEAR_DEG && abs(lonDifference(it.first.lon, p.lon)) <= NEAR_DEG }
        .minByOrNull { square(it.first.lat - p.lat) + square(lonDifference(it.first.lon, p.lon)) }
        ?.second

    /**
     * The sun at the crosshair at the selected instant from now on (step 202), wherever the
     * crosshair is and whatever the selected time; null: computed (SKY-1).
     */
    @Volatile var sun: SunPosition? = null

    /** Whether anything is stated. */
    @Synchronized
    fun isEmpty(): Boolean = horizons.isEmpty() && sun == null

    private fun lonDifference(a: Double, b: Double): Double {
        var d = (a - b) % 360.0
        if (d > 180.0) d -= 360.0
        if (d < -180.0) d += 360.0
        return d
    }

    private fun square(x: Double): Double = x * x

    private companion object {
        /** STEPS 4.3: within 0.00015° in latitude and in longitude. */
        const val NEAR_DEG = 0.00015
    }
}
