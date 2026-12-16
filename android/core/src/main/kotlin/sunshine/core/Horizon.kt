package sunshine.core

import java.util.concurrent.CancellationException
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

// The horizon (TERR-4, TERR-5; design D4.2). Signatures by package 04; package 15 wrote the
// bodies.

/** The number of azimuths of the horizon's grid: every 0.25° (TERR-4). */
const val AZIMUTHS = 1440

/** The step of the horizon's grid in degrees (TERR-4). */
const val AZIMUTH_STEP_DEG = 360.0 / AZIMUTHS

/**
 * A horizon on the grid of [AZIMUTHS] azimuths (TERR-4): at each, the lower and the upper bound of
 * the horizon angle in degrees, equal where the azimuth is complete (TERR-5: complete where the upper
 * bound is at or below the lower). An azimuth that a trace did not compute holds NaN in both and is
 * not complete. [eyeM] is h_eye, the ground height from which the horizon is seen (TERR-4), NaN where
 * it is not known (a stated or synthetic horizon).
 */
class Horizon(val lowerDeg: FloatArray, val upperDeg: FloatArray, val eyeM: Double = Double.NaN) {
    init {
        require(lowerDeg.size == AZIMUTHS && upperDeg.size == AZIMUTHS) { "a horizon holds $AZIMUTHS azimuths" }
    }

    /** The lower bound at an azimuth, taken between grid azimuths as TERR-4 says: linearly. */
    fun lowerAt(azimuthDeg: Double): Double {
        val g = Grid(azimuthDeg)
        if (g.fraction == 0.0) return lowerDeg[g.index].toDouble()
        val a = lowerDeg[g.index].toDouble()
        return a + (lowerDeg[g.next].toDouble() - a) * g.fraction
    }

    /**
     * The upper bound at an azimuth, taken between grid azimuths as TERR-5 says: where both
     * neighbours are complete, the angle itself; else the larger of their upper bounds.
     */
    fun upperAt(azimuthDeg: Double): Double {
        val g = Grid(azimuthDeg)
        if (g.fraction == 0.0) return upperDeg[g.index].toDouble()
        if (completeAtIndex(g.index) && completeAtIndex(g.next)) return lowerAt(azimuthDeg)
        return max(upperDeg[g.index], upperDeg[g.next]).toDouble()
    }

    /** Whether the horizon is known at an azimuth (TERR-5): between grid azimuths only if both neighbours are. */
    fun completeAt(azimuthDeg: Double): Boolean {
        val g = Grid(azimuthDeg)
        if (g.fraction == 0.0) return completeAtIndex(g.index)
        return completeAtIndex(g.index) && completeAtIndex(g.next)
    }

    /** Whether it is known at every azimuth. */
    val complete: Boolean by lazy { (0 until AZIMUTHS).all(::completeAtIndex) }

    private fun completeAtIndex(i: Int): Boolean = upperDeg[i] <= lowerDeg[i]

    /** An azimuth on the grid: the grid azimuth at or before it, the one after, and the fraction between. */
    private class Grid(azimuthDeg: Double) {
        val index: Int
        val next: Int
        val fraction: Double

        init {
            require(!azimuthDeg.isNaN() && !azimuthDeg.isInfinite()) { "azimuth $azimuthDeg" }
            val steps = azimuthDeg.mod(360.0) / AZIMUTH_STEP_DEG
            val whole = floor(steps)
            index = whole.toInt().mod(AZIMUTHS)
            next = (index + 1) % AZIMUTHS
            fraction = steps - whole
        }
    }
}

/** The height bound H of TERR-5, in m: 4810 within 35–72° N and 25° W–35° E (bounds included), 8849 elsewhere. */
fun heightBound(p: LatLon): Double {
    val lon = (p.lon + 180.0).mod(360.0) - 180.0
    return if (p.lat in 35.0..72.0 && lon in -25.0..35.0) 4810.0 else 8849.0
}

/**
 * What a trace computes: the grid azimuths by their index, or all [AZIMUTHS] when null (an empty
 * array computes only h_eye); and [samplesPerPixel], the samples along a ray per pixel of the zoom
 * it reads, 2 for the app (a denser trace serves only to measure the app's against it).
 */
class HorizonOptions(val azimuthIndices: IntArray? = null, val samplesPerPixel: Int = 2)

/**
 * The horizon of a position from the terrain (TERR-4, TERR-5), band by band, calling
 * `terrain.prepare` with the tiles that the rays still going on reach next; null where the
 * position has no ground height. Runs on a compute thread and blocks in `prepare`; throws
 * [CancellationException] once [cancel] says so. [HorizonTrace] does the same work in steps that a
 * later call continues.
 */
fun traceHorizon(terrain: Terrain, p: LatLon, options: HorizonOptions, cancel: Cancel): Horizon? {
    val trace = HorizonTrace(terrain, p, options)
    if (!trace.advance(cancel)) throw CancellationException("horizon cancelled")
    return trace.result()
}

/**
 * A horizon from a table of azimuth and angle in degrees: a stated or synthetic horizon (QA-4,
 * STEPS 4.3), complete at every grid azimuth. Between the table's azimuths the angle is interpolated
 * linearly around the circle; one entry gives the same angle everywhere; of two entries at the same
 * azimuth the later counts.
 */
fun horizonOf(table: List<Pair<Double, Double>>): Horizon {
    require(table.isNotEmpty()) { "a horizon table holds at least one azimuth" }
    val byAzimuth = LinkedHashMap<Double, Double>()
    for ((azimuth, angle) in table) {
        require(!azimuth.isNaN() && !angle.isNaN() && angle in -90.0..90.0) { "a horizon entry $azimuth°, $angle°" }
        val a = azimuth.mod(360.0)
        byAzimuth.remove(a)
        byAzimuth[a] = angle
    }
    val entries = byAzimuth.entries.sortedBy { it.key }
    val azimuths = DoubleArray(entries.size) { entries[it].key }
    val angles = DoubleArray(entries.size) { entries[it].value }
    val lower = FloatArray(AZIMUTHS) { i ->
        val a = i * AZIMUTH_STEP_DEG
        if (azimuths.size == 1) return@FloatArray angles[0].toFloat()
        // The last entry at or before a (circularly) and the one after it.
        var before = azimuths.indexOfLast { it <= a }
        val beforeAz = if (before < 0) azimuths.last() - 360.0 else azimuths[before]
        if (before < 0) before = azimuths.size - 1
        val after = (before + 1) % azimuths.size
        val afterAz = if (azimuths[after] <= beforeAz) azimuths[after] + 360.0 else azimuths[after]
        val f = (a - beforeAz) / (afterAz - beforeAz)
        (angles[before] + (angles[after] - angles[before]) * f).toFloat()
    }
    return Horizon(lower, lower.copyOf())
}

/** EARTH-3's drop of the line of sight: d² · (1 − k) / (2R) is this times d². */
private const val CURVATURE = (1.0 - REFRACTION_K) / (2.0 * EARTH_RADIUS_M)

/** TERR-4's nearest and farthest distance along a ray, in m. */
private const val NEAREST_M = 5.0
private const val FARTHEST_M = 150_000.0

/** TERR-4's zoom of the terrain at the near end of the profile, which also gives h_eye. */
private const val EYE_ZOOM = 14

/**
 * The bands of a ray, TERR-4's table: their edges in m and the zoom that each reads. An edge belongs
 * to both bands (the table's "1.5 to 6 km" and "6 to 25 km" both hold 6 km), so each band samples
 * its own end too: where the terrain rises up to an edge, the angle there is the band's largest.
 */
private val BAND_EDGES_M = doubleArrayOf(NEAREST_M, 1_500.0, 6_000.0, 25_000.0, FARTHEST_M)
private val BAND_ZOOMS = intArrayOf(EYE_ZOOM, 12, 11, 10)

/** Near the observer the samples are at most this fraction of their distance apart, so that the angles of near terrain are fine. */
private const val NEAR_FRACTION = 1.0 / 64.0

/** Exact positions every this many samples; linear between them (far below 0.001 px off a great circle). */
private const val KNOT_EVERY = 32

/** The steps of the golden-section search that refines a local maximum of the sampled profile. */
private const val REFINE_STEPS = 10
private val GOLDEN = (sqrt(5.0) - 1.0) / 2.0

/**
 * The samples of one band along every ray: their distances, and what follows from them alone; the
 * sines and cosines of the angular distance at the knots, where positions are computed exactly.
 */
private class Band(val zoom: Int, val d: DoubleArray) {
    val invD = DoubleArray(d.size) { 1.0 / d[it] }
    val curv = DoubleArray(d.size) { CURVATURE * d[it] }
    val knots: IntArray = run {
        val list = ArrayList<Int>()
        var k = 0
        while (k < d.size - 1) {
            list += k
            k += KNOT_EVERY
        }
        list += d.size - 1
        list.toIntArray()
    }
    val sinD = DoubleArray(knots.size) { sin(d[knots[it]] / EARTH_RADIUS_M) }
    val cosD = DoubleArray(knots.size) { cos(d[knots[it]] / EARTH_RADIUS_M) }

    /** The world's width in pixels at this band's zoom (N of TERR-1). */
    val worldPx = (DEM_TILE_PX shl zoom).toDouble()

    /** Per sample, the tangent of the angle at which terrain at the height bound would stand (TERR-5); set once h_eye is known. */
    lateinit var boundT: DoubleArray

    /** Per sample, the largest such tangent at this or any farther distance: a ray whose maximum reaches it is done. */
    lateinit var stopT: DoubleArray
}

/** The samples of a band from [startM] to [endM], both included, at most [stepM] apart, closer near the observer. */
private fun bandSamples(startM: Double, endM: Double, stepM: Double): DoubleArray {
    val out = ArrayList<Double>()
    var d = startM
    while (d < endM) {
        out += d
        d += if (d * NEAR_FRACTION < stepM) d * NEAR_FRACTION else stepM
    }
    out += endM
    return out.toDoubleArray()
}

/**
 * The computation of one horizon (TERR-4, TERR-5), in steps: [advance] reads h_eye, then the
 * terrain band by band, nearest first. Within a band each ray goes on until a sample needs a tile
 * that is not prepared yet; the tiles that the rays wait for are then prepared all at once, and the
 * rays go on, until the band is done. A ray stops as soon as no terrain up to the height bound H at
 * any farther distance could rise above its largest angle (the result is the same: TERR-4 allows
 * any method that gives the same sunshine), so the tiles beyond it are never read. When [advance]
 * is cancelled, a later call goes on where it stopped: no sample is read twice.
 *
 * Along a ray the samples lie half a pixel of the band's zoom apart (closer within about 100 m of
 * the observer), and each local maximum of the sampled angles that could exceed the ray's largest is
 * refined between its neighbours, so that a ridge between two samples is not lost. Where a sample
 * has no height (an unavailable tile, missing data), the ray goes on past the gap: the gap's angles
 * at the height bound H raise the upper bound (TERR-5), from the last sample with a height on. A
 * sample that reads a tile which the terrain knows to hold no data is not read at all.
 */
class HorizonTrace(private val terrain: Terrain, val position: LatLon, options: HorizonOptions = HorizonOptions()) {
    private val grid: IntArray = (options.azimuthIndices ?: IntArray(AZIMUTHS) { it }).let { given ->
        given.forEach { require(it in 0 until AZIMUTHS) { "no grid azimuth $it" } }
        given.distinct().sorted().toIntArray()
    }
    private val heightBoundM = heightBound(position)
    private val tileSizePx = (terrain as? TileTerrain)?.tileSizePx ?: DEM_TILE_PX
    private val tileShift = Integer.numberOfTrailingZeros(tileSizePx)
    private val bands: Array<Band>
    private val sinPhi0 = sin(Math.toRadians(position.lat))
    private val cosPhi0 = cos(Math.toRadians(position.lat))
    private val lambda0 = Math.toRadians(position.lon)
    private val sinTheta = DoubleArray(grid.size) { sin(Math.toRadians(grid[it] * AZIMUTH_STEP_DEG)) }
    private val cosTheta = DoubleArray(grid.size) { cos(Math.toRadians(grid[it] * AZIMUTH_STEP_DEG)) }

    /** Per ray, by its place in the grid: where it stands. */
    private val rays = Array(grid.size) { Ray() }

    /** The tiles prepared so far, packed by [pack]: a sample whose tiles are all here is read. */
    private val prepared = HashSet<Long>()

    /** The rays of the band in work and their exact positions at its knots; null between bands. */
    private var bandRays: IntArray? = null
    private var knotsX = DoubleArray(0)
    private var knotsY = DoubleArray(0)

    private var eyeRead = false
    private var band = 0

    /** h_eye (TERR-4): the ground height at the position at zoom 14; NaN until read, or where it is unknown. */
    var eyeM: Double = Double.NaN
        private set

    /** Whether the horizon is computed (or known not to exist). */
    var done: Boolean = false
        private set

    /** Whether a ray stops where nothing farther can rise above it (tests turn it off to show that the result is the same). */
    internal var stopEarly = true

    /** The samples traced so far, refinements included: a measure of the work. */
    var samples: Long = 0
        private set

    init {
        require(options.samplesPerPixel >= 1) { "samples per pixel ${options.samplesPerPixel}" }
        val latitude = abs(position.lat)
        bands = Array(BAND_ZOOMS.size) { b ->
            val start = BAND_EDGES_M[b]
            val end = BAND_EDGES_M[b + 1]
            // Half a pixel (by default) at the most poleward latitude the band reaches, where pixels are smallest.
            val poleward = min(89.0, latitude + Math.toDegrees(end / EARTH_RADIUS_M))
            val pixelM = 2.0 * PI * EARTH_RADIUS_M * cos(Math.toRadians(poleward)) / (DEM_TILE_PX shl BAND_ZOOMS[b])
            Band(BAND_ZOOMS[b], bandSamples(start, end, pixelM / options.samplesPerPixel))
        }
    }

    /**
     * Computes on until the horizon is done (true) or [cancel] says so (false, and a later call goes
     * on). Blocks while the terrain loads tiles.
     */
    fun advance(cancel: Cancel): Boolean {
        if (done) return true
        if (!eyeRead) {
            val keys = if (withinMap(position)) tilesAt(position, EYE_ZOOM, tileSizePx) else emptySet()
            if (keys.isNotEmpty()) terrain.prepare(keys, cancel)
            if (cancel.cancelled()) return false
            keys.forEach { prepared += pack(it.z, it.x, it.y) }
            eyeM = if (keys.isEmpty()) Double.NaN else terrain.height(position, EYE_ZOOM)
            eyeRead = true
            if (eyeM.isNaN()) {
                done = true
                return true
            }
            bands.forEach { bounds(it) }
        }
        while (band < bands.size) {
            val b = bands[band]
            val active = bandRays ?: startBand(b)
            while (true) {
                // Every ray goes on as far as the prepared tiles let it; then the tiles they wait for load.
                val missing = LinkedHashSet<TileKey>()
                for ((n, r) in active.withIndex()) {
                    if (n % CANCEL_EVERY == 0 && cancel.cancelled()) return false
                    val ray = rays[r]
                    if (ray.ended) continue
                    if (traceBand(ray, b, n * b.knots.size, missing)) {
                        ray.ended = true
                        val goesOn = band + 1 < bands.size && (!stopEarly || ray.top < bands[band + 1].stopT[0])
                        ray.next = if (goesOn) band + 1 else FINISHED
                    }
                }
                if (missing.isEmpty()) break
                terrain.prepare(missing, cancel)
                if (cancel.cancelled()) return false
                missing.forEach { prepared += pack(it.z, it.x, it.y) }
            }
            bandRays = null
            band++
        }
        done = true
        return true
    }

    /** The horizon once [done]: null where the position has no ground height (TERR-5). */
    fun result(): Horizon? {
        check(done) { "the horizon is not computed yet" }
        if (eyeM.isNaN()) return null
        val lower = FloatArray(AZIMUTHS) { Float.NaN }
        val upper = FloatArray(AZIMUTHS) { Float.NaN }
        for ((r, i) in grid.withIndex()) {
            val ray = rays[r]
            val low = degrees(ray.top)
            lower[i] = low
            upper[i] = if (ray.gap <= ray.top) low else degrees(ray.gap)
        }
        return Horizon(lower, upper, eyeM)
    }

    private fun degrees(tangent: Double): Float = if (tangent == Double.NEGATIVE_INFINITY) -90f else Math.toDegrees(atan(tangent)).toFloat()

    /** The tangents of the height bound's angles in [b], and the stopping tangents (TERR-5, TERR-4). */
    private fun bounds(b: Band) {
        val rise = heightBoundM - eyeM
        b.boundT = DoubleArray(b.d.size) { rise * b.invD[it] - b.curv[it] }
        // With H above the eye the bound's angle falls with distance; with H below it, it rises up
        // to √((eye − H) / c) and falls beyond.
        val turn = if (rise < 0.0) min(sqrt(-rise / CURVATURE), FARTHEST_M) else 0.0
        b.stopT = DoubleArray(b.d.size) {
            val d = max(b.d[it], turn)
            rise / d - CURVATURE * d
        }
    }

    /** Starts band [b] with the rays that go on into it: their knots, and each ray at the band's first sample. */
    private fun startBand(b: Band): IntArray {
        val active = grid.indices.filter { rays[it].next == band }.toIntArray()
        knotsX = DoubleArray(active.size * b.knots.size)
        knotsY = DoubleArray(active.size * b.knots.size)
        for ((n, r) in active.withIndex()) {
            knots(r, b, knotsX, knotsY, n * b.knots.size)
            rays[r].startBand()
        }
        bandRays = active
        return active
    }

    /** The exact pixel positions of ray [r] at the knots of [b], into [xs] and [ys] from [at]. */
    private fun knots(r: Int, b: Band, xs: DoubleArray, ys: DoubleArray, at: Int) {
        val sinT = sinTheta[r]
        val cosT = cosTheta[r]
        for (j in b.knots.indices) {
            val sinD = b.sinD[j]
            val cosD = b.cosD[j]
            val sinPhi = sinPhi0 * cosD + cosPhi0 * sinD * cosT
            val lambda = lambda0 + atan2(sinT * sinD * cosPhi0, cosD - sinPhi0 * sinPhi)
            val u = (Math.toDegrees(lambda) + 180.0) / 360.0
            val v = 0.5 - ln((1.0 + sinPhi) / (1.0 - sinPhi)) / (4.0 * PI)
            xs[at + j] = u * b.worldPx - 0.5
            ys[at + j] = v * b.worldPx - 0.5
        }
    }

    /**
     * The tiles whose pixels the height at global pixel [x], [y] of [b] reads (TERR-1), packed: the
     * column and row of the first tile, and whether the pixels reach into the next column and the
     * next row of tiles; [NO_TILES] outside the world.
     */
    private fun tilesOf(b: Band, x: Double, y: Double): Long {
        val n = b.worldPx.toLong()
        if (!(y >= -0.5 - 1e-6 && y <= n - 0.5 + 1e-6) || x.isNaN()) return NO_TILES
        val fx = floor(x)
        val fy = floor(y)
        val c0 = Math.floorMod(fx.toLong(), n).toInt()
        val c1 = if (x > fx) (if (c0 + 1L == n) 0 else c0 + 1) else c0
        val r0 = fy.toInt().coerceIn(0, n.toInt() - 1)
        val r1 = if (y > fy) (fy.toInt() + 1).coerceIn(0, n.toInt() - 1) else r0
        val tx0 = c0 shr tileShift
        val ty0 = r0 shr tileShift
        val east = if (c1 shr tileShift != tx0) 2L else 0L
        val south = if (r1 shr tileShift != ty0) 1L else 0L
        return (tx0.toLong() shl 32) or (ty0.toLong() shl 2) or east or south
    }

    /**
     * What the samples that read [tiles] (from [tilesOf]) find: [READY] where every tile is prepared,
     * [BLANK] where one of them is also without data (so that every such height is unknown and is
     * not read), [WAITING] where some are not prepared yet, which it adds to [missing].
     */
    private fun ready(zoom: Int, tiles: Long, missing: MutableSet<TileKey>): Int {
        if (tiles == NO_TILES) return READY
        val tx0 = (tiles ushr 32).toInt()
        val ty0 = ((tiles ushr 2) and 0x3FFFFFFF).toInt()
        val tx1 = if (tiles and 2L != 0L) (tx0 + 1) % (1 shl zoom) else tx0
        val ty1 = if (tiles and 1L != 0L) ty0 + 1 else ty0
        var all = true
        for (tx in if (tx1 == tx0) intArrayOf(tx0) else intArrayOf(tx0, tx1)) {
            for (ty in if (ty1 == ty0) intArrayOf(ty0) else intArrayOf(ty0, ty1)) {
                if (pack(zoom, tx, ty) !in prepared) {
                    missing += TileKey(zoom, tx, ty)
                    all = false
                }
            }
        }
        if (!all) return WAITING
        for (tx in if (tx1 == tx0) intArrayOf(tx0) else intArrayOf(tx0, tx1)) {
            for (ty in if (ty1 == ty0) intArrayOf(ty0) else intArrayOf(ty0, ty1)) {
                if (terrain.withoutData(TileKey(zoom, tx, ty))) return BLANK
            }
        }
        return READY
    }

    /** A coordinate of sample [k] between knots [j] and [j] + 1, linear in distance. */
    private fun position(b: Band, cs: DoubleArray, at: Int, j: Int, k: Int): Double {
        val ka = b.knots[j]
        if (j + 1 >= b.knots.size) return cs[at + j]
        val kb = b.knots[j + 1]
        if (k == ka) return cs[at + j]
        val f = (b.d[k] - b.d[ka]) / (b.d[kb] - b.d[ka])
        return cs[at + j] + (cs[at + j + 1] - cs[at + j]) * f
    }

    /**
     * Traces [ray] on through band [b] (TERR-4, TERR-5), its knots in this band's arrays from [at]:
     * true once it is through the band or stopped; false when a sample needs tiles that are not
     * prepared, which it adds to [missing] (the next call goes on with that sample).
     */
    private fun traceBand(ray: Ray, b: Band, at: Int, missing: MutableSet<TileKey>): Boolean {
        val zoom = b.zoom
        val eye = eyeM
        val d = b.d
        var top = ray.top
        var gap = ray.gap
        var known = ray.known
        var gapFrom = ray.gapFrom
        // The two samples before the current one, for the local maxima: tangent, distance, position.
        var t1 = ray.t1
        var d1 = ray.d1
        var x1 = ray.x1
        var y1 = ray.y1
        var t2 = ray.t2
        var d2 = ray.d2
        var x2 = ray.x2
        var y2 = ray.y2
        var tiles = ray.tiles
        var blank = ray.blank
        var j = ray.j
        var k = ray.k
        var count = 0L
        var blocked = false
        while (k < d.size) {
            while (j + 1 < b.knots.size - 1 && k >= b.knots[j + 1]) j++
            val x = position(b, knotsX, at, j, k)
            val y = position(b, knotsY, at, j, k)
            // Nothing at or beyond this distance can rise above the ray's largest angle; a maximum
            // just before it may still lie between the last sample and this one.
            val stopping = stopEarly && top >= b.stopT[k]
            if (!stopping || (t1 > Double.NEGATIVE_INFINITY && t1 >= t2)) {
                val need = tilesOf(b, x, y)
                if (need != tiles) {
                    val found = ready(zoom, need, missing)
                    if (found == WAITING) {
                        blocked = true
                        break
                    }
                    tiles = need
                    blank = found == BLANK
                }
            }
            if (stopping) {
                if (t1 > Double.NEGATIVE_INFINITY && t1 >= t2) {
                    top = refineAt(top, t1, t2, Double.NEGATIVE_INFINITY, zoom, eye, d1, x1, y1, d2, x2, y2, d[k], x, y)
                }
                t1 = Double.NEGATIVE_INFINITY
                break
            }
            val h = if (blank) Double.NaN else terrain.heightAtPixel(x, y, zoom)
            count++
            val t: Double
            if (h.isNaN()) {
                // A gap: terrain up to the height bound could stand anywhere in it (TERR-5), from
                // just after the last sample with a height.
                var u = b.boundT[k]
                if (known && gapFrom > 0.0) u = max(u, (heightBoundM - eye) / gapFrom - CURVATURE * gapFrom)
                if (u > gap) gap = u
                known = false
                t = Double.NEGATIVE_INFINITY
            } else {
                t = (h - eye) * b.invD[k] - b.curv[k]
                if (t > top) top = t
                known = true
            }
            gapFrom = d[k]
            if (k >= 1 && t1 > Double.NEGATIVE_INFINITY && t1 >= t2 && t1 >= t) {
                top = refineAt(top, t1, t2, t, zoom, eye, d1, x1, y1, d2, x2, y2, d[k], x, y)
            }
            t2 = t1
            d2 = d1
            x2 = x1
            y2 = y1
            t1 = t
            d1 = d[k]
            x1 = x
            y1 = y
            if (k == 0) {
                // The band's first sample has no neighbour before it in the band.
                t2 = Double.NEGATIVE_INFINITY
                d2 = d1
                x2 = x1
                y2 = y1
            }
            k++
        }
        if (!blocked && k == d.size && t1 > Double.NEGATIVE_INFINITY && t1 >= t2) {
            // The band's last sample, a maximum towards the band before.
            top = refineAt(top, t1, t2, Double.NEGATIVE_INFINITY, zoom, eye, d1, x1, y1, d2, x2, y2, d1, x1, y1)
        }
        samples += count
        ray.top = top
        ray.gap = gap
        ray.known = known
        ray.gapFrom = gapFrom
        ray.t1 = t1
        ray.d1 = d1
        ray.x1 = x1
        ray.y1 = y1
        ray.t2 = t2
        ray.d2 = d2
        ray.x2 = x2
        ray.y2 = y2
        ray.tiles = tiles
        ray.blank = blank
        ray.j = j
        ray.k = k
        return !blocked
    }

    /**
     * Refines the local maximum [t1] of the sampled tangents, between its neighbours at [dl] and
     * [dr], when the profile there could rise above [top]; returns the larger of [top] and what it
     * finds. Between two samples the profile is that of the bilinear surface, whose peaks (a ridge
     * crossed between two samples) the samples alone can miss.
     */
    private fun refineAt(
        top: Double,
        t1: Double,
        tLeft: Double,
        tRight: Double,
        zoom: Int,
        eye: Double,
        dm: Double,
        xm: Double,
        ym: Double,
        dl: Double,
        xl: Double,
        yl: Double,
        dr: Double,
        xr: Double,
        yr: Double
    ): Double {
        // How far the peak could lie above the sample: no more than the rise from a neighbour.
        val reach = max(t1 - tLeft, t1 - tRight)
        if (t1 + reach <= top || dr <= dl) return top
        var best = top
        var a = dl
        var c = dr
        var p = c - GOLDEN * (c - a)
        var q = a + GOLDEN * (c - a)
        var fp = tangentAt(p, zoom, eye, dm, xm, ym, dl, xl, yl, dr, xr, yr)
        var fq = tangentAt(q, zoom, eye, dm, xm, ym, dl, xl, yl, dr, xr, yr)
        repeat(REFINE_STEPS) {
            if (fp < fq) {
                a = p
                p = q
                fp = fq
                q = a + GOLDEN * (c - a)
                fq = tangentAt(q, zoom, eye, dm, xm, ym, dl, xl, yl, dr, xr, yr)
            } else {
                c = q
                q = p
                fq = fp
                p = c - GOLDEN * (c - a)
                fp = tangentAt(p, zoom, eye, dm, xm, ym, dl, xl, yl, dr, xr, yr)
            }
        }
        samples += REFINE_STEPS + 2
        best = max(best, max(fp, fq))
        return best
    }

    /** The tangent of the angle of the terrain at distance [dist] between the samples at [dl], [dm] and [dr] (positions linear between them). */
    private fun tangentAt(
        dist: Double,
        zoom: Int,
        eye: Double,
        dm: Double,
        xm: Double,
        ym: Double,
        dl: Double,
        xl: Double,
        yl: Double,
        dr: Double,
        xr: Double,
        yr: Double
    ): Double {
        val x: Double
        val y: Double
        if (dist <= dm) {
            val f = if (dm > dl) (dist - dl) / (dm - dl) else 0.0
            x = xl + (xm - xl) * f
            y = yl + (ym - yl) * f
        } else {
            val f = if (dr > dm) (dist - dm) / (dr - dm) else 0.0
            x = xm + (xr - xm) * f
            y = ym + (yr - ym) * f
        }
        val h = terrain.heightAtPixel(x, y, zoom)
        return if (h.isNaN()) Double.NEGATIVE_INFINITY else (h - eye) / dist - CURVATURE * dist
    }

    private companion object {
        const val FINISHED = Int.MAX_VALUE
        const val CANCEL_EVERY = 32

        /** [tilesOf] outside the world: no tile. */
        const val NO_TILES = -1L

        /** What [ready] finds. */
        const val READY = 0
        const val BLANK = 1
        const val WAITING = 2

        /** A tile as one number, for the set of prepared tiles. */
        fun pack(zoom: Int, x: Int, y: Int): Long = (zoom.toLong() shl 58) or (x.toLong() shl 29) or y.toLong()
    }
}

/**
 * Where one ray of a [HorizonTrace] stands: the tangents of its largest angle so far (the lower
 * bound) and of the largest angle that the height bound reaches in its gaps; whether its last sample
 * had a height and that sample's distance (where a gap begins); the band it goes on with; and within
 * the band in work, its next sample, the two samples before it, and the tiles last found prepared
 * and whether one of them holds no data.
 */
private class Ray {
    var top = Double.NEGATIVE_INFINITY
    var gap = Double.NEGATIVE_INFINITY
    var known = false
    var gapFrom = 0.0
    var next = 0
    var ended = false
    var k = 0
    var j = 0
    var t1 = Double.NEGATIVE_INFINITY
    var d1 = 0.0
    var x1 = 0.0
    var y1 = 0.0
    var t2 = Double.NEGATIVE_INFINITY
    var d2 = 0.0
    var x2 = 0.0
    var y2 = 0.0
    var tiles = Long.MIN_VALUE
    var blank = false

    fun startBand() {
        ended = false
        k = 0
        j = 0
        t1 = Double.NEGATIVE_INFINITY
        d1 = 0.0
        x1 = 0.0
        y1 = 0.0
        t2 = Double.NEGATIVE_INFINITY
        d2 = 0.0
        x2 = 0.0
        y2 = 0.0
        tiles = Long.MIN_VALUE
        blank = false
    }
}
