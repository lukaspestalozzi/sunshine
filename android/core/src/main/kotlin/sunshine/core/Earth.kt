package sunshine.core

import kotlin.math.PI
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sinh
import kotlin.math.sqrt
import kotlin.math.tan

// Positions, the earth and the map (EARTH-1 to EARTH-4, EARTH-6; design D4.1). Signatures by
// package 04; bodies by package 14.

/** The earth's mean radius in m (EARTH-3). */
const val EARTH_RADIUS_M = 6_371_000.0

/** The coefficient of refraction k (EARTH-3, TERR-4). */
const val REFRACTION_K = 0.13

/** The latitude limit of the map, as EARTH-2 writes it. */
const val MAX_LATITUDE = 85.0511287798

/** The size of a map tile in pt at its own zoom (EARTH-4: the world is 512 · 2^z pt wide). */
const val TILE_SIZE_PT = 512.0

/** The smallest map zoom (EARTH-4). */
const val MIN_MAP_ZOOM = 5.0

/** The largest map zoom (EARTH-4). */
const val MAX_MAP_ZOOM = 17.0

/** The map zoom held within [MIN_MAP_ZOOM] to [MAX_MAP_ZOOM], fractions kept (EARTH-4). NaN stays NaN. */
fun clampZoom(zoom: Double): Double = when {
    zoom < MIN_MAP_ZOOM -> MIN_MAP_ZOOM
    zoom > MAX_MAP_ZOOM -> MAX_MAP_ZOOM
    else -> zoom
}

/** The latitude held within ±[MAX_LATITUDE] (EARTH-2). NaN stays NaN. */
fun clampLatitude(lat: Double): Double = when {
    lat > MAX_LATITUDE -> MAX_LATITUDE
    lat < -MAX_LATITUDE -> -MAX_LATITUDE
    else -> lat
}

/** A longitude in −180 (included) to 180 (excluded); 180 itself becomes −180. */
fun normalizeLongitude(lon: Double): Double {
    if (lon >= -180.0 && lon < 180.0) return lon
    val wrapped = (lon + 180.0) - 360.0 * floor((lon + 180.0) / 360.0) - 180.0
    // Rounding can land exactly on 180 for a value just below a multiple of 360.
    return if (wrapped >= 180.0) wrapped - 360.0 else wrapped
}

/** The size of the whole world at a map zoom, in pt: 512 · 2^zoom (EARTH-4). */
fun worldSizePt(zoom: Double): Double = TILE_SIZE_PT * 2.0.pow(zoom)

/** The ground distance that one pt covers at a latitude and map zoom, in m (EARTH-4). */
fun metresPerPt(lat: Double, zoom: Double): Double = 2.0 * PI * EARTH_RADIUS_M * cos(Math.toRadians(lat)) / worldSizePt(zoom)

/**
 * A position in world pt at a map zoom: x to the east, y to the south, from the world's top left
 * (Web Mercator, EARTH-2, EARTH-4). The latitude is held within the map's limit first, so y lies
 * within the world; the longitude is taken as it is, so x may lie outside 0 to the world's size.
 */
fun toWorld(p: LatLon, zoom: Double): DoubleArray {
    val size = worldSizePt(zoom)
    val phi = Math.toRadians(clampLatitude(p.lat))
    val x = (p.lon + 180.0) / 360.0 * size
    val y = (1.0 - ln(tan(phi) + 1.0 / cos(phi)) / PI) / 2.0 * size
    return doubleArrayOf(x, y)
}

/**
 * The position at world pt [x], [y] at a map zoom; the inverse of [toWorld]. A point above or
 * below the world gives the latitude of the map's limit (EARTH-2); the longitude is brought into
 * −180 to 180 (x of one world's width or more wraps around).
 */
fun fromWorld(x: Double, y: Double, zoom: Double): LatLon {
    val size = worldSizePt(zoom)
    val lon = normalizeLongitude(x / size * 360.0 - 180.0)
    val n = PI * (1.0 - 2.0 * y.coerceIn(0.0, size) / size)
    val lat = clampLatitude(Math.toDegrees(atan(sinh(n))))
    return LatLon(lat, lon)
}

/** The zoom of the map tiles drawn at a map zoom: min(17, the zoom + 1, rounded half up) (EARTH-4). */
fun tileZoom(mapZoom: Double): Int = min(17, floor(mapZoom + 1.0 + 0.5).toInt())

/**
 * The global pixel of a position in the elevation tiles of a zoom (TERR-1): x, y, with pixel
 * centres at whole coordinates. With N = 512 · 2^n: x = (λ + 180) / 360 · N − 0.5 and
 * y = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5. The position is taken as it is: past the map's
 * limit y lies outside the world, where elevation is unknown (EARTH-2); that is the caller's matter.
 */
fun demPixel(p: LatLon, demZoom: Int): DoubleArray {
    val n = TILE_SIZE_PT * 2.0.pow(demZoom)
    val phi = Math.toRadians(p.lat)
    val x = (p.lon + 180.0) / 360.0 * n - 0.5
    val y = (1.0 - ln(tan(phi) + 1.0 / cos(phi)) / PI) / 2.0 * n - 0.5
    return doubleArrayOf(x, y)
}

/** The great-circle distance in m, by the haversine formula on the sphere of EARTH-3 (EARTH-6). */
fun distanceM(a: LatLon, b: LatLon): Double {
    val phi1 = Math.toRadians(a.lat)
    val phi2 = Math.toRadians(b.lat)
    val dPhi = phi2 - phi1
    val dLambda = Math.toRadians(b.lon - a.lon)
    val s1 = sin(dPhi / 2.0)
    val s2 = sin(dLambda / 2.0)
    val h = (s1 * s1 + cos(phi1) * cos(phi2) * s2 * s2).coerceIn(0.0, 1.0)
    return 2.0 * EARTH_RADIUS_M * asin(sqrt(h))
}

/** The initial bearing from [from] to [to], in degrees from north, clockwise, 0 to below 360 (EARTH-3). */
fun bearingDeg(from: LatLon, to: LatLon): Double {
    val phi1 = Math.toRadians(from.lat)
    val phi2 = Math.toRadians(to.lat)
    val dLambda = Math.toRadians(to.lon - from.lon)
    val y = sin(dLambda) * cos(phi2)
    val x = cos(phi1) * sin(phi2) - sin(phi1) * cos(phi2) * cos(dLambda)
    return normalizeDegrees(Math.toDegrees(atan2(y, x)))
}

/**
 * The position at [distanceM] from [from] along the great circle that leaves it at the initial
 * bearing [bearingDeg] (EARTH-3). The longitude is brought into −180 to 180.
 */
fun destination(from: LatLon, bearingDeg: Double, distanceM: Double): LatLon {
    val delta = distanceM / EARTH_RADIUS_M
    val theta = Math.toRadians(bearingDeg)
    val phi1 = Math.toRadians(from.lat)
    val lambda1 = Math.toRadians(from.lon)
    val sinPhi2 = (sin(phi1) * cos(delta) + cos(phi1) * sin(delta) * cos(theta)).coerceIn(-1.0, 1.0)
    val phi2 = asin(sinPhi2)
    val lambda2 = lambda1 + atan2(sin(theta) * sin(delta) * cos(phi1), cos(delta) - sin(phi1) * sinPhi2)
    return LatLon(Math.toDegrees(phi2), normalizeLongitude(Math.toDegrees(lambda2)))
}

/** An angle in degrees brought into 0 (included) to 360 (excluded). */
fun normalizeDegrees(deg: Double): Double {
    val r = deg % 360.0
    val n = if (r < 0.0) r + 360.0 else r
    return if (n >= 360.0) 0.0 else n
}

/**
 * A WGS 84 position in the Swiss grid LV95: east, north, in m, unrounded, by swisstopo's
 * approximate formulas (EARTH-5). Defined for any position; it means something only within
 * [inLv95Area].
 */
fun wgs84ToLv95(p: LatLon): DoubleArray {
    // swisstopo, "Approximate formulas for the transformation between Swiss projection
    // coordinates and WGS84": auxiliary values in units of 10 000″ from Bern's old observatory.
    val phi = (p.lat * 3600.0 - 169_028.66) / 10_000.0
    val lambda = (p.lon * 3600.0 - 26_782.5) / 10_000.0
    val east = 2_600_072.37 +
        211_455.93 * lambda -
        10_938.51 * lambda * phi -
        0.36 * lambda * phi * phi -
        44.54 * lambda * lambda * lambda
    val north = 1_200_147.07 +
        308_807.95 * phi +
        3_745.25 * lambda * lambda +
        76.63 * phi * phi -
        194.56 * lambda * lambda * phi +
        119.79 * phi * phi * phi
    return doubleArrayOf(east, north)
}

/** The WGS 84 position of a point of the Swiss grid LV95, by swisstopo's approximate formulas (EARTH-5, FIND-6). */
fun lv95ToWgs84(east: Double, north: Double): LatLon {
    val y = (east - 2_600_000.0) / 1_000_000.0
    val x = (north - 1_200_000.0) / 1_000_000.0
    val lambda = 2.677_909_4 +
        4.728_982 * y +
        0.791_484 * y * x +
        0.130_6 * y * x * x -
        0.043_6 * y * y * y
    val phi = 16.902_389_2 +
        3.238_272 * x -
        0.270_978 * y * y -
        0.002_528 * x * x -
        0.044_7 * y * y * x -
        0.014_0 * x * x * x
    // The auxiliary values are in units of 10 000″: degrees = value × 100 / 36.
    return LatLon(phi * 100.0 / 36.0, lambda * 100.0 / 36.0)
}

/** The southern bound of LV95's area of use in degrees, included (EARTH-5). */
const val LV95_SOUTH = 45.81

/** The northern bound of LV95's area of use in degrees, included (EARTH-5). */
const val LV95_NORTH = 47.81

/** The western bound of LV95's area of use in degrees, included (EARTH-5). */
const val LV95_WEST = 5.95

/** The eastern bound of LV95's area of use in degrees, included (EARTH-5). */
const val LV95_EAST = 10.50

/** Whether LV95 is shown for a position: within 45.81–47.81° N and 5.95–10.50° E, bounds included (EARTH-5). */
fun inLv95Area(p: LatLon): Boolean = p.lat >= LV95_SOUTH && p.lat <= LV95_NORTH && p.lon >= LV95_WEST && p.lon <= LV95_EAST
