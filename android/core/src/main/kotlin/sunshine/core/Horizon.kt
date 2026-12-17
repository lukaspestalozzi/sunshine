package sunshine.core

import java.util.concurrent.CancellationException
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sinh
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
 *
 * With [releaseTiles] the trace holds few tiles at a time at any latitude (BUDGET-6): it works
 * through each band sector by sector, and gives each tile back to the terrain
 * ([Terrain.release]) as soon as no ray of it can read the tile again. The horizon is the same.
 * Only for a terrain that the trace alone reads (the app's whole horizon); towards the poles a
 * horizon reads thousands of tiles (about 1400 at 78° N, 3300 at 85°), which no heap holds.
 */
class HorizonOptions(val azimuthIndices: IntArray? = null, val samplesPerPixel: Int = 2, val releaseTiles: Boolean = false)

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

    /** Whether tiles go back to the terrain once no ray can read them again ([HorizonOptions.releaseTiles]). */
    private val releasing = options.releaseTiles

    /** With [releasing]: the prepared tiles not given back yet, each with where it lies (worked out when first needed). */
    private val holding = HashMap<TileKey, TileExtent?>()

    /**
     * With [releasing], the grid azimuths of a sector in each band: so many that a sector covers
     * about [SECTOR_TILES] of the band's tiles where the band reaches farthest towards the pole,
     * whole circle where the band has no more tiles than that (few sectors: few round trips).
     */
    private val sectorSteps = IntArray(BAND_ZOOMS.size) { b ->
        val tiles = bandTiles(abs(position.lat), BAND_EDGES_M[b], BAND_EDGES_M[b + 1], BAND_ZOOMS[b])
        val sectors = kotlin.math.ceil(tiles / SECTOR_TILES).coerceIn(1.0, AZIMUTHS.toDouble())
        kotlin.math.ceil(AZIMUTHS / sectors).toInt().coerceIn(MIN_SECTOR_STEPS, AZIMUTHS)
    }

    /**
     * With [releasing], the grid azimuth at which each band's first sector begins: towards the
     * pole, where a horizon near the map's limit finds no tiles, so that the tiles that the first
     * and the last sector share (held all band long) are few.
     */
    private val startStep = if (releasing && position.lat < 0.0) AZIMUTHS / 2 else 0

    /** The rays of the band in work, by azimuth from [startStep]; null between bands. */
    private var bandRays: IntArray? = null

    /** Where in [bandRays] the sector in work begins; the exact positions of its rays at the knots, computed for the sector at [knotsFrom]. */
    private var sectorFrom = 0
    private var knotsFrom = -1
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

    /** Whether a run of samples in a tile without data is stepped over at once (tests turn it off to show that the result is the same). */
    internal var stepOverBlank = true

    /** Of [samples], those stepped over in tiles without data: the work saved. */
    internal var steppedOver: Long = 0
        private set

    init {
        require(options.samplesPerPixel >= 1) { "samples per pixel ${options.samplesPerPixel}" }
        val latitude = abs(position.lat)
        bands = Array(BAND_ZOOMS.size) { b ->
            val start = BAND_EDGES_M[b]
            val end = BAND_EDGES_M[b + 1]
            // Half a pixel (by default) at the most poleward latitude the band reaches, where pixels are
            // smallest; beyond the map's limit there are none (EARTH-2), so no finer samples are taken
            // for it (round 13: at 85° S, 27 % fewer samples at zoom 10, the same tiles).
            val poleward = min(MAX_LATITUDE, latitude + Math.toDegrees(end / EARTH_RADIUS_M))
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
            keys.forEach { prepared(it) }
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
            val active = bandRays ?: startBand()
            while (sectorFrom < active.size) {
                val from = sectorFrom
                val to = sectorEnd(active, from)
                if (knotsFrom != from) sectorKnots(b, active, from, to)
                while (true) {
                    // Every ray goes on as far as the prepared tiles let it; then the tiles they wait for load.
                    val missing = LinkedHashSet<TileKey>()
                    for (n in from until to) {
                        if (n % CANCEL_EVERY == 0 && cancel.cancelled()) return false
                        val ray = rays[active[n]]
                        if (ray.ended) continue
                        if (traceBand(ray, b, (n - from) * b.knots.size, missing)) {
                            ray.ended = true
                            val goesOn = band + 1 < bands.size && (!stopEarly || ray.top < bands[band + 1].stopT[0])
                            ray.next = if (goesOn) band + 1 else FINISHED
                        }
                    }
                    if (releasing) releaseBehind(b, active, from, to)
                    if (missing.isEmpty()) break
                    terrain.prepare(missing, cancel)
                    if (cancel.cancelled()) return false
                    missing.forEach { prepared(it) }
                }
                sectorFrom = to
            }
            bandRays = null
            sectorFrom = 0
            knotsFrom = -1
            band++
        }
        done = true
        return true
    }

    /** A tile is prepared: its samples are read from now on, and with [releasing] it is held until it is given back. */
    private fun prepared(key: TileKey) {
        prepared += pack(key.z, key.x, key.y)
        if (releasing) holding.putIfAbsent(key, null)
    }

    /**
     * The end (exclusive) of the sector of [active] that begins at [from]: the rays within one
     * [sectorSteps] of the grid with [releasing], else every ray of the band (one sector).
     */
    private fun sectorEnd(active: IntArray, from: Int): Int {
        if (!releasing) return active.size
        val steps = sectorSteps[band]
        val sector = turned(active[from]) / steps
        var to = from + 1
        while (to < active.size && turned(active[to]) / steps == sector) to++
        return to
    }

    /** Ray [r]'s grid azimuth counted from [startStep]. */
    private fun turned(r: Int): Int = (grid[r] - startStep).mod(AZIMUTHS)

    /**
     * Gives back to the terrain every held tile that no ray of this trace can read again
     * ([HorizonOptions.releaseTiles]): of a zoom that no later band reads, wholly nearer than where
     * any ray of the sector in work may still read (two samples back: a refinement reads between
     * them), and with no azimuth of the rays of the band's later sectors through it.
     */
    private fun releaseBehind(b: Band, active: IntArray, from: Int, to: Int) {
        if (holding.isEmpty()) return
        val laterZoom = if (band + 1 < bands.size) bands[band + 1].zoom else -1
        var front = Double.POSITIVE_INFINITY
        for (n in from until to) {
            val ray = rays[active[n]]
            if (!ray.ended) front = min(front, b.d[max(0, ray.k - 2)])
        }
        val laterFirst = if (to < active.size) turned(active[to]) else -1
        val laterLast = if (to < active.size) turned(active[active.size - 1]) else -1
        val offsetDeg = startStep * AZIMUTH_STEP_DEG
        val gone = ArrayList<TileKey>()
        val entries = holding.entries.iterator()
        while (entries.hasNext()) {
            val entry = entries.next()
            val key = entry.key
            if (key.z <= laterZoom) continue
            val extent = entry.value ?: TileExtent.of(key, position, tileSizePx).also { entry.setValue(it) }
            if (extent.farthestM >= front) continue
            if (laterFirst >= 0 && extent.overlaps(laterFirst * AZIMUTH_STEP_DEG, laterLast * AZIMUTH_STEP_DEG, offsetDeg)) continue
            entries.remove()
            prepared -= pack(key.z, key.x, key.y)
            gone += key
        }
        if (gone.isNotEmpty()) terrain.release(gone)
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

    /** Starts the band in work with the rays that go on into it, each at the band's first sample. */
    private fun startBand(): IntArray {
        val going = grid.indices.filter { rays[it].next == band }
        val active = (if (startStep == 0) going else going.sortedBy(::turned)).toIntArray()
        for (r in active) rays[r].startBand()
        bandRays = active
        sectorFrom = 0
        knotsFrom = -1
        return active
    }

    /** The knots of the rays of [active] from [from] to [to] (exclusive) in band [b]. */
    private fun sectorKnots(b: Band, active: IntArray, from: Int, to: Int) {
        knotsX = DoubleArray((to - from) * b.knots.size)
        knotsY = DoubleArray((to - from) * b.knots.size)
        for (n in from until to) knots(active[n], b, knotsX, knotsY, (n - from) * b.knots.size)
        knotsFrom = from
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
            if (stepOverBlank && blank && !known && t1 == Double.NEGATIVE_INFINITY && t2 == Double.NEGATIVE_INFINITY && k < d.size) {
                // Within a tile without data each sample only moves the gap on: the samples up to
                // where the ray leaves the tile or stops are stepped over at once, to the same end.
                val last = blankRunEnd(b, at, j, k, tiles, top)
                if (last >= k) {
                    // The bound's tangent falls with distance (blankRunEnd holds to that).
                    if (b.boundT[k] > gap) gap = b.boundT[k]
                    count += last - k + 1
                    steppedOver += last - k + 1
                    gapFrom = d[last]
                    if (last > k) {
                        val before = segmentOf(b, j, last - 1)
                        d2 = d[last - 1]
                        x2 = position(b, knotsX, at, before, last - 1)
                        y2 = position(b, knotsY, at, before, last - 1)
                    } else {
                        d2 = d1
                        x2 = x1
                        y2 = y1
                    }
                    val lastPart = segmentOf(b, j, last)
                    d1 = d[last]
                    x1 = position(b, knotsX, at, lastPart, last)
                    y1 = position(b, knotsY, at, lastPart, last)
                    k = last + 1
                }
            }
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
     * The last sample from [from] on that reads only the tile of [tiles] (from [tilesOf], a tile
     * without data) and at which a ray with the largest tangent [top] goes on, [from] lying in or
     * after the part between knots [j] and [j] + 1 of [b] (its knots in this band's arrays from
     * [at]); [from] − 1 where sample [from] is not such a sample. The run before the ray stops is
     * found by halving, as the stopping tangent falls with distance. Between two knots a sample's
     * position is linear in its distance, so the part of a run between two knots lies in the tile
     * where its first and its last sample do; the run goes on part by part, across knots, and
     * within the part where the ray leaves the tile its end is found by halving (round 6: a run
     * that ended at each knot made a horizon with far tiles unavailable 1.57 times the complete
     * one on the emulator). Only where the height bound is above the eye, so that the bound's
     * tangent falls with distance too, and every sample of the run widens the gap less than its
     * first.
     */
    private fun blankRunEnd(b: Band, at: Int, j: Int, from: Int, tiles: Long, top: Double): Int {
        if (tiles == NO_TILES || tiles and 3L != 0L || heightBoundM < eyeM) return from - 1
        var limit = b.d.size - 1
        if (stopEarly) {
            if (top >= b.stopT[from]) return from - 1
            if (top >= b.stopT[limit]) {
                var lo = from
                var hi = limit
                while (hi - lo > 1) {
                    val mid = (lo + hi) ushr 1
                    if (top >= b.stopT[mid]) hi = mid else lo = mid
                }
                limit = lo
            }
        }
        // The samples whose four pixels all lie in the tile: its columns and rows but the last.
        val left = ((tiles ushr 32).toInt() shl tileShift).toDouble()
        val upper = (((tiles ushr 2) and 0x3FFFFFFF).toInt() shl tileShift).toDouble()
        val right = left + (tileSizePx - 1)
        val lower = upper + (tileSizePx - 1)
        var part = segmentOf(b, j, from)
        var first = from
        if (!inTile(b, at, part, first, left, upper, right, lower)) return from - 1
        while (true) {
            val partEnd = min(limit, if (part + 1 < b.knots.size - 1) b.knots[part + 1] - 1 else b.d.size - 1)
            if (inTile(b, at, part, partEnd, left, upper, right, lower)) {
                if (partEnd >= limit) return partEnd
                part++
                first = partEnd + 1
                if (!inTile(b, at, part, first, left, upper, right, lower)) return partEnd
                continue
            }
            var lo = first
            var hi = partEnd
            while (hi - lo > 1) {
                val mid = (lo + hi) ushr 1
                if (inTile(b, at, part, mid, left, upper, right, lower)) lo = mid else hi = mid
            }
            return lo
        }
    }

    /** The part of [b] between two knots that sample [k] lies in, from part [j] on. */
    private fun segmentOf(b: Band, j: Int, k: Int): Int {
        var s = j
        while (s + 1 < b.knots.size - 1 && k >= b.knots[s + 1]) s++
        return s
    }

    /** Whether sample [k], in the part [j] of [b], reads only pixels within the given columns and rows. */
    private fun inTile(b: Band, at: Int, j: Int, k: Int, left: Double, upper: Double, right: Double, lower: Double): Boolean {
        val x = position(b, knotsX, at, j, k)
        val y = position(b, knotsY, at, j, k)
        return x >= left && x < right && y >= upper && y < lower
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

        /**
         * About how many of a band's tiles a sector covers with [HorizonOptions.releaseTiles]: on
         * flat terrain at most about 90 tiles (68 MiB) are held at 85°, 43 at 60° and in the Alps,
         * for 21 waves in the Alps instead of 15 (half as many held: 31 for 30 waves).
         */
        const val SECTOR_TILES = 64.0

        /** The narrowest sector: 2.5°. */
        const val MIN_SECTOR_STEPS = 10

        /**
         * About how many tiles of [zoom] the ring from [fromM] to [toM] around a position at
         * [latitude] covers, where the ring reaches farthest towards the pole (tiles are smallest
         * there; none beyond the map's limit).
         */
        fun bandTiles(latitude: Double, fromM: Double, toM: Double, zoom: Int): Double {
            val poleward = min(MAX_LATITUDE, latitude + Math.toDegrees(toM / EARTH_RADIUS_M))
            val tileM = 2.0 * PI * EARTH_RADIUS_M * cos(Math.toRadians(poleward)) / (1 shl zoom)
            return PI * (toM * toM - fromM * fromM) / (tileM * tileM)
        }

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

/**
 * Where a tile lies seen from a trace's position, for [HorizonOptions.releaseTiles]: the farthest
 * any sample that reads one of its pixels can be (TERR-1's footprint reaches a pixel beyond the
 * tile), and the azimuths of the great circles through it, from [fromDeg] clockwise to [toDeg],
 * or [all] of them where the tile is near or around the position. Both are taken at the corners
 * and the middles of the edges of the tile grown by two pixels: on the sphere a tile's farthest
 * point and its outermost azimuths lie on that outline, and the margins (two pixels, half a degree
 * and two pixels' angle) are far wider than a parallel's bulge between those points.
 */
private class TileExtent(val farthestM: Double, val fromDeg: Double, val toDeg: Double, val all: Boolean) {
    /**
     * Whether an azimuth from [firstDeg] to [lastDeg], both counted clockwise from [offsetDeg] (no
     * turn through the offset between them), passes through the tile.
     */
    fun overlaps(firstDeg: Double, lastDeg: Double, offsetDeg: Double): Boolean {
        if (all) return true
        val from = (fromDeg - offsetDeg).mod(360.0)
        val to = (toDeg - offsetDeg).mod(360.0)
        return if (from <= to) from <= lastDeg && to >= firstDeg else from <= lastDeg || to >= firstDeg
    }

    companion object {
        /** Pixels by which the tile grows on each side: the footprint's one, and one more. */
        private const val GROW_PX = 2.0

        /** The azimuths' margin beyond the outline's, in degrees: two grid steps. */
        private const val MARGIN_DEG = 2 * AZIMUTH_STEP_DEG

        fun of(key: TileKey, p: LatLon, tileSizePx: Int): TileExtent {
            val n = (tileSizePx.toLong() shl key.z).toDouble()
            // Global pixel coordinates (TERR-1) of the grown tile's outline: a sample at x reads
            // columns ⌊x⌋ and ⌊x⌋ + 1, so it reads the tile's pixels for x in [x0 − 1, x0 + size).
            val x0 = key.x.toDouble() * tileSizePx - GROW_PX
            val x1 = (key.x + 1).toDouble() * tileSizePx + GROW_PX
            val y0 = key.y.toDouble() * tileSizePx - GROW_PX
            val y1 = (key.y + 1).toDouble() * tileSizePx + GROW_PX
            val xs = doubleArrayOf(x0, (x0 + x1) / 2, x1)
            val ys = doubleArrayOf(y0, (y0 + y1) / 2, y1)
            val phi1 = Math.toRadians(p.lat)
            val lambda1 = Math.toRadians(p.lon)
            var farthest = 0.0
            var nearest = Double.POSITIVE_INFINITY
            val bearings = DoubleArray(8)
            var count = 0
            for (i in 0..2) {
                for (j in 0..2) {
                    if (i == 1 && j == 1) continue
                    val lon = ((xs[i] + 0.5) / n) * 360.0 - 180.0
                    val lat = latitudeAt(ys[j], n)
                    val phi2 = Math.toRadians(lat)
                    val dLambda = Math.toRadians(lon) - lambda1
                    val a = sin((phi2 - phi1) / 2).let { it * it } + cos(phi1) * cos(phi2) * sin(dLambda / 2).let { it * it }
                    val d = 2.0 * EARTH_RADIUS_M * asin(sqrt(min(1.0, a)))
                    farthest = max(farthest, d)
                    nearest = min(nearest, d)
                    val y = sin(dLambda) * cos(phi2)
                    val x = cos(phi1) * sin(phi2) - sin(phi1) * cos(phi2) * cos(dLambda)
                    bearings[count++] = Math.toDegrees(atan2(y, x)).mod(360.0)
                }
            }
            // The position's own pixel at this zoom: within the grown tile, every azimuth passes through it.
            val px = worldX(p.lon) * n - 0.5
            val py = worldY(p.lat) * n - 0.5
            val dx = Math.floorMod(floor(px - x0).toLong(), n.toLong()).toDouble()
            val inside = dx <= x1 - x0 && py >= y0 && py <= y1
            // A pixel's side in m where pixels are largest: at the edge nearest the equator.
            val north = latitudeAt(y0, n)
            val south = latitudeAt(y1, n)
            val equatorward = if (north >= 0.0 && south <= 0.0) 0.0 else min(abs(north), abs(south))
            val pixelM = 2.0 * PI * EARTH_RADIUS_M * cos(Math.toRadians(equatorward)) / n
            if (inside || nearest <= 4 * pixelM) return TileExtent(farthest + pixelM, 0.0, 0.0, all = true)
            bearings.sort()
            // The smallest arc that holds every bearing: all but the widest gap between neighbours.
            var gapAt = count - 1
            var widest = bearings[0] + 360.0 - bearings[count - 1]
            for (k in 0 until count - 1) {
                val gap = bearings[k + 1] - bearings[k]
                if (gap > widest) {
                    widest = gap
                    gapAt = k
                }
            }
            if (widest <= 180.0) return TileExtent(farthest + pixelM, 0.0, 0.0, all = true)
            val margin = MARGIN_DEG + Math.toDegrees(asin(min(1.0, 2.0 * pixelM / nearest)))
            if (360.0 - widest + 2 * margin >= 360.0) return TileExtent(farthest + pixelM, 0.0, 0.0, all = true)
            val from = (bearings[(gapAt + 1) % count] - margin).mod(360.0)
            val to = (bearings[gapAt] + margin).mod(360.0)
            return TileExtent(farthest + pixelM, from, to, all = false)
        }

        /** The latitude in degrees at global pixel row [y] (TERR-1) of a world [n] pixels high. */
        private fun latitudeAt(y: Double, n: Double): Double = Math.toDegrees(atan(sinh(PI * (1.0 - 2.0 * (y + 0.5) / n))))
    }
}
