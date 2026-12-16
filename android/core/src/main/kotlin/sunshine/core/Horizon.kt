package sunshine.core

// The horizon (TERR-4, TERR-5; design D4.2). Signatures by package 04; package 15 writes the
// bodies.

/** The number of azimuths of the horizon's grid: every 0.25° (TERR-4). */
const val AZIMUTHS = 1440

/**
 * A horizon on the grid of [AZIMUTHS] azimuths (TERR-4): at each, the lower and the upper bound of
 * the horizon angle in degrees, equal where the azimuth is complete (TERR-5).
 */
class Horizon(val lowerDeg: FloatArray, val upperDeg: FloatArray) {
    /** The lower bound at an azimuth, taken between grid azimuths as TERR-4 says. */
    fun lowerAt(azimuthDeg: Double): Double = TODO("package 15")

    /** The upper bound at an azimuth, taken between grid azimuths as TERR-4 says. */
    fun upperAt(azimuthDeg: Double): Double = TODO("package 15")

    /** Whether the horizon is known at an azimuth (TERR-5). */
    fun completeAt(azimuthDeg: Double): Boolean = TODO("package 15")

    /** Whether it is known at every azimuth. */
    val complete: Boolean
        get() = TODO("package 15")
}

/** The highest ground that the horizon's search must consider around a position, in m: 4810 or 8849 (TERR-4). */
fun heightBound(p: LatLon): Double = TODO("package 15")

/** What a trace computes: the grid azimuths by their index, or all [AZIMUTHS] when null. */
class HorizonOptions(val azimuthIndices: IntArray? = null)

/**
 * The horizon of a position from the terrain (TERR-4, TERR-5), band by band, calling
 * `terrain.prepare` before each band with the tiles of the rays still active; null where the
 * position has no ground height. Runs on a compute thread and blocks in `prepare`.
 */
fun traceHorizon(terrain: Terrain, p: LatLon, options: HorizonOptions, cancel: Cancel): Horizon? = TODO("package 15")

/** A horizon from a table of azimuth and angle in degrees: a stated or synthetic horizon (QA-4, STEPS 4.3). */
fun horizonOf(table: List<Pair<Double, Double>>): Horizon = TODO("package 15")
