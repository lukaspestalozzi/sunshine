package sunshine.core

// The types that every layer shares (design D4.1). Pure: no Android, no clock, no I/O.

/** A position in degrees, WGS 84 (EARTH-1). */
data class LatLon(val lat: Double, val lon: Double)

/** The map's camera: its centre and its map zoom, 5 to 17 (EARTH-4). The map is always north-up and flat. */
data class Camera(val center: LatLon, val zoom: Double)

/** A view of the map: its centre, its map zoom and its size in pt. */
data class ViewArea(val center: LatLon, val zoom: Double, val widthPt: Double, val heightPt: Double)

/** The sun's geometric position (SKY-1): azimuth from north, clockwise, and elevation, in degrees. */
data class SunPosition(val azimuthDeg: Double, val elevationDeg: Double)

/** The state of a point at one instant (LIGHT-1). */
enum class SunState { SUN, SHADE, UNKNOWN }

/** The state of a step of the time tape (INFO-6). */
enum class StepState { NIGHT, SUN, SHADE, UNKNOWN, NOT_COMPUTED }

/** Asked by long calculations between their parts: true when their result is no longer wanted. */
fun interface Cancel {
    fun cancelled(): Boolean
}
