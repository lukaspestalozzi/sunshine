package sunshine.core

import java.util.Collections
import java.util.concurrent.CancellationException
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.tan

// Ground heights (TERR-1 to TERR-3; design D4.2). Signatures by package 04; package 15 wrote the
// bodies.

/** Where ground heights come from. A case's synthetic terrain implements it (QA-4). */
interface Terrain {
    /**
     * Blocks until every tile that the keys need is decided: in memory, not published or unavailable.
     * Returns early, leaving tiles undecided, once [cancel] says so; the caller asks [cancel] again.
     */
    fun prepare(keys: Collection<TileKey>, cancel: Cancel)

    /** The ground height at a position from the tiles of a zoom (TERR-2), in m; NaN: unknown. */
    fun height(p: LatLon, demZoom: Int): Double

    /** The ground height at global DEM pixels of a zoom (TERR-1), in m; NaN: unknown. */
    fun heightAtPixel(x: Double, y: Double, demZoom: Int): Double

    /** Every tile that this terrain has read since it was made. */
    fun tilesRead(): Set<TileKey>

    /**
     * Whether every height that reads a pixel of [key] is unknown, because the tile is decided and
     * holds no data (TERR-2's unavailable), so that a reader may skip such heights; false where that
     * is not known.
     */
    fun withoutData(key: TileKey): Boolean = false

    /**
     * An upper bound in m of every height that reads only pixels of [keys] (TERR-1, TERR-2), once
     * they are prepared: no such height lies above it. +∞ where that is not known: a tile that is
     * not decided or unavailable (its heights are unknown, TERR-5's gaps), or a terrain that does
     * not say (the default).
     */
    fun highestHeight(keys: Collection<TileKey>): Double = Double.POSITIVE_INFINITY

    /**
     * The reader that prepared [keys] needs none of them any more (BUDGET-6): a terrain may let go
     * of their heights, so that a reader of many tiles holds few at a time, and a later [prepare]
     * of such a key decides it again. Only for a terrain that one reader alone uses; the default
     * keeps everything.
     */
    fun release(keys: Collection<TileKey>) {}
}

/** Loads elevation tiles: blocks until each key has its answer (the app's `ElevationStore`, a case's tiles). */
fun interface TileLoader {
    fun load(keys: Collection<TileKey>, cancel: Cancel): Map<TileKey, TileAnswer>
}

/** The zoom below which a "not published" tile falls back to a coarser zoom (TERR-2): 13 and 14 do, 12 and coarser are open sea. */
private const val FALLBACK_MIN_ZOOM = 13

/** The zoom of an altitude (TERR-3). */
const val ALTITUDE_ZOOM = 12

/** A position's x in the Web Mercator world, 0 at 180° W and 1 at 180° E (TERR-1's x divided by N, before the half pixel). */
internal fun worldX(lon: Double): Double = (lon + 180.0) / 360.0

/** A position's y in the Web Mercator world, 0 at the top and 1 at the bottom (TERR-1's y divided by N, before the half pixel). */
internal fun worldY(lat: Double): Double {
    val phi = Math.toRadians(lat)
    return (1.0 - ln(tan(phi) + 1.0 / cos(phi)) / PI) / 2.0
}

/** Whether a position lies within the map's limit (EARTH-2): elsewhere no tile is read and the height is unknown. */
internal fun withinMap(p: LatLon): Boolean = !p.lat.isNaN() && !p.lon.isNaN() && abs(p.lat) <= MAX_LATITUDE

/** The number of pixels across the world at a DEM zoom: N of TERR-1. */
private fun worldPixels(zoom: Int, tileSizePx: Int): Int {
    require(zoom in 0..20) { "DEM zoom $zoom" }
    return tileSizePx shl zoom
}

/**
 * The pixels that the bilinear interpolation of TERR-1 reads at global pixel [x], [y] of a world
 * of [n] pixels: columns wrap around the 180° meridian; rows end at the world's edge, where the
 * half pixel beyond the outermost centres takes the outermost row. A pixel whose weight is 0 is not
 * read. Null outside the world.
 */
private class Footprint(x: Double, y: Double, n: Int) {
    val inside: Boolean
    val c0: Int
    val c1: Int
    val r0: Int
    val r1: Int
    val fx: Double
    val fy: Double

    init {
        inside = !x.isNaN() && !y.isNaN() && y >= -0.5 - EDGE && y <= n - 0.5 + EDGE && !x.isInfinite()
        if (inside) {
            val x0 = floor(x)
            val y0 = floor(y)
            fx = x - x0
            fy = y - y0
            c0 = Math.floorMod(x0.toLong(), n.toLong()).toInt()
            c1 = if (fx > 0.0) (if (c0 + 1 == n) 0 else c0 + 1) else -1
            val top = y0.toInt()
            r0 = top.coerceIn(0, n - 1)
            r1 = if (fy > 0.0) (top + 1).coerceIn(0, n - 1) else -1
        } else {
            fx = 0.0
            fy = 0.0
            c0 = -1
            c1 = -1
            r0 = -1
            r1 = -1
        }
    }

    companion object {
        /** Rounding at the map's limit: the latitude of EARTH-2 lies on the world's edge to within this many pixels. */
        const val EDGE = 1e-6
    }
}

/**
 * The global pixel coordinates x, y of a position at a DEM zoom (TERR-1): pixel centres at whole
 * coordinates, x = (λ + 180) / 360 · N − 0.5 and y = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5,
 * with N = [tileSizePx] · 2^zoom. The interpolation of [TileTerrain] reads its weights from these:
 * x − ⌊x⌋ to the east, y − ⌊y⌋ to the south. (D4.1's `demPixel` states the same formula for 512 px.)
 */
fun globalPixel(p: LatLon, demZoom: Int, tileSizePx: Int = DEM_TILE_PX): DoubleArray {
    val n = worldPixels(demZoom, tileSizePx).toDouble()
    return doubleArrayOf(worldX(p.lon) * n - 0.5, worldY(p.lat) * n - 0.5)
}

/**
 * The tiles whose pixels the height at [p] at [demZoom] reads (TERR-1): one, two or four, across
 * tile borders and the 180° meridian; none beyond the map's limit (EARTH-2). A tile that is not
 * published reads coarser tiles too (TERR-2), which [Terrain.prepare] adds.
 */
fun tilesAt(p: LatLon, demZoom: Int, tileSizePx: Int = DEM_TILE_PX): Set<TileKey> {
    if (!withinMap(p)) return emptySet()
    val n = worldPixels(demZoom, tileSizePx).toDouble()
    return tilesAtPixel(worldX(p.lon) * n - 0.5, worldY(p.lat) * n - 0.5, demZoom, tileSizePx)
}

/** The tiles whose pixels the height at global pixel [x], [y] of [demZoom] reads (TERR-1); none outside the world. */
fun tilesAtPixel(x: Double, y: Double, demZoom: Int, tileSizePx: Int = DEM_TILE_PX): Set<TileKey> {
    val f = Footprint(x, y, worldPixels(demZoom, tileSizePx))
    if (!f.inside) return emptySet()
    val keys = LinkedHashSet<TileKey>(8)
    keys += TileKey(demZoom, f.c0 / tileSizePx, f.r0 / tileSizePx)
    if (f.r1 >= 0) keys += TileKey(demZoom, f.c0 / tileSizePx, f.r1 / tileSizePx)
    if (f.c1 >= 0) {
        keys += TileKey(demZoom, f.c1 / tileSizePx, f.r0 / tileSizePx)
        if (f.r1 >= 0) keys += TileKey(demZoom, f.c1 / tileSizePx, f.r1 / tileSizePx)
    }
    return keys
}

/**
 * Terrain over the tiles of a loader: bilinear, across tile borders and 180°, with TERR-2's
 * fallbacks (TERR-1, TERR-2).
 *
 * [prepare] asks the loader for the tiles that are not decided yet, and for a tile of zoom 13 or
 * 14 that is not published also for the coarser tiles that replace it. A height reads only decided
 * tiles: a tile that is unavailable, or that nobody prepared, makes it unknown (NaN). A tile of zoom
 * 13 or 14 that is not published takes, at each of its pixel centres, the bilinear interpolation of
 * the next coarser zoom (which may itself fall back), across that zoom's tile borders; a tile of
 * zoom 12 or coarser that is not published is open sea, 0 m. Heights may be read from several
 * threads; [prepare] runs one call at a time. [tileSizePx] is 512 for Mapterhorn's tiles (a case
 * may give a smaller synthetic tile, README 3.6, and N of TERR-1 is then its size · 2^zoom).
 *
 * [release] lets go of the tiles that the reader prepared and needs no more, heights and all; a
 * later [prepare] decides them again through the loader. A tile that a tile not published fell back
 * to stays (only zooms 13 and 14 fall back, which a horizon reads within 1.5 km: a few tiles, and a
 * later band reads those of zoom 12 itself).
 */
class TileTerrain(private val loader: TileLoader, val tileSizePx: Int = DEM_TILE_PX) : Terrain {
    private val shift = Integer.numberOfTrailingZeros(tileSizePx)
    private val mask = tileSizePx - 1
    private val lock = Any()

    /** Each decided tile by its packed key: a [DemTile], [TileAnswer.NotPublished] or [TileAnswer.Unavailable]. */
    private val decided = ConcurrentHashMap<Long, Any>()
    private val read: MutableSet<TileKey> = Collections.synchronizedSet(LinkedHashSet())

    /** Under [lock]: the tiles that the reader prepared and has not released, packed. */
    private val held = HashSet<Long>()

    /** Under [lock]: the tiles that a tile not published fell back to (TERR-2), packed. */
    private val fallbacks = HashSet<Long>()

    /** The last tile read at each zoom, for the run of samples that stay in one tile. */
    private val last = arrayOfNulls<Hit>(MAX_ZOOM + 1)

    private class Hit(val tx: Int, val ty: Int, val tile: DemTile)

    init {
        require(tileSizePx > 0 && tileSizePx and mask == 0) { "a tile's size is a power of two, not $tileSizePx" }
    }

    override fun prepare(keys: Collection<TileKey>, cancel: Cancel) {
        synchronized(lock) {
            for (key in keys) held += pack(key)
            val seen = HashSet<TileKey>()
            var frontier: Collection<TileKey> = keys
            while (true) {
                val toLoad = LinkedHashSet<TileKey>()
                val walk = ArrayDeque(frontier)
                while (walk.isNotEmpty()) {
                    val key = walk.removeLast()
                    if (!seen.add(key)) continue
                    val state = decided[pack(key)]
                    if (state == null) {
                        toLoad += key
                    } else if (state === TileAnswer.NotPublished && key.z >= FALLBACK_MIN_ZOOM) {
                        walk.addAll(fallbackKeys(key))
                    }
                }
                if (toLoad.isEmpty() || cancel.cancelled()) return
                val answers = loader.load(toLoad, cancel)
                read.addAll(toLoad)
                val stopped = cancel.cancelled()
                val next = ArrayList<TileKey>()
                for (key in toLoad) {
                    // A key without an answer stays undecided when the work was cancelled (it is asked
                    // again later); otherwise the loader gave nothing usable: unavailable (TERR-2).
                    val answer = answers[key] ?: if (stopped) continue else TileAnswer.Unavailable
                    decided[pack(key)] = when (answer) {
                        is TileAnswer.Data -> answer.tile.also {
                            require(it.size == tileSizePx) { "the tile $key holds ${it.size} px, this terrain $tileSizePx px" }
                        }

                        TileAnswer.NotPublished -> TileAnswer.NotPublished.also {
                            if (key.z >=
                                FALLBACK_MIN_ZOOM
                            ) {
                                val under = fallbackKeys(key)
                                for (f in under) fallbacks += pack(f)
                                next.addAll(under)
                            }
                        }

                        TileAnswer.Unavailable -> TileAnswer.Unavailable
                    }
                }
                if (stopped) return
                frontier = next
            }
        }
    }

    /**
     * The tiles of the next coarser zoom whose pixels a "not published" tile's pixel centres read
     * (TERR-2): its parent, and the neighbours of the parent on the sides where the child's outer
     * half pixel reaches across the parent's border.
     */
    private fun fallbackKeys(key: TileKey): List<TileKey> {
        val z = key.z - 1
        val tiles = 1 shl z
        val px = key.x shr 1
        val py = key.y shr 1
        val nx = Math.floorMod(if (key.x and 1 == 0) px - 1 else px + 1, tiles)
        val ny = if (key.y and 1 == 0) py - 1 else py + 1
        val keys = ArrayList<TileKey>(4)
        keys += TileKey(z, px, py)
        keys += TileKey(z, nx, py)
        if (ny in 0 until tiles) {
            keys += TileKey(z, px, ny)
            keys += TileKey(z, nx, ny)
        }
        return keys
    }

    override fun withoutData(key: TileKey): Boolean = decided[pack(key)] === TileAnswer.Unavailable

    /**
     * The highest height of the decided [keys]: a tile's own [DemTile.highest]; 0 m for open sea
     * (a zoom of 12 or coarser not published); for a tile of zoom 13 or 14 not published, the
     * highest of the coarser tiles that it takes its heights from (an interpolation never lies
     * above the pixels it reads). +∞ as soon as one of them, or of those it falls back to, is not
     * decided or unavailable.
     */
    override fun highestHeight(keys: Collection<TileKey>): Double {
        var top = Double.NEGATIVE_INFINITY
        val seen = HashSet<Long>()
        val walk = ArrayDeque(keys)
        while (walk.isNotEmpty()) {
            val key = walk.removeLast()
            if (!seen.add(pack(key))) continue
            when (val state = decided[pack(key)]) {
                is DemTile -> top = kotlin.math.max(top, state.highest)

                TileAnswer.NotPublished ->
                    if (key.z < FALLBACK_MIN_ZOOM) top = kotlin.math.max(top, 0.0) else walk.addAll(fallbackKeys(key))

                else -> return Double.POSITIVE_INFINITY
            }
        }
        return top
    }

    /**
     * Lets go of [keys] (BUDGET-6): a tile that the reader prepared is forgotten, its heights with it,
     * unless a tile not published fell back to it; an unavailable tile stays decided (it holds
     * nothing). Only for a terrain that one reader uses: another reader's heights would turn unknown.
     */
    override fun release(keys: Collection<TileKey>) {
        synchronized(lock) {
            for (key in keys) {
                val p = pack(key)
                if (!held.remove(p) || p in fallbacks) continue
                when (decided[p]) {
                    is DemTile, TileAnswer.NotPublished -> decided.remove(p)
                    else -> Unit
                }
            }
            for (z in last.indices) {
                val hit = last[z] ?: continue
                if (decided[pack(z, hit.tx, hit.ty)] !== hit.tile) last[z] = null
            }
        }
    }

    override fun height(p: LatLon, demZoom: Int): Double {
        if (!withinMap(p)) return Double.NaN
        val n = worldPixels(demZoom, tileSizePx).toDouble()
        return heightAtPixel(worldX(p.lon) * n - 0.5, worldY(p.lat) * n - 0.5, demZoom)
    }

    override fun heightAtPixel(x: Double, y: Double, demZoom: Int): Double {
        val n = worldPixels(demZoom, tileSizePx)
        // The common case: all four pixels in one tile that is in memory.
        if (y >= 0.0 && y < n - 1 && x >= 0.0 && x < n - 1) {
            val x0 = x.toInt()
            val y0 = y.toInt()
            if (x0 and mask != mask && y0 and mask != mask) {
                val tile = tileOf(demZoom, x0 shr shift, y0 shr shift)
                if (tile != null) {
                    val fx = x - x0
                    val fy = y - y0
                    val i = (y0 and mask) * tileSizePx + (x0 and mask)
                    val top = tile.heightAt(i) + (tile.heightAt(i + 1) - tile.heightAt(i)) * fx
                    val bottom = tile.heightAt(i + tileSizePx) + (tile.heightAt(i + tileSizePx + 1) - tile.heightAt(i + tileSizePx)) * fx
                    return top + (bottom - top) * fy
                }
            }
        }
        return interpolate(x, y, demZoom, n)
    }

    /** TERR-1's bilinear interpolation at global pixel [x], [y], pixel by pixel. */
    private fun interpolate(x: Double, y: Double, z: Int, n: Int): Double {
        val f = Footprint(x, y, n)
        if (!f.inside) return Double.NaN
        val h00 = pixel(z, f.c0, f.r0)
        val h10 = if (f.c1 >= 0) pixel(z, f.c1, f.r0) else 0.0
        val top = if (f.c1 >= 0) h00 + (h10 - h00) * f.fx else h00
        if (f.r1 < 0) return top
        val h01 = pixel(z, f.c0, f.r1)
        val h11 = if (f.c1 >= 0) pixel(z, f.c1, f.r1) else 0.0
        val bottom = if (f.c1 >= 0) h01 + (h11 - h01) * f.fx else h01
        return top + (bottom - top) * f.fy
    }

    /** The height of global pixel [c], [r] of zoom [z] (within the world), with TERR-2's fallbacks; NaN: unknown. */
    private fun pixel(z: Int, c: Int, r: Int): Double {
        val tx = c shr shift
        val ty = r shr shift
        val tile = tileOf(z, tx, ty)
        if (tile != null) return tile.height(c and mask, r and mask)
        return when (decided[pack(z, tx, ty)]) {
            TileAnswer.NotPublished ->
                if (z < FALLBACK_MIN_ZOOM) {
                    0.0
                } else {
                    // The pixel's centre in the coarser zoom's pixels: (c + 0.5) / 2 − 0.5.
                    interpolate(c * 0.5 - 0.25, r * 0.5 - 0.25, z - 1, worldPixels(z - 1, tileSizePx))
                }

            else -> Double.NaN
        }
    }

    /** The tile at [tx], [ty] of zoom [z] when its heights are in memory. */
    private fun tileOf(z: Int, tx: Int, ty: Int): DemTile? {
        val hit = last[z]
        if (hit != null && hit.tx == tx && hit.ty == ty) return hit.tile
        val tile = decided[pack(z, tx, ty)] as? DemTile ?: return null
        last[z] = Hit(tx, ty, tile)
        return tile
    }

    override fun tilesRead(): Set<TileKey> = synchronized(read) { LinkedHashSet(read) }

    private fun pack(key: TileKey): Long = pack(key.z, key.x, key.y)

    private fun pack(z: Int, x: Int, y: Int): Long = (z.toLong() shl 56) or (x.toLong() shl 28) or y.toLong()

    private companion object {
        const val MAX_ZOOM = 20
    }
}

/**
 * The altitude of a position (TERR-3, INFO-1): zoom 12, at most 4 tiles; NaN: unknown, also beyond
 * the map's limit (EARTH-2), where no tile is read. Throws [CancellationException] when [cancel]
 * says so before the tiles are decided.
 */
fun altitude(terrain: Terrain, p: LatLon, cancel: Cancel): Double {
    val keys = tilesAt(p, ALTITUDE_ZOOM)
    if (keys.isEmpty()) return Double.NaN
    terrain.prepare(keys, cancel)
    if (cancel.cancelled()) throw CancellationException("altitude cancelled")
    return terrain.height(p, ALTITUDE_ZOOM)
}
