package sunshine.core

import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.tan

// The pure parts of offline regions (REG-3, REG-4; design D4.4, D9 gap 5). Signatures by package
// 04; package 16 writes the bodies.

/** An area of the map in degrees. */
data class Bounds(val south: Double, val west: Double, val north: Double, val east: Double)

/** The smallest map zoom at which the visible area can be downloaded (REG-3). */
const val REGION_MIN_ZOOM = 11.0

/** The tile zooms of a region's map tiles (REG-4). */
val REGION_MAP_ZOOMS: IntRange = 6..17

/**
 * The elevation tiles of a region: each DEM zoom with the margin around the area that it covers
 * (REG-4 with TERR-4's table, design D9 gap 5). Zoom 13 covers the margin of zoom 14: TERR-2 reads
 * it where a tile of zoom 14 is not published, and a region holds it in any case, so that the
 * region's tiles are known before its download and a complete region works offline also there
 * (the scenario "A complete region holds the coarser tiles that replace unpublished elevation
 * tiles"). In the order of the download.
 */
val REGION_ELEVATION_MARGINS: List<Pair<Int, Double>> = listOf(
    14 to 1_500.0,
    13 to 1_500.0,
    12 to 6_000.0,
    11 to 25_000.0,
    10 to 150_000.0
)

/** The requests a region download starts in a second (NETW-4), for the estimate of REG-3. */
const val REGION_REQUESTS_PER_SECOND = 5

/** The ground length of one degree of latitude on the sphere of EARTH-3, in m (111 194.93 m). */
private const val METRES_PER_DEGREE = 2.0 * PI * EARTH_RADIUS_M / 360.0

/** The area that a view shows: its corners in world pt at its zoom, as positions (EARTH-2, EARTH-4). Across the 180° meridian, west > east. */
fun viewBounds(area: ViewArea): Bounds {
    val (cx, cy) = centreInWorld(area)
    val northWest = fromWorld(cx - area.widthPt / 2.0, cy - area.heightPt / 2.0, area.zoom)
    val southEast = fromWorld(cx + area.widthPt / 2.0, cy + area.heightPt / 2.0, area.zoom)
    return Bounds(south = southEast.lat, west = northWest.lon, north = northWest.lat, east = southEast.lon)
}

/** Whether a view crosses the 180° meridian (REG-3): its left or right edge lies beyond the world's. */
fun crossesAntimeridian(area: ViewArea): Boolean {
    val (cx, _) = centreInWorld(area)
    val size = worldSizePt(area.zoom)
    return cx - area.widthPt / 2.0 < 0.0 || cx + area.widthPt / 2.0 > size
}

private fun centreInWorld(area: ViewArea): DoubleArray = toWorld(LatLon(area.center.lat, normalizeLongitude(area.center.lon)), area.zoom)

/**
 * The map tiles of a region: every tile of tile zooms 6 to 17 that the area touches (REG-4), the
 * coarser zooms first, each row by row from the north-west.
 */
fun regionMapTiles(b: Bounds): Sequence<TileKey> = sequence {
    for (z in REGION_MAP_ZOOMS) yieldAll(tilesCovering(b, z))
}

/**
 * The elevation tiles of a region (REG-4, design D9 gap 5): for each DEM zoom of
 * [REGION_ELEVATION_MARGINS], every tile that the area touches once it is grown by the zoom's
 * margin and one pixel of that zoom (the bilinear interpolation of TERR-1 reads the pixel beyond a
 * sample). The margin is a box: the latitudes move by the margin's arc, the longitudes by its arc
 * at the grown box's latitude farthest from the equator, so that every ray of TERR-4 that starts in
 * the area stays inside it.
 */
fun regionElevationTiles(b: Bounds): Sequence<TileKey> = sequence {
    for ((z, margin) in REGION_ELEVATION_MARGINS) {
        val pixel = 2.0 * PI * EARTH_RADIUS_M / (DEM_TILE_PX * 2.0.pow(z))
        yieldAll(tilesCovering(grow(b, margin + pixel), z))
    }
}

/** The bounds grown by [metres] on every side, the latitudes held within the map's limit. */
internal fun grow(b: Bounds, metres: Double): Bounds {
    val dLat = metres / METRES_PER_DEGREE
    val south = max(b.south - dLat, -MAX_LATITUDE)
    val north = min(b.north + dLat, MAX_LATITUDE)
    val farthest = max(abs(south), abs(north))
    val dLon = metres / (METRES_PER_DEGREE * cos(Math.toRadians(farthest)))
    return Bounds(south, b.west - dLon, north, b.east + dLon)
}

/**
 * The tiles of zoom [z] (2^z columns and rows of Web Mercator) that the bounds touch. A tile that an
 * edge only meets is left out. Columns wrap around the 180° meridian (west > east, or edges beyond
 * ±180°), and a bounds as wide as the world gives every column once.
 */
internal fun tilesCovering(b: Bounds, z: Int): List<TileKey> {
    val n = 1 shl z
    val west = b.west
    var east = b.east
    if (east < west) east += 360.0
    val x0 = (west + 180.0) / 360.0 * n
    val x1 = (east + 180.0) / 360.0 * n
    val columns: List<Int> = if (x1 - x0 >= n) {
        (0 until n).toList()
    } else {
        val first = floor(x0).toInt()
        val last = max(first, ceil(x1).toInt() - 1)
        (first..last).map { Math.floorMod(it, n) }
    }
    val y0 = mercatorY(b.north) * n
    val y1 = mercatorY(b.south) * n
    val top = floor(y0).toInt().coerceIn(0, n - 1)
    val bottom = max(top, ceil(y1).toInt() - 1).coerceIn(0, n - 1)
    val out = ArrayList<TileKey>(columns.size * (bottom - top + 1))
    for (y in top..bottom) for (x in columns) out += TileKey(z, x, y)
    return out
}

/** Web Mercator's y of a latitude, 0 at the world's top and 1 at its bottom (EARTH-2). */
private fun mercatorY(lat: Double): Double {
    val phi = Math.toRadians(clampLatitude(lat))
    return (1.0 - ln(tan(phi) + 1.0 / cos(phi)) / PI) / 2.0
}

/**
 * The download button's information line (REG-3): `<w> × <h> km, <m> map tiles and <d> elevation
 * tiles, about <t> min`. w and h are the area's ground width at its middle latitude and its
 * height, each in km with one decimal, rounded half up (GEN-3); t is the larger tile count at
 * [REGION_REQUESTS_PER_SECOND] requests a second, in minutes, rounded up.
 */
fun estimateLine(b: Bounds, mapTiles: Int, elevationTiles: Int): String {
    var degreesWide = b.east - b.west
    if (degreesWide < 0.0) degreesWide += 360.0
    val widthKm = degreesWide * METRES_PER_DEGREE * cos(Math.toRadians((b.south + b.north) / 2.0)) / 1000.0
    val heightKm = (b.north - b.south) * METRES_PER_DEGREE / 1000.0
    val minutes = downloadMinutes(mapTiles, elevationTiles)
    return "${km(widthKm)} × ${km(heightKm)} km, $mapTiles map tiles and $elevationTiles elevation tiles, about $minutes min"
}

/** The minutes of REG-3's estimate: the larger tile count at 5 requests a second, rounded up. */
fun downloadMinutes(mapTiles: Int, elevationTiles: Int): Long {
    val perMinute = REGION_REQUESTS_PER_SECOND * 60L
    return (max(mapTiles, elevationTiles).toLong() + perMinute - 1L) / perMinute
}

private fun km(value: Double): String = BigDecimal.valueOf(value).setScale(1, RoundingMode.HALF_UP).toPlainString()
