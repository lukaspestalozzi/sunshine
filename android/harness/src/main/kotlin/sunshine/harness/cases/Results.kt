package sunshine.harness.cases

import sunshine.core.LatLon
import sunshine.core.SunState
import sunshine.core.TileKey

// What each kind's adapter (`kinds/`) returns: the app's own results, before any field of
// `[expected]` is derived from them. `KindChecks` derives the fields as `spec/cases/README.md`
// section 3 defines them and compares them (`Compare`). Trust-critical (QA-8).

/** A sun period (LIGHT-2) or an expected one: from [startMs] to [endMs] on the real timeline. */
data class Period(val startMs: Long, val endMs: Long)

/**
 * README 3.1: the sun's azimuth and geometric elevation (SKY-1), its apparent elevation (SKY-2),
 * and whether it is above the horizon by SKY-3's threshold, each as the app computes it.
 */
class SunPositionResult(
    val azimuthDeg: Double,
    val geometricElevationDeg: Double,
    val apparentElevationDeg: Double,
    val aboveHorizon: Boolean
)

/** Whether neither sunrise nor sunset occurs, and the sun is then above or below the horizon all day (README 3.2, INFO-9). */
enum class WholeDay(val word: String) { ABOVE("above"), BELOW("below"), NEITHER("neither") }

/** README 3.2: the first occurrence of each event within the selected day (null: absent), the day length and the whole-day class. */
class SunEventsResult(
    val civilDawnMs: Long?,
    val sunriseMs: Long?,
    val sunsetMs: Long?,
    val civilDuskMs: Long?,
    val dayLengthMs: Long,
    val wholeDay: WholeDay
) {
    /** The event of a field name of README 3.2. */
    fun event(name: String): Long? = when (name) {
        "civil_dawn" -> civilDawnMs
        "sunrise" -> sunriseMs
        "sunset" -> sunsetMs
        "civil_dusk" -> civilDuskMs
        else -> error("no event $name")
    }
}

/** README 3.3: the selected day's window (CLOCK-3) and the number of its steps for each step size (CLOCK-4), in the input's order. */
class DayStepsResult(val startMs: Long, val endMs: Long, val stepCounts: List<Int>)

/** README 3.4: the day's sun periods in order, or null when they are unknown (LIGHT-2). */
class SunPeriodsResult(val periods: List<Period>?)

/** README 3.5: the height of each colour (TERR-1), in the input's order. */
class TerrariumDecodeResult(val heightsM: List<Double>)

/**
 * README 3.6: per point of the input, in order; and the decoded heights of the samples, in their
 * order, when the case has samples.
 */
class ElevationResult(val points: List<ElevationAt>, val sampleHeightsM: List<Double>? = null)

/**
 * The elevation at one point: [elevationM] NaN when it is unknown (EARTH-2, TERR-2); the tiles that
 * it needs (null: not recorded); the weights of the bilinear interpolation (null: not computed).
 */
class ElevationAt(
    val elevationM: Double,
    val tiles: Set<TileKey>? = null,
    val fractionEast: Double? = null,
    val fractionSouth: Double? = null
)

/**
 * README 3.7: h_eye, the ground height at the observer (NaN: unknown), and the horizon at each
 * azimuth of the input, in order; [azimuths] is null when there is no horizon (TERR-5) or the case
 * asked for none.
 */
class HorizonResult(val eyeM: Double, val azimuths: List<HorizonAt>?)

/** The horizon at one azimuth, taken between grid azimuths as TERR-4 and TERR-5 say. */
class HorizonAt(val lowerDeg: Double, val upperDeg: Double, val complete: Boolean)

/** README 3.8: H of TERR-5 at each point, in order. */
class HeightBoundResult(val boundsM: List<Double>)

/** README 3.9: the state at each instant or upper edge of the input, in order. */
class PointStateResult(val states: List<SunState>)

/**
 * README 3.10: every cell of the overlay. Each cell gives its state, its bounds in degrees (west and
 * east as the cell spans them, east > west), its sample point, whether its own ground height is
 * known (null where none was needed: at night, SKY-4), and, when the input asked for the agreement,
 * the point sunshine (LIGHT-1) at its sample point with the overlay's sun.
 */
class OverlayResult(val cells: List<OverlayCell>)

class OverlayCell(
    val state: SunState,
    val south: Double,
    val west: Double,
    val north: Double,
    val east: Double,
    val sample: LatLon,
    val groundKnown: Boolean?,
    val pointState: SunState? = null
)

/** README 3.11: metres on the ground per pt at the centre's latitude (EARTH-4). */
class MapScaleResult(val metresPerPt: Double)

/** README 3.12: per point of the input, in order. */
class Wgs84ToLv95Result(val points: List<Lv95At>)

/** LV95 east and north in metres, unrounded, and whether the position lies in LV95's area of use (EARTH-5). */
class Lv95At(val eastM: Double, val northM: Double, val defined: Boolean)

/** README 3.13. */
class Lv95ToWgs84Result(val position: LatLon)

/** README 3.14: the text as the app writes it. */
class CoordinateTextResult(val text: String)

/** README 3.15: per text, its position, or null when the app does not read it as coordinates. */
class CoordinateSearchResult(val positions: List<LatLon?>)

/** README 3.16: the distance to each target, in order. */
class DistanceResult(val distancesM: List<Double>)
