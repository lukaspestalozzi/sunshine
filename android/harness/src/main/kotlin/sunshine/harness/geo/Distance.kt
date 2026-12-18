package sunshine.harness.geo

import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/** Great-circle distances and bearings on the sphere of EARTH-3 (R = 6371 km), the harness's own. */
object Distance {
    const val EARTH_RADIUS_M = 6_371_000.0

    private fun rad(d: Double) = d * Math.PI / 180.0

    /** The great-circle distance in metres (haversine). */
    fun metres(a: Position, b: Position): Double {
        val dLat = rad(b.lat - a.lat)
        val dLon = rad(b.lon - a.lon)
        val h = sin(dLat / 2) * sin(dLat / 2) + cos(rad(a.lat)) * cos(rad(b.lat)) * sin(dLon / 2) * sin(dLon / 2)
        return 2 * EARTH_RADIUS_M * asin(sqrt(h.coerceIn(0.0, 1.0)))
    }

    /** The initial bearing from [a] to [b], in degrees from north, clockwise, in [0, 360). */
    fun bearing(a: Position, b: Position): Double {
        val y = sin(rad(b.lon - a.lon)) * cos(rad(b.lat))
        val x = cos(rad(a.lat)) * sin(rad(b.lat)) - sin(rad(a.lat)) * cos(rad(b.lat)) * cos(rad(b.lon - a.lon))
        val deg = atan2(y, x) * 180.0 / Math.PI
        return (deg + 360.0) % 360.0
    }

    /** The difference of two angles around the circle, in [0, 180] (STEPS.md 3.8: 359.9° and 0.1° are 0.2° apart). */
    fun angleBetween(a: Double, b: Double): Double {
        val d = ((a - b) % 360.0 + 360.0) % 360.0
        return if (d > 180.0) 360.0 - d else d
    }
}
