package sunshine.harness.cases

import java.time.LocalDate
import java.time.ZoneId
import sunshine.core.LatLon
import sunshine.core.TileKey

// The inputs of the kinds of `spec/cases/README.md` section 3, as `CaseFile` reads them from
// `[input]`: every time already an instant (README 2.3), every position a LatLon (2.1, 2.2). A kind's
// adapter (`kinds/`) receives its form and the case's terrain (`CaseEnv`). Trust-critical (QA-8): it
// is what the case runner hands to the app's code.

/** The kinds of README section 3, by their names in `case.toml`. */
enum class Kind(val id: String) {
    SUN_POSITION("sun-position"),
    SUN_EVENTS("sun-events"),
    DAY_STEPS("day-steps"),
    SUN_PERIODS("sun-periods"),
    TERRARIUM_DECODE("terrarium-decode"),
    ELEVATION("elevation"),
    HORIZON("horizon"),
    HEIGHT_BOUND("height-bound"),
    POINT_STATE("point-state"),
    OVERLAY("overlay"),
    MAP_SCALE("map-scale"),
    WGS84_TO_LV95("wgs84-to-lv95"),
    LV95_TO_WGS84("lv95-to-wgs84"),
    COORDINATE_TEXT("coordinate-text"),
    COORDINATE_SEARCH("coordinate-search"),
    DISTANCE("distance")
    ;

    companion object {
        fun of(id: String): Kind? = entries.firstOrNull { it.id == id }
    }
}

/** The input of one case, by its kind. */
sealed interface KindInput

/** README 3.1: a position and an instant. */
data class SunPositionInput(val position: LatLon, val date: LocalDate, val zone: ZoneId, val instantMs: Long) : KindInput

/** README 3.2: a position and the selected date in the device's zone. */
data class SunEventsInput(val position: LatLon, val date: LocalDate, val zone: ZoneId) : KindInput

/** README 3.3: the selected date in the device's zone and the step sizes of CLOCK-4, in minutes. */
data class DayStepsInput(val date: LocalDate, val zone: ZoneId, val stepMinutes: List<Int>) : KindInput

/**
 * README 3.4: a position and the selected date; [horizonDeg] is a synthetic horizon, complete, at
 * this angle at every azimuth (then the case reads no terrain), or null for the horizon of the
 * position from the tiles of `dem`.
 */
data class SunPeriodsInput(val position: LatLon, val date: LocalDate, val zone: ZoneId, val horizonDeg: Double?) : KindInput

/** README 3.5: pixel colours, each 0xRRGGBB as stored in the file. */
data class TerrariumDecodeInput(val rgb: List<Int>) : KindInput

/**
 * README 3.6: the elevation at [points] at the DEM zoom [zoom]. The data come from exactly one of:
 * the tiles of `dem`; [syntheticTile]; [samples]; or nothing, and then the runner records the tiles
 * that the app's elevation code needs ([recorded]). The case's `CaseEnv` serves them.
 */
data class ElevationInput(
    val points: List<LatLon>,
    val zoom: Int,
    val syntheticTile: SyntheticTile?,
    val samples: List<Sample>?,
    val recorded: Boolean
) : KindInput

/** README 3.6: one synthetic tile 0/0/0 of [sizePx] × [sizePx] px with these heights, rows from the top, each from the left. */
data class SyntheticTile(val sizePx: Int, val heightsM: List<List<Double>>)

/** README 3.6: a pixel of a pinned tile copied into the case: its tile, column and row from the top left, colour 0xRRGGBB. */
data class Sample(val tile: TileKey, val column: Int, val row: Int, val rgb: Int)

/**
 * README 3.7: the horizon of [observer] at [azimuthsDeg] (null when the case expects only `eye_m`),
 * on the synthetic [terrain] or, when it is null, on the tiles of `dem`.
 */
data class HorizonInput(val observer: LatLon, val azimuthsDeg: List<Double>?, val terrain: SyntheticTerrain?) : KindInput

/** README 3.8: the positions whose height bound H of TERR-5 is asked. */
data class HeightBoundInput(val points: List<LatLon>) : KindInput

/** README 3.9: the state of [position] under [sun], on the synthetic [terrain] or, when it is null, on the tiles of `dem`. */
data class PointStateInput(val position: LatLon, val terrain: SyntheticTerrain?, val sun: PointSun) : KindInput

/** The sun of a point-state case: computed at instants, or synthetic (README 2.6). */
sealed interface PointSun {
    /** The computed sun at each of [instantsMs] (the case's `times` on [date] in [zone]). */
    data class AtInstants(val date: LocalDate, val zone: ZoneId, val instantsMs: List<Long>) : PointSun

    /** A synthetic sun: one azimuth and an upper edge (SKY-2) per entry, in place of the computed one. */
    data class Synthetic(val azimuthDeg: Double, val upperEdgesDeg: List<Double>) : PointSun
}

/** The shade resolutions of OVL-9 that a case can name, with their cell size in pt and their step in minutes. */
enum class Resolution(val label: String, val cellPt: Int, val stepMinutes: Int) {
    FAST("Fast", 4, 10),
    NORMAL("Normal", 2, 5),
    DETAILED("Detailed", 1, 5)
    ;

    companion object {
        fun of(label: String): Resolution? = entries.firstOrNull { it.label == label }
    }
}

/**
 * README 3.10: the overlay of one instant for the map view of [widthPt] × [heightPt] pt centred at
 * [centre] at map zoom [zoom], with [resolution], on the synthetic [terrain] (anchored at the centre)
 * or, when it is null, on the tiles of `dem`, under [sun]. The adapter returns every cell, and for
 * [agreementWanted] also the point sunshine at each cell's sample point.
 */
data class OverlayInput(
    val centre: LatLon,
    val zoom: Double,
    val widthPt: Double,
    val heightPt: Double,
    val resolution: Resolution,
    val terrain: SyntheticTerrain?,
    val sun: OverlaySun,
    val agreementWanted: Boolean
) : KindInput

/** The sun of an overlay case: computed at the map centre at an instant, or synthetic (README 2.6). */
sealed interface OverlaySun {
    data class AtInstant(val date: LocalDate, val zone: ZoneId, val instantMs: Long) : OverlaySun

    data class Synthetic(val azimuthDeg: Double, val upperEdgeDeg: Double) : OverlaySun
}

/** README 3.11: the map view whose scale is asked. */
data class MapScaleInput(val centre: LatLon, val zoom: Double, val widthPt: Double, val heightPt: Double) : KindInput

/** README 3.12: positions to convert to LV95. */
data class Wgs84ToLv95Input(val points: List<LatLon>) : KindInput

/** README 3.13: LV95 coordinates to convert to WGS84. */
data class Lv95ToWgs84Input(val eastM: Double, val northM: Double) : KindInput

/** The `Coordinates` setting's formats (EARTH-5) by the names that a case writes. */
enum class CoordinateFormat(val label: String) {
    DECIMAL("Decimal"),
    DMS("Degrees, minutes, seconds"),
    LV95("Swiss grid LV95")
    ;

    companion object {
        fun of(label: String): CoordinateFormat? = entries.firstOrNull { it.label == label }
    }
}

/** README 3.14: a position and the format of its text. */
data class CoordinateTextInput(val position: LatLon, val format: CoordinateFormat) : KindInput

/** README 3.15: search texts, as typed. */
data class CoordinateSearchInput(val texts: List<String>) : KindInput

/** README 3.16: the distances from [from] to each of [to]. */
data class DistanceInput(val from: LatLon, val to: List<LatLon>) : KindInput

/**
 * The synthetic terrain of README 2.5, as the case writes it. `CaseEnv.synthetic` gives the height
 * that it defines at every position (`SyntheticGround`).
 */
data class SyntheticTerrain(
    val groundM: Double,
    val plainM: Double,
    val sectors: List<Sector>,
    val bands: List<Band>,
    val missing: List<Missing>
)

/** A sector of README 2.5: from [fromM] ≤ d < [toM], azimuths from [azimuthFromDeg] clockwise to [azimuthToDeg], both included. */
data class Sector(val fromM: Double, val toM: Double, val azimuthFromDeg: Double, val azimuthToDeg: Double, val height: SectorHeight)

/** The one height of a sector (README 2.5). */
sealed interface SectorHeight {
    data class Absolute(val heightM: Double) : SectorHeight

    data class AboveEye(val aboveM: Double) : SectorHeight

    /** Terrain that appears at this elevation angle α from the anchor (TERR-4, EARTH-3). */
    data class Elevation(val angleDeg: Double) : SectorHeight
}

/** A band of README 2.5: [northFromM] ≤ n < [northToM], at every longitude. */
data class Band(val northFromM: Double, val northToM: Double, val heightM: Double)

/** A sector of missing heights (README 2.5): positions there behave as positions in an unavailable tile. */
data class Missing(val fromM: Double, val toM: Double, val azimuthFromDeg: Double, val azimuthToDeg: Double)
