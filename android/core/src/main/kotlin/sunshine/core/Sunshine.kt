package sunshine.core

import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.max

// Sunshine of a point (LIGHT-1, LIGHT-2, INFO-6; design D4.3). Signatures by package 04; package
// 19 wrote the bodies.
//
// Every comparison with terrain uses the apparent elevation of the sun's upper edge (SKY-2). At an
// instant at which that edge is at or below 0° it is night (SKY-4): every point is in shade,
// whatever its horizon, and no terrain is needed. Otherwise the edge is compared with the horizon in
// the sun's direction, taken between grid azimuths as TERR-4 and TERR-5 say (`Horizon`).

/** The sun's position at an instant and position: the computed sun, or a synthetic one (QA-4, STEPS 4.6 item 7). */
fun interface SunModel {
    fun at(instantMs: Long, p: LatLon): SunPosition
}

/** The sun of SKY-1 for every instant and position: what the app uses outside the tests. */
val COMPUTED_SUN: SunModel = SunModel { instantMs, p -> sunPosition(instantMs, p) }

/**
 * The sun as LIGHT-1 compares it with terrain: its azimuth in degrees from north, clockwise, and the
 * apparent elevation of its upper edge in degrees (SKY-2). A case's synthetic sun gives these two
 * directly (README 2.6); [sunEdge] derives them from a geometric position.
 */
data class SunEdge(val azimuthDeg: Double, val upperEdgeDeg: Double) {
    /** Whether it is night: the upper edge at or below 0° (SKY-4). */
    val night: Boolean get() = !(upperEdgeDeg > 0.0)
}

/** The upper edge of the sun at a geometric position (SKY-2), with its azimuth. */
fun sunEdge(sun: SunPosition): SunEdge = SunEdge(sun.azimuthDeg, upperEdge(sun.elevationDeg))

/** The state of a point with this horizon when the sun stands there (LIGHT-1); no horizon: unknown. */
fun pointState(sun: SunPosition, horizon: Horizon?): SunState = edgeState(sunEdge(sun), horizon)

/**
 * The state of LIGHT-1 for the sun's upper edge [edge] against [horizon]: shade at night (SKY-4),
 * whatever the horizon; else unknown without a horizon; else sun above the horizon in the sun's
 * direction (above its upper bound where it is incomplete, TERR-5), shade at or below it (at or below
 * its lower bound), and unknown between the bounds. An azimuth that the horizon does not hold (NaN)
 * is unknown.
 */
fun edgeState(edge: SunEdge, horizon: Horizon?): SunState {
    if (edge.night) return SunState.SHADE
    if (horizon == null) return SunState.UNKNOWN
    val e = edge.upperEdgeDeg
    val lower = horizon.lowerAt(edge.azimuthDeg)
    if (horizon.completeAt(edge.azimuthDeg)) return if (e > lower) SunState.SUN else SunState.SHADE
    if (e <= lower) return SunState.SHADE
    return if (e > horizon.upperAt(edge.azimuthDeg)) SunState.SUN else SunState.UNKNOWN
}

/** Whether it is night: the sun's upper edge at or below 0° (SKY-4). */
fun isNight(sun: SunPosition): Boolean = !(upperEdge(sun.elevationDeg) > 0.0)

/**
 * The grid azimuths (their indices, TERR-4) from which a horizon takes its value at [azimuthDeg]:
 * the azimuth itself where it lies on the grid, else the two around it.
 */
fun azimuthsAround(azimuthDeg: Double): IntArray {
    require(!azimuthDeg.isNaN() && !azimuthDeg.isInfinite()) { "azimuth $azimuthDeg" }
    val steps = azimuthDeg.mod(360.0) / AZIMUTH_STEP_DEG
    val whole = floor(steps)
    val index = whole.toInt().mod(AZIMUTHS)
    return if (steps == whole) intArrayOf(index) else intArrayOf(index, (index + 1) % AZIMUTHS)
}

/**
 * The state of LIGHT-1 at [p] under the sun's upper edge [edge], from a horizon traced only at the
 * grid azimuths around the sun's ([azimuthsAround]): the same state as with the whole horizon. At
 * night it is shade and no terrain is read (SKY-4); unknown where [p] has no ground height. Blocks
 * while the terrain loads its tiles; throws `CancellationException` once [cancel] says so. The
 * overlay's agreement check (OVL-4) asks this at a cell's sample point with the overlay's sun.
 */
fun traceState(terrain: Terrain, p: LatLon, edge: SunEdge, cancel: Cancel): SunState {
    if (edge.night) return SunState.SHADE
    val horizon = traceHorizon(terrain, p, HorizonOptions(azimuthsAround(edge.azimuthDeg)), cancel)
    return edgeState(edge, horizon)
}

/**
 * The sun periods of a day, in order, each from the instant at which the sun starts to shine to the
 * instant at which it stops (`first` and `last` of the range, in ms; a period that lasts to the end
 * of the day ends at the day's end, the next midnight); null: unknown (LIGHT-2).
 */
data class Periods(val list: List<LongRange>?)

/**
 * The sun periods of a day at a position (LIGHT-2): the maximal intervals of the day (CLOCK-3) in
 * which the state of LIGHT-1 is sun, with the sun of [sun] and [horizon].
 *
 * The day is sampled every [PERIOD_SAMPLE_MS] (closer where the sun's azimuth moves faster than
 * [PERIOD_SAMPLE_AZIMUTH_DEG] between two samples, so that no grid azimuth is passed unseen), and
 * each change of state between two samples is found by bisection to [PERIOD_PRECISION_MS]. So every
 * period and every gap of a minute or more is found, and each boundary lies well within LIGHT-2's
 * 10 s of the change of the state. The periods are unknown (null) where the state is unknown at a
 * sampled instant at which the upper edge is above 0°, or where there is no horizon and the upper
 * edge rises above 0° at all that day; a day on which it never does has no period, horizon or not
 * (the website's decision 18: on a day without daylight the periods follow the sun).
 */
fun sunPeriods(day: Day, p: LatLon, horizon: Horizon?, sun: SunModel): Periods {
    if (day.endMs <= day.startMs) return Periods(emptyList())
    val times = sampleTimes(day, p, sun)
    val inSun = BooleanArray(times.size)
    for (k in times.indices) {
        when (stateAt(times[k], p, horizon, sun)) {
            SunState.SUN -> inSun[k] = true
            SunState.SHADE -> Unit
            SunState.UNKNOWN -> return Periods(null)
        }
    }
    val periods = ArrayList<LongRange>()
    var start = if (inSun[0]) day.startMs else -1L
    for (k in 1 until times.size) {
        if (inSun[k] == inSun[k - 1]) continue
        // The first instant of the state of sample k, between samples k − 1 and k.
        var lo = times[k - 1]
        var hi = times[k]
        while (hi - lo > PERIOD_PRECISION_MS) {
            val mid = lo + (hi - lo) / 2
            val s = stateAt(mid, p, horizon, sun)
            if (s == SunState.UNKNOWN) return Periods(null)
            if ((s == SunState.SUN) == inSun[k]) hi = mid else lo = mid
        }
        if (inSun[k]) {
            start = hi
        } else {
            periods += start..hi
            start = -1L
        }
    }
    if (start >= 0L) periods += start..day.endMs
    return Periods(periods)
}

/**
 * The state of each step of a day (INFO-6), in the order of `steps(day, stepMinutes)`: night while
 * the sun's upper edge is at or below 0° (SKY-4), whatever else is known; otherwise the state of
 * LIGHT-1 at the step's start, unknown without a horizon. [StepState.NOT_COMPUTED] is the engine's,
 * never this function's.
 */
fun stepStates(day: Day, stepMinutes: Int, p: LatLon, horizon: Horizon?, sun: SunModel): Array<StepState> {
    val starts = steps(day, stepMinutes)
    return Array(starts.size) { k ->
        val edge = sunEdge(sun.at(starts[k], p))
        when {
            edge.night -> StepState.NIGHT

            else -> when (edgeState(edge, horizon)) {
                SunState.SUN -> StepState.SUN
                SunState.SHADE -> StepState.SHADE
                SunState.UNKNOWN -> StepState.UNKNOWN
            }
        }
    }
}

/** The spacing of the samples of a day for its sun periods. */
const val PERIOD_SAMPLE_MS = 30_000L

/** The most the sun's azimuth moves between two samples of a day; closer samples where it moves faster. */
const val PERIOD_SAMPLE_AZIMUTH_DEG = 0.2

/** The bisection of a change of state stops below this width. */
const val PERIOD_PRECISION_MS = 100L

private fun stateAt(instantMs: Long, p: LatLon, horizon: Horizon?, sun: SunModel): SunState =
    edgeState(sunEdge(sun.at(instantMs, p)), horizon)

/**
 * The instants at which a day is sampled for its periods: its start, every [PERIOD_SAMPLE_MS], and its
 * last millisecond; between two of them more, evenly spaced, where the sun's azimuth moves more than
 * [PERIOD_SAMPLE_AZIMUTH_DEG] (near the zenith).
 */
private fun sampleTimes(day: Day, p: LatLon, sun: SunModel): LongArray {
    val base = ArrayList<Long>()
    var t = day.startMs
    while (t < day.endMs) {
        base += t
        t += PERIOD_SAMPLE_MS
    }
    if (base.last() != day.endMs - 1) base += day.endMs - 1
    val out = ArrayList<Long>(base.size)
    var azimuth = sun.at(base[0], p).azimuthDeg
    out += base[0]
    for (k in 1 until base.size) {
        val next = sun.at(base[k], p).azimuthDeg
        var turn = abs(next - azimuth) % 360.0
        turn = minOf(turn, 360.0 - turn)
        if (turn > PERIOD_SAMPLE_AZIMUTH_DEG) {
            val parts = max(2, Math.ceil(turn / PERIOD_SAMPLE_AZIMUTH_DEG).toInt())
            val a = base[k - 1]
            val b = base[k]
            for (i in 1 until parts) out += a + (b - a) * i / parts
        }
        out += base[k]
        azimuth = next
    }
    return out.toLongArray()
}
