package sunshine.harness.world

import java.util.concurrent.ConcurrentHashMap
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sinh
import kotlin.math.sqrt
import kotlin.math.tan
import sunshine.app.platform.PlatformDecoder
import sunshine.harness.geo.Position
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.Params

/**
 * The world's terrain (STEPS.md 4.3), which reaches the app only as elevation tiles (QA-6),
 * Terrarium-encoded (TERR-1), at every zoom the app asks for. The default of 4.1 is a plain at
 * 500 m everywhere within the latitude limit, served as one uniform lossless WebP tile of 512 ×
 * 512 px, encoded once. Steps 20 and 21 give a [SyntheticTerrain], step 22 the pinned tile sets
 * ([PinnedTerrain]).
 *
 * The elevation server answers each tile by [answer]: HTTP 200 with the tile's WebP, 404 where the
 * terrain publishes none, 500 where the tile is unavailable (4.3: a tile that touches a position
 * without a height). Thread-safe: the app's requests come from any thread.
 */
open class Terrain {
    /** The plain's height (4.1). */
    open val plainM: Double = DEFAULT_PLAIN_M

    /** What the terrain holds for [key]. */
    open fun serve(key: TileKeyH): TerrainTile = TerrainTile.Data(WebpWriter.uniformTile(Terrarium.argb(plainM))) {
        IntArray(TILE_PX * TILE_PX) { Terrarium.argb(plainM) }
    }

    /** The elevation server's answer for [key] (STEPS.md 4.2, 4.3): 200 with the tile, 404 not published, 500 unavailable. */
    fun answer(key: TileKeyH): Outcome.Answer = when (val t = serve(key)) {
        is TerrainTile.Data -> Outcome.Answer(200, Servers.headers("image/webp"), t.bytes)
        TerrainTile.NotPublished -> Outcome.Answer(404, Servers.headers("text/plain"), ByteArray(0))
        is TerrainTile.Unavailable -> Outcome.Answer(500, Servers.headers("text/plain"), ByteArray(0))
    }

    /** The answer's tile for [key], or null where the server sends no tile (not published or unavailable). */
    fun tile(key: TileKeyH): ByteArray? = (serve(key) as? TerrainTile.Data)?.bytes

    /**
     * The pixels of the tile [key] as the server's WebP holds them (ARGB, 512 × 512, row by row), or
     * null where it sends no tile: for an answer rule that changes a tile (step 15, `a pixel of
     * {height}`), which encodes them again with [WebpWriter.encode].
     */
    fun pixels(key: TileKeyH): IntArray? = (serve(key) as? TerrainTile.Data)?.pixels?.invoke()

    companion object {
        /** The default plain of STEPS.md 4.1, in metres. */
        const val DEFAULT_PLAIN_M = 500.0

        /** An elevation tile's side in px (SRC-1). */
        const val TILE_PX = 512
    }
}

/** What a terrain holds for one tile. */
sealed interface TerrainTile {
    /** A tile with data: its WebP [bytes], and its pixels, computed again on demand. */
    class Data(val bytes: ByteArray, val pixels: () -> IntArray) : TerrainTile

    /** Not published: the server answers 404 (TERR-2). */
    data object NotPublished : TerrainTile

    /** Unavailable: the server answers 500 (STEPS.md 4.3). */
    class Unavailable(val why: String) : TerrainTile
}

/**
 * A synthetic terrain (steps 20 and 21, STEPS.md 4.3): a height for every position, or none in a
 * `no heights` part. Each tile is drawn from it: every pixel holds the height at the pixel's
 * centre (TERR-1: global pixel coordinates are whole at the centres), rounded to the nearest 1/256
 * m, encoded as a lossless 512 × 512 px WebP without alpha. A tile whose square, edges included,
 * touches a position without a height is unavailable as a whole (HTTP 500), at every zoom.
 *
 * Step 21's terrain is anchored at [anchor]: d and θ are the great-circle distance and the initial
 * bearing from the anchor on the sphere of EARTH-3 (R = 6371 km), n the distance north of the
 * anchor (the latitude difference in radians times R). Where several parts hold a position, the
 * first of these applies: no heights, the ground (d ≤ 5 m), the first sector that holds it, the
 * first band that holds it, the plain. All of it is the harness's own arithmetic, never the app's
 * (design D6).
 *
 * Tiles are computed when the app first asks for them and kept for the scenario; a tile of one
 * height everywhere is the uniform tile of that height, encoded once ([WebpWriter.uniformTile]). A
 * height that Terrarium cannot hold is reported to [onFault] (it fails the scenario) and makes
 * the tile unavailable.
 *
 * The test whether a tile touches a `no heights` part samples the tile's pixel centres and its
 * edges at every quarter pixel: a part that lies inside one tile between those samples, narrower
 * than a quarter pixel of the tile's zoom (13 m at zoom 10), is not seen. Scenarios use parts of
 * kilometres.
 */
class SyntheticTerrain private constructor(
    /** The anchor of step 21, or null for a plain (step 20). */
    val anchor: Position?,
    /** The anchor's ground (step 21's `ground`, default 500 m). */
    val groundM: Double,
    override val plainM: Double,
    val sectors: List<Sector>,
    val bands: List<Band>,
    val missing: List<Missing>,
    private val onFault: (String) -> Unit
) : Terrain() {
    /** The height of a sector (step 21): absolute, above the anchor's ground, or seen at an elevation angle. */
    sealed interface SectorHeight {
        data class Absolute(val heightM: Double) : SectorHeight

        data class AboveGround(val aboveM: Double) : SectorHeight

        data class AtAngle(val angleDeg: Double) : SectorHeight
    }

    /** `sector`: from ≤ d < to, θ from [azimuthFromDeg] clockwise to [azimuthToDeg], both included. */
    data class Sector(val fromM: Double, val toM: Double, val azimuthFromDeg: Double, val azimuthToDeg: Double, val height: SectorHeight)

    /** `band`: from ≤ n < to, at every longitude, an absolute height. */
    data class Band(val northFromM: Double, val northToM: Double, val heightM: Double)

    /** `no heights`: from ≤ d < to and θ in the azimuths: no height. */
    data class Missing(val fromM: Double, val toM: Double, val azimuthFromDeg: Double, val azimuthToDeg: Double)

    private val tiles = ConcurrentHashMap<TileKeyH, TerrainTile>()

    /** The height at a position in metres, NaN where the terrain has none. */
    fun heightAt(lat: Double, lon: Double): Double {
        val a = anchor ?: return plainM
        val g = Geometry(a)
        val latR = Math.toRadians(lat)
        val dLon = Geometry.wrap(Math.toRadians(lon - a.lon))
        val d = g.distance(latR, dLon)
        val theta = g.bearing(latR, dLon)
        val north = Math.toRadians(lat - a.lat) * EARTH_RADIUS_M
        return heightAt(d, theta, north)
    }

    private fun heightAt(d: Double, theta: Double, north: Double): Double {
        for (m in missing) if (d >= m.fromM && d < m.toM && within(theta, m.azimuthFromDeg, m.azimuthToDeg)) return Double.NaN
        if (d <= GROUND_RADIUS_M) return groundM
        for (s in sectors) {
            if (d >= s.fromM && d < s.toM && within(theta, s.azimuthFromDeg, s.azimuthToDeg)) return sectorHeight(s, d)
        }
        for (b in bands) if (north >= b.northFromM && north < b.northToM) return b.heightM
        return plainM
    }

    private fun sectorHeight(s: Sector, d: Double): Double = when (val h = s.height) {
        is SectorHeight.Absolute -> h.heightM
        is SectorHeight.AboveGround -> groundM + h.aboveM
        is SectorHeight.AtAngle -> groundM + d * tan(Math.toRadians(h.angleDeg)) + d * d * (1 - REFRACTION_K) / (2 * EARTH_RADIUS_M)
    }

    override fun serve(key: TileKeyH): TerrainTile = tiles.computeIfAbsent(key) { draw(it) }

    private fun draw(key: TileKeyH): TerrainTile {
        val a = anchor ?: return uniform(plainM, key)
        val box = TileBox(key)
        val g = Geometry(a)
        val near = box.near(g)
        // Which parts may touch the tile (a bound that never misses one).
        val missingNear = missing.filter { near.mayHold(it.fromM, it.toM, it.azimuthFromDeg, it.azimuthToDeg) }
        val sectorsNear = sectors.filter { near.mayHold(it.fromM, it.toM, it.azimuthFromDeg, it.azimuthToDeg) }
        val bandsNear = bands.filter { box.northMinM(a) < it.northToM && box.northMaxM(a) >= it.northFromM }
        val groundNear = near.minM <= GROUND_RADIUS_M
        if (missingNear.isNotEmpty()) {
            val hole = box.touches(g) { d, theta ->
                missingNear.any {
                    d >= it.fromM && d < it.toM &&
                        within(theta, it.azimuthFromDeg, it.azimuthToDeg)
                }
            }
            if (hole != null) return TerrainTile.Unavailable("the tile $key touches a position without a height at $hole")
        }
        if (sectorsNear.isEmpty() && bandsNear.isEmpty() && !groundNear) return uniform(plainM, key)
        val heights = box.heights(g) { d, theta, north -> heightAt(d, theta, north) }
        return tileOf(key, heights)
    }

    private fun uniform(heightM: Double, key: TileKeyH): TerrainTile {
        if (!Terrarium.holds(heightM)) return unencodable(key, heightM)
        val argb = Terrarium.argb(heightM)
        return TerrainTile.Data(WebpWriter.uniformTile(argb)) { IntArray(TILE_PX * TILE_PX) { argb } }
    }

    private fun tileOf(key: TileKeyH, heights: DoubleArray): TerrainTile {
        val argb = IntArray(heights.size)
        for (i in heights.indices) {
            val h = heights[i]
            if (!Terrarium.holds(h)) return unencodable(key, h)
            argb[i] = Terrarium.argb(h)
        }
        val first = argb[0]
        if (argb.all { it == first }) return TerrainTile.Data(WebpWriter.uniformTile(first)) { IntArray(TILE_PX * TILE_PX) { first } }
        return TerrainTile.Data(WebpWriter.encode(TILE_PX, TILE_PX, argb)) { argb.clone() }
    }

    private fun unencodable(key: TileKeyH, heightM: Double): TerrainTile {
        val why = "the terrain's height $heightM m in the elevation tile $key cannot be encoded: Terrarium holds " +
            "${Terrarium.MIN_M} m to ${Terrarium.MAX_M} m (TERR-1)"
        onFault(why)
        return TerrainTile.Unavailable(why)
    }

    /** The great-circle distance and initial bearing from one anchor, with the anchor's trigonometry kept. */
    private class Geometry(val anchor: Position) {
        val latA = Math.toRadians(anchor.lat)
        val sinA = sin(latA)
        val cosA = cos(latA)

        fun distance(latR: Double, dLon: Double): Double {
            val sLat = sin((latR - latA) / 2)
            val sLon = sin(dLon / 2)
            val h = sLat * sLat + cosA * cos(latR) * sLon * sLon
            return 2 * EARTH_RADIUS_M * asin(sqrt(h.coerceIn(0.0, 1.0)))
        }

        /** The initial bearing in degrees, [0, 360). */
        fun bearing(latR: Double, dLon: Double): Double {
            val y = sin(dLon) * cos(latR)
            val x = cosA * sin(latR) - sinA * cos(latR) * cos(dLon)
            val deg = Math.toDegrees(atan2(y, x))
            return if (deg < 0) deg + 360.0 else deg
        }

        companion object {
            /** A longitude difference in radians, into [−π, π]. */
            fun wrap(r: Double): Double {
                var v = r % (2 * PI)
                if (v > PI) v -= 2 * PI
                if (v < -PI) v += 2 * PI
                return v
            }
        }
    }

    /**
     * A bound of the distances and bearings from the anchor that a tile's square holds: every
     * point of the square is within [radiusM] of its centre (the farthest of its corners and edge
     * midpoints, with a margin), so its distance is within [minM]..[maxM] and its bearing within
     * [halfWidthDeg] of the centre's.
     */
    private class Near(val minM: Double, val maxM: Double, val centreBearing: Double, val halfWidthDeg: Double) {
        fun mayHold(fromM: Double, toM: Double, azFrom: Double, azTo: Double): Boolean {
            if (maxM < fromM || minM >= toM) return false
            if (halfWidthDeg >= 180.0) return true
            return arcsOverlap(centreBearing - halfWidthDeg, 2 * halfWidthDeg, azFrom, azTo)
        }
    }

    /** One tile's square and its pixel centres (TERR-1). */
    private class TileBox(val key: TileKeyH) {
        val n = TILE_PX.toDouble() * (1L shl key.z)
        val x0 = key.x.toDouble() * TILE_PX
        val y0 = key.y.toDouble() * TILE_PX

        /** The longitude in degrees at global pixel coordinate [x] (pixel centres are whole). */
        fun lon(x: Double): Double = (x + 0.5) / n * 360.0 - 180.0

        /** The latitude in degrees at global pixel coordinate [y]. */
        fun lat(y: Double): Double = Math.toDegrees(atan(sinh(PI * (1 - 2 * (y + 0.5) / n))))

        // The square's edges, in global pixel coordinates: half a pixel outside the outer centres.
        val west = x0 - 0.5
        val east = x0 + TILE_PX - 0.5
        val north = y0 - 0.5
        val south = y0 + TILE_PX - 0.5

        fun northMinM(a: Position) = Math.toRadians(lat(south) - a.lat) * EARTH_RADIUS_M

        fun northMaxM(a: Position) = Math.toRadians(lat(north) - a.lat) * EARTH_RADIUS_M

        fun near(g: Geometry): Near {
            val cx = (west + east) / 2
            val cy = (north + south) / 2
            val cLat = Math.toRadians(lat(cy))
            val cLon = lon(cx)
            val corners = listOf(
                west to north,
                east to north,
                west to south,
                east to south,
                cx to north,
                cx to south,
                west to cy,
                east to cy
            )
            val centre = Geometry(Position(Math.toDegrees(cLat), cLon))
            var radius = 0.0
            for ((px, py) in corners) {
                val r = centre.distance(Math.toRadians(lat(py)), Geometry.wrap(Math.toRadians(lon(px) - cLon)))
                radius = maxOf(radius, r)
            }
            radius = radius * 1.01 + 1.0
            val dLon = Geometry.wrap(Math.toRadians(cLon - g.anchor.lon))
            val dc = g.distance(cLat, dLon)
            val bearing = g.bearing(cLat, dLon)
            val half =
                if (dc <= radius) {
                    180.0
                } else {
                    val ratio = sin(radius / EARTH_RADIUS_M) / sin(dc / EARTH_RADIUS_M)
                    if (ratio >= 1.0) 180.0 else Math.toDegrees(asin(ratio)) * 1.01 + 0.01
                }
            return Near(maxOf(0.0, dc - radius), dc + radius, bearing, half)
        }

        /**
         * The first sample of the square (its pixel centres, and its edges at every quarter pixel)
         * at which [hit] holds, as a text, or null.
         */
        fun touches(g: Geometry, hit: (Double, Double) -> Boolean): String? {
            fun at(x: Double, y: Double): String? {
                val latR = Math.toRadians(lat(y))
                val dLon = Geometry.wrap(Math.toRadians(lon(x) - g.anchor.lon))
                return if (hit(g.distance(latR, dLon), g.bearing(latR, dLon))) "${Math.toDegrees(latR)}° N, ${lon(x)}° E" else null
            }
            val steps = TILE_PX * EDGE_SAMPLES
            for (k in 0..steps) {
                val t = k.toDouble() / EDGE_SAMPLES
                at(west + t, north)?.let { return it }
                at(west + t, south)?.let { return it }
                at(west, north + t)?.let { return it }
                at(east, north + t)?.let { return it }
            }
            var found: String? = null
            forEachPixel(g) { _, d, theta, latR, lonD ->
                if (found == null && hit(d, theta)) found = "${Math.toDegrees(latR)}° N, $lonD° E"
            }
            return found
        }

        /** The heights at the pixel centres, row by row. */
        fun heights(g: Geometry, height: (Double, Double, Double) -> Double): DoubleArray {
            val out = DoubleArray(TILE_PX * TILE_PX)
            forEachPixel(g) { i, d, theta, latR, _ ->
                out[i] = height(d, theta, (latR - g.latA) * EARTH_RADIUS_M)
            }
            return out
        }

        /** Every pixel centre: its index, distance and bearing from the anchor, latitude (radians) and longitude (degrees). */
        private inline fun forEachPixel(g: Geometry, action: (Int, Double, Double, Double, Double) -> Unit) {
            val lons = DoubleArray(TILE_PX) { lon(x0 + it) }
            val dLons = DoubleArray(TILE_PX) { Geometry.wrap(Math.toRadians(lons[it] - g.anchor.lon)) }
            val sinHalf = DoubleArray(TILE_PX) { sin(dLons[it] / 2).let { s -> s * s } }
            val sinD = DoubleArray(TILE_PX) { sin(dLons[it]) }
            val cosD = DoubleArray(TILE_PX) { cos(dLons[it]) }
            for (j in 0 until TILE_PX) {
                val latR = Math.toRadians(lat(y0 + j))
                val sinLat = sin(latR)
                val cosLat = cos(latR)
                val sLat = sin((latR - g.latA) / 2)
                val aLat = sLat * sLat
                val k = g.cosA * cosLat
                val xLat = g.cosA * sinLat
                val yLat = g.sinA * cosLat
                for (i in 0 until TILE_PX) {
                    val h = aLat + k * sinHalf[i]
                    val d = 2 * EARTH_RADIUS_M * asin(sqrt(h.coerceIn(0.0, 1.0)))
                    var deg = Math.toDegrees(atan2(sinD[i] * cosLat, xLat - yLat * cosD[i]))
                    if (deg < 0) deg += 360.0
                    action(j * TILE_PX + i, d, deg, latR, lons[i])
                }
            }
        }
    }

    companion object {
        /** EARTH-3: the sphere's radius in metres and the terrain refraction coefficient. */
        const val EARTH_RADIUS_M = 6_371_000.0
        const val REFRACTION_K = 0.13

        /** Step 21: the anchor's ground holds within 5 m of the anchor. */
        const val GROUND_RADIUS_M = 5.0

        /** The default ground of step 21. */
        const val DEFAULT_GROUND_M = 500.0

        /** Samples per pixel along a tile's edges. */
        private const val EDGE_SAMPLES = 4

        /** Step 20: every position has [heightM]. */
        fun plain(heightM: Double): SyntheticTerrain {
            require(Terrarium.holds(heightM)) {
                "a plain at $heightM m cannot be encoded: Terrarium holds ${Terrarium.MIN_M} m to ${Terrarium.MAX_M} m (TERR-1)"
            }
            return SyntheticTerrain(null, heightM, heightM, emptyList(), emptyList(), emptyList()) {}
        }

        /**
         * Whether [theta] lies from [from] clockwise to [to], both included (step 21). A range that
         * holds every grid azimuth of TERR-4, such as `0°–359.75°`, is every direction: the
         * reading of this harness for terrain, whose positions lie between grid azimuths too.
         */
        fun within(theta: Double, from: Double, to: Double): Boolean {
            val extent = extent(from, to)
            if (extent >= 360.0) return true
            return (theta - from).mod(360.0) <= extent + 1e-12
        }

        /** The clockwise extent in degrees of the range from [from] to [to]; 360 for every direction (see [within]). */
        fun extent(from: Double, to: Double): Double {
            val raw = to - from
            if (raw >= 360.0 - GRID_DEG - 1e-9) return 360.0
            val e = raw.mod(360.0)
            return if (e >= 360.0 - GRID_DEG - 1e-9) 360.0 else e
        }

        /** Whether the arc from [start] over [extent] degrees overlaps the range from [from] clockwise to [to]. */
        private fun arcsOverlap(start: Double, extent: Double, from: Double, to: Double): Boolean {
            val rangeExtent = extent(from, to)
            if (rangeExtent >= 360.0 || extent >= 360.0) return true
            // Two arcs overlap when either holds the other's start.
            return (start - from).mod(360.0) <= rangeExtent || (from - start).mod(360.0) <= extent
        }

        /** The grid of TERR-4: every 0.25°. */
        const val GRID_DEG = 0.25

        /**
         * Step 21: the terrain around [anchor] from the step's table (header row first): columns
         * `part`, `from`, `to`, `azimuths`, `height`. Throws [IllegalArgumentException] naming the
         * row and what is wrong. [onFault] receives the findings that fail the scenario later (a
         * height that cannot be encoded).
         */
        fun around(anchor: Position, table: List<List<String>>, onFault: (String) -> Unit): SyntheticTerrain {
            require(table.isNotEmpty()) { "the table has no header row" }
            val header = table[0].map { it.trim() }
            val columns = listOf("part", "from", "to", "azimuths", "height")
            require(header.toSet() == columns.toSet() && header.size == columns.size) {
                "the table's columns are ${header.joinToString(", ")}, expected ${columns.joinToString(", ")}"
            }
            var ground: Double? = null
            var plain: Double? = null
            val sectors = ArrayList<Sector>()
            val bands = ArrayList<Band>()
            val missing = ArrayList<Missing>()
            for ((index, row) in table.drop(1).withIndex()) {
                require(row.size == header.size) { "row ${index + 1} has ${row.size} cells, the header ${header.size}" }
                val cell = header.zip(row.map { it.trim() }).toMap()
                val part = cell.getValue("part")
                val where = "row ${index + 1} (`$part`)"
                fun has(name: String) = cell.getValue(name).isNotEmpty()
                fun none(vararg names: String) =
                    names.forEach { require(!has(it)) { "$where takes no `$it`, found `${cell.getValue(it)}`" } }
                fun need(name: String): String = cell.getValue(name).also { require(it.isNotEmpty()) { "$where needs `$name`" } }
                fun metres(name: String): Double = try {
                    Params.metres(need(name))
                } catch (e: IllegalArgumentException) {
                    throw IllegalArgumentException("$where: `${cell.getValue(name)}` is no distance or height (`1500 m`, `5 km`)")
                }
                fun absolute(): Double = metres("height").also { requireEncodable(it, where) }
                fun distances(): Pair<Double, Double> {
                    val from = metres("from")
                    val to = metres("to")
                    require(from >= 0) { "$where: `from` is negative" }
                    require(from < to) { "$where: `from` ${cell.getValue("from")} is not less than `to` ${cell.getValue("to")}" }
                    return from to to
                }
                when (part) {
                    "ground" -> {
                        none("from", "to", "azimuths")
                        require(ground == null) { "$where: the ground is given twice" }
                        ground = absolute()
                    }

                    "plain" -> {
                        none("from", "to", "azimuths")
                        require(plain == null) { "$where: the plain is given twice" }
                        plain = absolute()
                    }

                    "sector" -> {
                        val (from, to) = distances()
                        val (a1, a2) = azimuths(need("azimuths"), where)
                        sectors.add(Sector(from, to, a1, a2, sectorHeight(need("height"), where)))
                    }

                    "band" -> {
                        none("azimuths")
                        val from = metres("from")
                        val to = metres("to")
                        require(from < to) { "$where: `from` ${cell.getValue("from")} is not less than `to` ${cell.getValue("to")}" }
                        bands.add(Band(from, to, absolute()))
                    }

                    "no heights" -> {
                        none("height")
                        val (from, to) = distances()
                        val (a1, a2) = azimuths(need("azimuths"), where)
                        missing.add(Missing(from, to, a1, a2))
                    }

                    else -> throw IllegalArgumentException(
                        "$where: no part `$part`; the parts are ground, plain, sector, band and no heights"
                    )
                }
            }
            val g = ground ?: DEFAULT_GROUND_M
            return SyntheticTerrain(anchor, g, plain ?: g, sectors, bands, missing, onFault)
        }

        private fun requireEncodable(heightM: Double, where: String) {
            require(Terrarium.holds(heightM)) {
                "$where: a height of $heightM m cannot be encoded: Terrarium holds ${Terrarium.MIN_M} m to ${Terrarium.MAX_M} m (TERR-1)"
            }
        }

        /** `170°–190°`: two angles joined by an en dash, clockwise, both included. */
        fun azimuths(text: String, where: String): Pair<Double, Double> {
            val m = Regex("([-−]?\\d+(?:\\.\\d+)?)°–([-−]?\\d+(?:\\.\\d+)?)°").matchEntire(text)
                ?: throw IllegalArgumentException("$where: `$text` is no range of azimuths such as `170°–190°`")
            val a = m.groupValues[1].replace('−', '-').toDouble()
            val b = m.groupValues[2].replace('−', '-').toDouble()
            require(a in 0.0..360.0 && b in 0.0..360.0) { "$where: the azimuths `$text` are not within 0° to 360°" }
            return a to b
        }

        /** A sector's height: `1500 m`, `1000 m above the ground` or `at 30°`. */
        private fun sectorHeight(text: String, where: String): SectorHeight {
            Regex("at ([-−]?\\d+(?:\\.\\d+)?)°").matchEntire(text)?.let {
                val angle = it.groupValues[1].replace('−', '-').toDouble()
                require(abs(angle) < 90.0) { "$where: an elevation angle of $angle° is not between −90° and 90°" }
                return SectorHeight.AtAngle(angle)
            }
            Regex("(.+) above the ground").matchEntire(text)?.let {
                val above = try {
                    Params.metres(it.groupValues[1])
                } catch (e: IllegalArgumentException) {
                    throw IllegalArgumentException("$where: `$text` is no height above the ground such as `1000 m above the ground`")
                }
                return SectorHeight.AboveGround(above)
            }
            val h = try {
                Params.metres(text)
            } catch (e: IllegalArgumentException) {
                throw IllegalArgumentException("$where: `$text` is no height (`1500 m`, `1000 m above the ground`, `at 30°`)")
            }
            requireEncodable(h, where)
            return SectorHeight.Absolute(h)
        }
    }
}

/**
 * Real terrain (step 22, STEPS.md 4.3): the pinned tile sets of `spec/testdata/SETS.md`. The server
 * answers exactly the rows of `spec/testdata/manifest.csv` whose `sets` name one of [sets]: a row
 * with status 200 with its file unchanged, a row with status 404 with HTTP 404. A request for any
 * other elevation tile fails the scenario (4.3, 4.7): it is reported to [onFault] and answered
 * with HTTP 500, so that nothing the app makes of it stands for a height.
 */
class PinnedTerrain(private val pinned: Pinned, val sets: List<String>, private val onFault: (String) -> Unit) : Terrain() {
    init {
        val unknown = sets.filter { it !in pinned.setNames }
        require(unknown.isEmpty()) {
            "spec/testdata/manifest.csv holds no tile set ${unknown.joinToString(" and ") { "`$it`" }}; " +
                "it holds ${pinned.setNames.joinToString(", ")}"
        }
    }

    /** Real terrain has no plain. */
    override val plainM: Double = Double.NaN

    override fun serve(key: TileKeyH): TerrainTile {
        val row = pinned.row(key)
        if (row == null || row.sets.none { it in sets }) {
            val where = row?.let { "it is in ${it.sets.joinToString(" and ") { s -> "`$s`" }}" } ?: "no tile set holds it"
            val why = "the app requested the elevation tile $key, outside the scenario's tile sets " +
                "${sets.joinToString(" and ") { "`$it`" }} ($where; STEPS.md 4.3)"
            onFault(why)
            return TerrainTile.Unavailable(why)
        }
        if (row.status == 404) return TerrainTile.NotPublished
        val bytes = pinned.file(key)
        return TerrainTile.Data(bytes) {
            PlatformDecoder().decode(bytes) ?: throw IllegalStateException("the pinned tile ${pinned.path(key)} does not decode")
        }
    }
}
