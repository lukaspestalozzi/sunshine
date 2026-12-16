package sunshine.core

// Positions, the earth and the map (EARTH-1 to EARTH-4, EARTH-6; design D4.1). Signatures by
// package 04; package 14 writes the bodies.

/** The earth's mean radius in m (EARTH-3). */
const val EARTH_RADIUS_M = 6_371_000.0

/** The coefficient of refraction k (EARTH-3, TERR-4). */
const val REFRACTION_K = 0.13

/** The latitude limit of the map, as EARTH-2 writes it. */
const val MAX_LATITUDE = 85.0511287798

/** The latitude held within ±[MAX_LATITUDE] (EARTH-2). */
fun clampLatitude(lat: Double): Double = TODO("package 14")

/** The size of the whole world at a map zoom, in pt: 512 · 2^zoom (EARTH-4). */
fun worldSizePt(zoom: Double): Double = TODO("package 14")

/** The ground distance that one pt covers at a latitude and map zoom, in m (EARTH-4). */
fun metresPerPt(lat: Double, zoom: Double): Double = TODO("package 14")

/** A position in world pt at a map zoom: x to the east, y to the south, from the world's top left. */
fun toWorld(p: LatLon, zoom: Double): DoubleArray = TODO("package 14")

/** The position at world pt [x], [y] at a map zoom; the inverse of [toWorld]. */
fun fromWorld(x: Double, y: Double, zoom: Double): LatLon = TODO("package 14")

/** The zoom of the map tiles drawn at a map zoom: min(17, the zoom + 1, rounded half up) (EARTH-4). */
fun tileZoom(mapZoom: Double): Int = TODO("package 14")

/** The global pixel of a position in the elevation tiles of a zoom (TERR-1): x, y. */
fun demPixel(p: LatLon, demZoom: Int): DoubleArray = TODO("package 14")

/** The great-circle distance in m (EARTH-3). */
fun distanceM(a: LatLon, b: LatLon): Double = TODO("package 14")

/** The initial bearing from [from] to [to], in degrees from north, clockwise, 0 to below 360 (EARTH-3). */
fun bearingDeg(from: LatLon, to: LatLon): Double = TODO("package 14")

/** The position at [distanceM] from [from] along the initial bearing [bearingDeg] (EARTH-3). */
fun destination(from: LatLon, bearingDeg: Double, distanceM: Double): LatLon = TODO("package 14")

/** A WGS 84 position in the Swiss grid LV95: east, north, in m (EARTH-6). */
fun wgs84ToLv95(p: LatLon): DoubleArray = TODO("package 14")

/** The WGS 84 position of a point of the Swiss grid LV95 (EARTH-6). */
fun lv95ToWgs84(east: Double, north: Double): LatLon = TODO("package 14")

/** Whether LV95 is shown for a position (EARTH-5). */
fun inLv95Area(p: LatLon): Boolean = TODO("package 14")
