package sunshine.harness.geo

import kotlin.math.PI
import kotlin.math.atan
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.pow
import kotlin.math.tan

/**
 * The harness's own Web Mercator (EARTH-2, EARTH-4), so that a check never uses the app's
 * calculations (design D6): at map zoom z the world is 512 · 2^z pt wide; tiles of SRC-1 are 256
 * px for the map and 512 px for the elevation, numbered from the top left.
 */
object Mercator {
    /** The latitude where Web Mercator's square world ends (EARTH-2). */
    const val LAT_LIMIT = 85.0511287798

    /** The world's width in pt at map zoom [zoom]. */
    fun worldPt(zoom: Double): Double = 512.0 * 2.0.pow(zoom)

    /** The position's x in [0, 1) of the world's width. */
    fun x(lon: Double): Double = (lon + 180.0) / 360.0

    /** The position's y in [0, 1] of the world's height, from the top. */
    fun y(lat: Double): Double {
        val phi = lat.coerceIn(-LAT_LIMIT, LAT_LIMIT) * PI / 180.0
        return (1.0 - ln(tan(phi) + 1.0 / cos(phi)) / PI) / 2.0
    }

    fun lon(x: Double): Double = x * 360.0 - 180.0

    fun lat(y: Double): Double = atan(kotlin.math.sinh(PI * (1.0 - 2.0 * y))) * 180.0 / PI

    /** Where [p] lies relative to [centre] at map zoom [zoom], in pt (x to the right, y downwards). */
    fun offsetPt(centre: Position, p: Position, zoom: Double): Pair<Double, Double> {
        val w = worldPt(zoom)
        var dx = (x(p.lon) - x(centre.lon)) * w
        if (dx > w / 2) dx -= w
        if (dx < -w / 2) dx += w
        return dx to (y(p.lat) - y(centre.lat)) * w
    }

    /** The position at an offset in pt from [centre] at map zoom [zoom]. */
    fun at(centre: Position, dxPt: Double, dyPt: Double, zoom: Double): Position {
        val w = worldPt(zoom)
        var nx = x(centre.lon) + dxPt / w
        nx -= kotlin.math.floor(nx)
        return Position(lat(y(centre.lat) + dyPt / w), lon(nx))
    }

    /** The tile at tile zoom [z] that holds [p]. */
    fun tileOf(p: Position, z: Int): TileKeyH {
        val n = 1 shl z
        val tx = (x(p.lon) * n).toInt().coerceIn(0, n - 1)
        val ty = (y(p.lat) * n).toInt().coerceIn(0, n - 1)
        return TileKeyH(z, tx, ty)
    }

    /** The north-west corner of a tile. */
    fun corner(key: TileKeyH): Position {
        val n = (1 shl key.z).toDouble()
        return Position(lat(key.y / n), lon(key.x / n))
    }
}
