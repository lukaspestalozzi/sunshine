package sunshine.core

import java.util.concurrent.CancellationException
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sinh
import kotlin.math.sqrt
import kotlin.math.tan

// The overlay's cells (OVL-3, OVL-4; design D4.3). Signatures by package 04; package 19 wrote the
// bodies.
//
// The lattice. Cells are squares of `cellPt` on a lattice fixed to the world at the view's map zoom
// (the website's decision 11): the cell of lattice column c and row r covers the world pt from
// c · cellPt to (c + 1) · cellPt across and r · cellPt to (r + 1) · cellPt down. A grid holds the
// cells that the view shows, those that its edges cut included (OVL-3: the overlay covers the whole
// view).
//
// The method: a sweep along the sun's direction (spec/notes.md, "One instant: the convex-hull
// directional sweep"). All cells share the sun of the view's centre (OVL-3). The cells are served by
// lines that point at the sun: great circles of an oblique frame whose pole is the point 90° from
// the view's centre in the sun's direction, so that the lines cross the view side by side, at most
// 0.9 cell apart. Each cell is decided at one point, its sample point: the point of its nearest line
// level with its centre, at most 0.45 cell from the centre and so always inside the cell. Each line
// is walked from far towards the sun to its last sample point. Its terrain samples are pushed onto
// the upper convex hull of (distance along the line, height − c · distance²), on which the tangent
// from a sample point gives the largest angle of the terrain towards the sun, the curvature of
// EARTH-3 included exactly; each sample is shared by every sample point downwind of it.
//
// The terrain is read as TERR-4 says for the overlay, "the same way around the visible area": at
// zoom 14 within 1.5 km of the view (the cells' own ground included), 12 within 6 km, 11 within 25
// km and 10 within 150 km, half a pixel of that zoom apart along a line, as the horizon samples a
// ray. A line starts no farther towards the sun than terrain could still rise above the sun's upper
// edge as seen from the lowest sample point (the upwind cut of the notes; it never changes a state),
// and terrain within 5 m of a sample point is not part of its profile (TERR-4). Where a sample has
// no height, its line remembers the gap; a sample point after it gets TERR-5's upper bound: terrain
// rising to the height bound H anywhere in the gap. The state then follows LIGHT-1: sun above the
// upper bound, shade at or below the lower, unknown between, and unknown where the sample point's
// own ground is unknown (no horizon). At night (SKY-4) every cell is shade and no terrain is read.

/**
 * The cells of an overlay over a view: squares of [cellPt] on a lattice fixed to the world at the
 * view's zoom (the website's decision 11). The cell of column c and row r covers the world pt from
 * ((firstColumn + c) · cellPt, (firstRow + r) · cellPt), [columns] × [rows] cells in all.
 */
class OverlayGrid(
    val area: ViewArea,
    val cellPt: Int,
    val columns: Int,
    val rows: Int,
    /** The lattice's column of the first cell, counted in world pt ÷ cellPt from the world's left edge. */
    val firstColumn: Long,
    /** The lattice's row of the first cell, counted from the world's top edge. */
    val firstRow: Long
) {
    /** The map zoom of the lattice. */
    val zoom: Double get() = area.zoom

    /** The number of cells, row by row from the north-west. */
    val cellCount: Int get() = columns * rows

    /** The index of a cell in [CellStates] and in every per-cell array: row by row from the north-west. */
    fun index(column: Int, row: Int): Int = row * columns + column

    /** The world pt (at [zoom]) of the west edge of a column. */
    fun westPt(column: Int): Double = (firstColumn + column).toDouble() * cellPt

    /** The world pt (at [zoom]) of the north edge of a row. */
    fun northPt(row: Int): Double = (firstRow + row).toDouble() * cellPt

    /** Whether two grids lie on the same lattice: the same zoom and the same cell size (OVL-8). */
    fun sameLattice(other: OverlayGrid): Boolean = zoom == other.zoom && cellPt == other.cellPt
}

/** The grid of a view at a cell size (OVL-3, OVL-9): every lattice cell that the view shows, those that its edges cut included. */
fun overlayGrid(area: ViewArea, cellPt: Int): OverlayGrid {
    require(cellPt >= 1) { "a cell of $cellPt pt" }
    require(area.widthPt >= 0.0 && area.heightPt >= 0.0) { "a view of ${area.widthPt} × ${area.heightPt} pt" }
    val centre = toWorld(area.center, area.zoom)
    val c = cellPt.toDouble()
    val firstColumn = floor((centre[0] - area.widthPt / 2.0) / c).toLong()
    val endColumn = ceil((centre[0] + area.widthPt / 2.0) / c).toLong()
    val firstRow = floor((centre[1] - area.heightPt / 2.0) / c).toLong()
    val endRow = ceil((centre[1] + area.heightPt / 2.0) / c).toLong()
    return OverlayGrid(area, cellPt, max(0L, endColumn - firstColumn).toInt(), max(0L, endRow - firstRow).toInt(), firstColumn, firstRow)
}

/** A cell's state in [CellStates]: sun. */
const val CELL_SUN = 0

/** A cell's state in [CellStates]: shade. */
const val CELL_SHADE = 1

/** A cell's state in [CellStates]: unknown. */
const val CELL_UNKNOWN = 2

/**
 * The state of every cell of a grid, 2 bits a cell ([CELL_SUN], [CELL_SHADE], [CELL_UNKNOWN]), four
 * cells a byte, in the order of [OverlayGrid.index], the first cell in the lowest bits. [sun] is the
 * sun that decided them, when known.
 */
class CellStates(val grid: OverlayGrid, val packed: ByteArray, val sun: SunEdge? = null) {
    init {
        require(packed.size == packedSize(grid.cellCount)) { "${packed.size} bytes for ${grid.cellCount} cells" }
    }

    /** The state of the cell with [index], one of [CELL_SUN], [CELL_SHADE], [CELL_UNKNOWN]. */
    fun code(index: Int): Int = (packed[index ushr 2].toInt() ushr ((index and 3) shl 1)) and 3

    /** The state of the cell with [index]. */
    fun stateAt(index: Int): SunState = stateOf(code(index))

    /** The state of a cell by its column and row in the grid. */
    fun state(column: Int, row: Int): SunState = stateAt(grid.index(column, row))

    /** How many cells have [state]. */
    fun count(state: SunState): Int {
        val wanted = codeOf(state)
        var n = 0
        for (i in 0 until grid.cellCount) if (code(i) == wanted) n++
        return n
    }

    companion object {
        /** The bytes that [cells] cells take. */
        fun packedSize(cells: Int): Int = (cells + 3) ushr 2

        /** Packs one code a byte (as [OverlaySweep] fills them) into 2 bits a cell. */
        fun pack(codes: ByteArray): ByteArray {
            val out = ByteArray(packedSize(codes.size))
            for (i in codes.indices) out[i ushr 2] = (out[i ushr 2].toInt() or ((codes[i].toInt() and 3) shl ((i and 3) shl 1))).toByte()
            return out
        }

        fun stateOf(code: Int): SunState = when (code) {
            CELL_SUN -> SunState.SUN
            CELL_SHADE -> SunState.SHADE
            else -> SunState.UNKNOWN
        }

        fun codeOf(state: SunState): Int = when (state) {
            SunState.SUN -> CELL_SUN
            SunState.SHADE -> CELL_SHADE
            SunState.UNKNOWN -> CELL_UNKNOWN
        }
    }
}

/** Told how far an overlay has come: [done] of [total] lines (the overlay's rows along the sun). */
fun interface OverlayProgress {
    fun progress(done: Int, total: Int)
}

/**
 * The cells' states with one sun for all (OVL-3) at the accuracy of OVL-4. Cancellable between
 * rows; [reuse] gives cells of a kept day that may be taken over (OVL-8).
 */
fun computeOverlay(terrain: Terrain, grid: OverlayGrid, sunAtCentre: SunPosition, cancel: Cancel, reuse: CellStates? = null): CellStates =
    computeOverlay(terrain, grid, sunEdge(sunAtCentre), cancel, reuse, null)

/**
 * The cells' states with the sun [sun] for all (OVL-3): its azimuth and its upper edge (SKY-2), as
 * [sunEdge] gives them or as a case states them (README 2.6). Blocks while the terrain prepares its
 * tiles; throws [CancellationException] once [cancel] says so (asked between the lines, the
 * overlay's rows along the sun, and within long ones); [progress] hears of every line done. Cells of
 * [reuse] on the same lattice whose state is sun or shade are taken over and not computed again.
 */
fun computeOverlay(
    terrain: Terrain,
    grid: OverlayGrid,
    sun: SunEdge,
    cancel: Cancel,
    reuse: CellStates? = null,
    progress: OverlayProgress? = null
): CellStates {
    val sweep = OverlaySweep(terrain, grid, sun, reuse)
    sweep.prepare(cancel)
    sweep.computeLines(0, sweep.lineCount, cancel, progress)
    return sweep.result()
}

/** The state of the cell that holds a position; unknown where no cell of the grid holds it. */
fun cellState(states: CellStates, p: LatLon): SunState {
    val g = states.grid
    if (g.columns == 0 || g.rows == 0 || p.lat.isNaN() || p.lon.isNaN()) return SunState.UNKNOWN
    val world = toWorld(p, g.zoom)
    val c = g.cellPt.toDouble()
    val row = floor(world[1] / c).toLong() - g.firstRow
    if (row < 0 || row >= g.rows) return SunState.UNKNOWN
    val size = worldSizePt(g.zoom)
    for (x in doubleArrayOf(world[0], world[0] + size, world[0] - size)) {
        val column = floor(x / c).toLong() - g.firstColumn
        if (column >= 0 && column < g.columns) return states.state(column.toInt(), row.toInt())
    }
    return SunState.UNKNOWN
}

/**
 * The point at which an overlay with the sun at [sunAzimuthDeg] decides the cell at [column], [row]
 * of [grid] (README 3.10: its sample point). It lies within the cell.
 */
fun samplePoint(grid: OverlayGrid, sunAzimuthDeg: Double, column: Int, row: Int): LatLon {
    val frame = SunFrame(grid, sunAzimuthDeg)
    val out = DoubleArray(SunFrame.SAMPLE_SIZE)
    frame.sample(column, row, out)
    return LatLon(out[SunFrame.LAT], out[SunFrame.LON])
}

/** The sample point of a cell of [states] (README 3.10), by the sun that decided them. */
fun samplePoint(states: CellStates, column: Int, row: Int): LatLon {
    val sun = requireNotNull(states.sun) { "the cells do not say which sun decided them" }
    return samplePoint(states.grid, sun.azimuthDeg, column, row)
}

/** The spacing of the lines across the sun, in cell sides at the grid's most poleward latitude. */
const val OVERLAY_LINE_SPACING = 0.9

/** TERR-4's nearest distance: terrain nearer than this to a sample point is not part of its profile. */
private const val NEAREST_M = 5.0

/** EARTH-3's drop of the line of sight: d² · (1 − k) / (2R) is this times d². */
private const val CURVATURE = (1.0 - REFRACTION_K) / (2.0 * EARTH_RADIUS_M)

/** The zooms of the terrain around the view (TERR-4), from far to near, and the distance from the view up to which each is read. */
private val ZONE_ZOOMS = intArrayOf(10, 11, 12, 14)
private val ZONE_REACH_M = doubleArrayOf(150_000.0, 25_000.0, 6_000.0, 1_500.0)

/** The zoom of the cells' own ground (TERR-4: h_eye at zoom 14). */
private const val EYE_ZOOM = 14

/** Exact positions every this many samples along a line; linear between them. */
private const val KNOT_EVERY = 32

/** How often a long line asks whether it is cancelled, in samples. */
private const val CANCEL_EVERY = 8192

/** The upwind cut is widened by this share and this many metres, so that rounding never cuts terrain that counts. */
private const val CUT_MARGIN_SHARE = 0.01
private const val CUT_MARGIN_M = 50.0

/**
 * The oblique frame of an overlay: the view's centre C, the direction D towards the sun (the point
 * 90° from C at the sun's azimuth, the frame's pole), and P, 90° from C across the sun. A point's
 * oblique longitude ψ (along P) picks its line, its oblique latitude χ (towards the sun) its place
 * on it: u = −R · χ is the distance along the line, growing away from the sun. Line j is the great
 * circle ψ = j · spacing / R through the pole.
 */
private class SunFrame(val grid: OverlayGrid, sunAzimuthDeg: Double) {
    val cx: Double
    val cy: Double
    val cz: Double
    val dx: Double
    val dy: Double
    val dz: Double
    val px: Double
    val py: Double
    val pz: Double

    /** The distance between two lines in m. */
    val spacingM: Double

    /** Per row and column of the grid: the latitude's sine and cosine, the longitude's, of the cell centres. */
    private val rowSin: DoubleArray
    private val rowCos: DoubleArray
    private val columnSin: DoubleArray
    private val columnCos: DoubleArray

    init {
        val phi = Math.toRadians(clampLatitude(grid.area.center.lat))
        val lambda = Math.toRadians(grid.area.center.lon)
        val theta = Math.toRadians(sunAzimuthDeg)
        cx = cos(phi) * cos(lambda)
        cy = cos(phi) * sin(lambda)
        cz = sin(phi)
        // North and east at C.
        val nx = -sin(phi) * cos(lambda)
        val ny = -sin(phi) * sin(lambda)
        val nz = cos(phi)
        val ex = -sin(lambda)
        val ey = cos(lambda)
        dx = cos(theta) * nx + sin(theta) * ex
        dy = cos(theta) * ny + sin(theta) * ey
        dz = cos(theta) * nz
        px = -sin(theta) * nx + cos(theta) * ex
        py = -sin(theta) * ny + cos(theta) * ey
        pz = -sin(theta) * nz
        val c = grid.cellPt.toDouble()
        val size = worldSizePt(grid.zoom)
        val poleward = max(abs(latitudeAt(grid.northPt(0), size)), abs(latitudeAt(grid.northPt(grid.rows), size)))
        spacingM = OVERLAY_LINE_SPACING * c * metresPerPt(min(poleward, MAX_LATITUDE), grid.zoom)
        rowSin = DoubleArray(grid.rows)
        rowCos = DoubleArray(grid.rows)
        for (r in 0 until grid.rows) {
            val lat = Math.toRadians(latitudeAt(grid.northPt(r) + c / 2.0, size))
            rowSin[r] = sin(lat)
            rowCos[r] = cos(lat)
        }
        columnSin = DoubleArray(grid.columns)
        columnCos = DoubleArray(grid.columns)
        for (col in 0 until grid.columns) {
            val lon = Math.toRadians((grid.westPt(col) + c / 2.0) / size * 360.0 - 180.0)
            columnSin[col] = sin(lon)
            columnCos[col] = cos(lon)
        }
    }

    /** Whether the cell's centre lies within the map's limit (EARTH-2): beyond it there is no ground. */
    fun onMap(row: Int): Boolean {
        val y = grid.northPt(row) + grid.cellPt / 2.0
        return y >= 0.0 && y <= worldSizePt(grid.zoom)
    }

    /**
     * The sample point of the cell at [column], [row] into [out]: its line, its distance u along the
     * line, its latitude and longitude in degrees, and its unit vector.
     */
    fun sample(column: Int, row: Int, out: DoubleArray) {
        val qx = rowCos[row] * columnCos[column]
        val qy = rowCos[row] * columnSin[column]
        val qz = rowSin[row]
        val chi = asin((qx * dx + qy * dy + qz * dz).coerceIn(-1.0, 1.0))
        val psi = atan2(qx * px + qy * py + qz * pz, qx * cx + qy * cy + qz * cz)
        val line = Math.round(psi * EARTH_RADIUS_M / spacingM)
        out[LINE] = line.toDouble()
        out[U] = -EARTH_RADIUS_M * chi
        pointOn(line, chi, out)
    }

    /** The point of line [line] at oblique latitude [chi] into [out]: its latitude, longitude and unit vector. */
    fun pointOn(line: Long, chi: Double, out: DoubleArray) {
        val psi = line * spacingM / EARTH_RADIUS_M
        val a = cos(chi) * cos(psi)
        val b = cos(chi) * sin(psi)
        val s = sin(chi)
        val x = a * cx + b * px + s * dx
        val y = a * cy + b * py + s * dy
        val z = a * cz + b * pz + s * dz
        out[X] = x
        out[Y] = y
        out[Z] = z
        out[LAT] = Math.toDegrees(asin(z.coerceIn(-1.0, 1.0)))
        out[LON] = Math.toDegrees(atan2(y, x))
    }

    companion object {
        const val LINE = 0
        const val U = 1
        const val LAT = 2
        const val LON = 3
        const val X = 4
        const val Y = 5
        const val Z = 6
        const val SAMPLE_SIZE = 7

        /** The latitude of world pt [y] in a world of [size] pt (Web Mercator), in degrees; held at the map's limit. */
        fun latitudeAt(y: Double, size: Double): Double {
            val n = PI * (1.0 - 2.0 * y.coerceIn(0.0, size) / size)
            return clampLatitude(Math.toDegrees(atan(sinh(n))))
        }
    }
}

/**
 * One overlay's computation (OVL-3), in steps that an engine may spread over threads: [prepare]
 * plans the lines, reads the cells' own ground (zoom 14) and prepares every tile that the lines
 * read; [computeLines] computes a range of lines, and calls on disjoint ranges may run at the same
 * time; [result] gives the states. The terrain must allow heights to be read from several threads
 * when [computeLines] runs on several.
 */
class OverlaySweep(private val terrain: Terrain, val grid: OverlayGrid, val sun: SunEdge, reuse: CellStates? = null) {
    private val cells = grid.cellCount

    /** One code a cell while computing. */
    private val codes = ByteArray(cells)

    /** Per cell: its own ground height (h_eye) where it was read, else NaN. */
    private val eyes = DoubleArray(cells) { Double.NaN }

    private val frame = SunFrame(grid, sun.azimuthDeg)
    private val tanEdge = when {
        sun.upperEdgeDeg >= 90.0 -> Double.POSITIVE_INFINITY
        else -> tan(Math.toRadians(sun.upperEdgeDeg))
    }

    /** The cells to compute, line by line, each line's in the order of their distance u. */
    private var order = IntArray(0)

    /** Per cell to compute: its line's number and u; per cell: TERR-5's H at its sample point. */
    private val cellU = DoubleArray(cells)
    private val cellBound = DoubleArray(cells)

    /** The lines with cells: their number in the frame, and where their cells start in [order]. */
    private var lineNumbers = LongArray(0)
    private var lineFirst = IntArray(1)

    /** Per line: where each of its four zones of [ZONE_ZOOMS] starts, where the last ends, and each zone's step. */
    private var zoneFrom = DoubleArray(0)
    private var lineEnd = DoubleArray(0)
    private var zoneStep = DoubleArray(0)

    /**
     * Per line, where its profile starts once the tiles are known: the samples before it are
     * walked but not read (the second cut of [prepare]); null where every sample is read.
     */
    private var lineFrom: DoubleArray? = null

    private var prepared = false

    /** The view's bounds in degrees (the box of `spec/testdata/SETS.md`), the longitudes relative to the centre. */
    private val south: Double
    private val north: Double
    private val westRel: Double
    private val eastRel: Double

    /** Samples read by [computeLines]: a measure of the work. */
    @Volatile var samples: Long = 0
        private set

    init {
        val size = worldSizePt(grid.zoom)
        val c = toWorld(grid.area.center, grid.zoom)
        val top = c[1] - grid.area.heightPt / 2.0
        val bottom = c[1] + grid.area.heightPt / 2.0
        north = SunFrame.latitudeAt(top, size)
        south = SunFrame.latitudeAt(bottom, size)
        westRel = (c[0] - grid.area.widthPt / 2.0) / size * 360.0 - 180.0 - grid.area.center.lon
        eastRel = (c[0] + grid.area.widthPt / 2.0) / size * 360.0 - 180.0 - grid.area.center.lon
        if (sun.night) {
            codes.fill(CELL_SHADE.toByte())
            prepared = true
        } else {
            codes.fill(NOT_DONE)
            if (reuse != null && reuse.grid.sameLattice(grid)) takeOver(reuse)
        }
    }

    /** The number of lines that [computeLines] counts; known once [prepare] has run. */
    val lineCount: Int get() = lineNumbers.size

    /** The cells' own ground height used for a cell ([OverlayGrid.index]); NaN where it is unknown or was not read (night, cells taken over). */
    fun groundHeight(index: Int): Double = eyes[index]

    /** The sample point of a cell (README 3.10): where it is decided, within the cell; the same as [samplePoint] of the grid gives. */
    fun samplePoint(column: Int, row: Int): LatLon {
        val out = DoubleArray(SunFrame.SAMPLE_SIZE)
        frame.sample(column, row, out)
        return LatLon(out[SunFrame.LAT], out[SunFrame.LON])
    }

    /** Takes over the sun and shade cells of a grid on the same lattice. */
    private fun takeOver(reuse: CellStates) {
        val g = reuse.grid
        val dc = g.firstColumn - grid.firstColumn
        val dr = g.firstRow - grid.firstRow
        for (r in 0 until g.rows) {
            val row = r + dr
            if (row < 0 || row >= grid.rows) continue
            for (col in 0 until g.columns) {
                val column = col + dc
                if (column < 0 || column >= grid.columns) continue
                val code = reuse.code(g.index(col, r))
                if (code != CELL_UNKNOWN) codes[grid.index(column.toInt(), row.toInt())] = code.toByte()
            }
        }
    }

    /**
     * Plans the lines and prepares the tiles: first the cells' own ground at zoom 14 (the cut needs
     * the lowest), then the tiles of every line. Blocks while the terrain loads; throws
     * [CancellationException] once [cancel] says so.
     */
    fun prepare(cancel: Cancel) {
        if (prepared) return
        val point = DoubleArray(SunFrame.SAMPLE_SIZE)
        val todo = IntArray(cells)
        var todoCount = 0
        val lineOf = LongArray(cells)
        val eyeX = DoubleArray(cells)
        val eyeY = DoubleArray(cells)
        val eyeTiles = TileCollector()
        val bounds = cornerBounds()
        val eyePx = (DEM_TILE_PX.toLong() shl EYE_ZOOM).toDouble()
        for (row in 0 until grid.rows) {
            val onMap = frame.onMap(row)
            for (column in 0 until grid.columns) {
                val i = grid.index(column, row)
                if (codes[i] != NOT_DONE) continue
                if (!onMap) {
                    codes[i] = CELL_UNKNOWN.toByte()
                    continue
                }
                frame.sample(column, row, point)
                lineOf[i] = point[SunFrame.LINE].toLong()
                cellU[i] = point[SunFrame.U]
                cellBound[i] = if (bounds > 0.0) bounds else heightBound(LatLon(point[SunFrame.LAT], point[SunFrame.LON]))
                eyeX[i] = worldX(point) * eyePx - 0.5
                eyeY[i] = worldY(point) * eyePx - 0.5
                eyeTiles.add(eyeX[i], eyeY[i], EYE_ZOOM)
                todo[todoCount++] = i
            }
        }
        prepareTiles(eyeTiles, cancel)
        var lowest = Double.POSITIVE_INFINITY
        var highestBound = 0.0
        var leftCount = 0
        for (n in 0 until todoCount) {
            val i = todo[n]
            val h = terrain.heightAtPixel(eyeX[i], eyeY[i], EYE_ZOOM)
            eyes[i] = h
            if (h.isNaN()) {
                codes[i] = CELL_UNKNOWN.toByte()
            } else {
                lowest = min(lowest, h)
                highestBound = max(highestBound, cellBound[i])
                todo[leftCount++] = i
            }
        }
        // The cells left: grouped by line, each line's in the order of u.
        planLines(todo, leftCount, lineOf)
        if (leftCount == 0) {
            prepared = true
            return
        }
        // The upwind cut: farther than this from every sample point no terrain up to the highest H
        // can rise above the sun's upper edge as seen from the lowest one.
        planZones(reach(highestBound - lowest))
        val tiles = TileCollector()
        val walker = Walker()
        for (l in lineNumbers.indices) {
            if (l % 16 == 0 && cancel.cancelled()) throw CancellationException("overlay cancelled")
            walker.begin(l)
            while (walker.next()) tiles.add(walker.x, walker.y, walker.zoom)
        }
        prepareTiles(tiles, cancel)
        // The second cut, once the tiles are known (TERR-4: "stopping where the sun can never be"):
        // where every sample up to the first cut has a height (no gap of TERR-5, none beyond the
        // map) and those heights lie below H, the same cut from the highest of them. A sample
        // before it lies farther from every sample point than terrain that high could rise above
        // the sun's upper edge, so it is strictly below that edge from each: it never makes a cell
        // shade, and without a gap nothing else of it counts (LIGHT-1). The walk stays the same,
        // so every sample read is the one the first cut reads.
        val top = if (tiles.missed) Double.POSITIVE_INFINITY else terrain.highestHeight(tiles.keys)
        lineFrom =
            if (!top.isFinite() || top >= highestBound) {
                null
            } else {
                val second = reach(top - lowest)
                DoubleArray(lineNumbers.size) { l -> cellU[order[lineFirst[l]]] - second }
            }
        prepared = true
    }

    /**
     * How far upwind of a sample point terrain [rise] m above it can still reach the sun's upper
     * edge, curvature included, widened by the margins: the upwind cut.
     */
    private fun reach(rise: Double): Double {
        val cut = if (rise <= 0.0 || tanEdge.isInfinite()) {
            0.0
        } else {
            (-tanEdge + sqrt(tanEdge * tanEdge + 4.0 * CURVATURE * rise)) / (2.0 * CURVATURE)
        }
        return max(0.0, cut) * (1.0 + CUT_MARGIN_SHARE) + CUT_MARGIN_M
    }

    /** H of TERR-5 where it is the same at the grid's four corners (then everywhere in it), else 0. */
    private fun cornerBounds(): Double {
        val size = worldSizePt(grid.zoom)
        val bounds = HashSet<Double>()
        for (r in intArrayOf(0, grid.rows)) {
            for (c in intArrayOf(0, grid.columns)) {
                val lat = SunFrame.latitudeAt(grid.northPt(r), size)
                val lon = grid.westPt(c) / size * 360.0 - 180.0
                bounds += heightBound(LatLon(lat, lon))
            }
        }
        return if (bounds.size == 1) bounds.first() else 0.0
    }

    private fun prepareTiles(tiles: TileCollector, cancel: Cancel) {
        if (tiles.keys.isEmpty()) return
        terrain.prepare(tiles.keys, cancel)
        if (cancel.cancelled()) throw CancellationException("overlay cancelled")
    }

    /** Groups the first [count] cells of [left] by their line ([lineOf]) and orders each line's by u. */
    private fun planLines(left: IntArray, count: Int, lineOf: LongArray) {
        if (count == 0) {
            lineNumbers = LongArray(0)
            lineFirst = IntArray(1)
            order = IntArray(0)
            return
        }
        var lo = Long.MAX_VALUE
        var hi = Long.MIN_VALUE
        for (n in 0 until count) {
            lo = min(lo, lineOf[left[n]])
            hi = max(hi, lineOf[left[n]])
        }
        val span = (hi - lo + 1).toInt()
        val counts = IntArray(span + 1)
        for (n in 0 until count) counts[(lineOf[left[n]] - lo).toInt() + 1]++
        for (k in 1..span) counts[k] += counts[k - 1]
        val starts = counts.copyOf()
        val grouped = IntArray(count)
        for (n in 0 until count) grouped[starts[(lineOf[left[n]] - lo).toInt()]++] = left[n]
        // Each line's cells by u: keys of (u in cm from the line's smallest) and the cell's place.
        val keys = LongArray(count)
        val numbers = ArrayList<Long>()
        val firsts = ArrayList<Int>()
        for (k in 0 until span) {
            val from = counts[k]
            val to = counts[k + 1]
            if (from == to) continue
            var least = Double.POSITIVE_INFINITY
            for (n in from until to) least = min(least, cellU[grouped[n]])
            for (n in from until to) {
                val cm = ((cellU[grouped[n]] - least) * 100.0).toLong()
                keys[n] = (cm shl 32) or grouped[n].toLong()
            }
            java.util.Arrays.sort(keys, from, to)
            for (n in from until to) grouped[n] = (keys[n] and 0xFFFFFFFFL).toInt()
            numbers += lo + k
            firsts += from
        }
        firsts += count
        order = grouped
        lineNumbers = numbers.toLongArray()
        lineFirst = firsts.toIntArray()
    }

    /**
     * Each line's zones (TERR-4 around the view): where it starts (no farther from its first sample
     * point than [reach], and within 150 km of the view), where each zoom begins, and its steps of
     * half a pixel of each zoom.
     */
    private fun planZones(reach: Double) {
        val lines = lineNumbers.size
        zoneFrom = DoubleArray(lines * ZONE_ZOOMS.size)
        zoneStep = DoubleArray(lines * ZONE_ZOOMS.size)
        lineEnd = DoubleArray(lines)
        val point = DoubleArray(SunFrame.SAMPLE_SIZE)
        val viewDiagonalM = sqrt(grid.area.widthPt * grid.area.widthPt + grid.area.heightPt * grid.area.heightPt) *
            metresPerPt(0.0, grid.zoom) + 4.0 * grid.cellPt * metresPerPt(0.0, grid.zoom)
        for (l in 0 until lines) {
            val number = lineNumbers[l]
            val first = cellU[order[lineFirst[l]]]
            val last = cellU[order[lineFirst[l + 1] - 1]]
            lineEnd[l] = last - NEAREST_M
            val start = first - reach
            for (z in ZONE_ZOOMS.indices) {
                // The first u from which the line lies within the zone's reach of the view.
                val d = ZONE_REACH_M[z]
                var lo = first - d - viewDiagonalM
                var hi = first
                if (distanceFromView(number, hi, point) > d) {
                    lo = hi
                } else if (distanceFromView(number, lo, point) <= d) {
                    hi = lo
                }
                while (hi - lo > 0.05) {
                    val mid = (lo + hi) / 2.0
                    if (distanceFromView(number, mid, point) <= d) hi = mid else lo = mid
                }
                zoneFrom[l * ZONE_ZOOMS.size + z] = max(start, hi)
            }
            for (z in ZONE_ZOOMS.indices) {
                // Half a pixel of the zone's zoom at the more poleward of its ends.
                val a = zoneFrom[l * ZONE_ZOOMS.size + z]
                val b = if (z + 1 < ZONE_ZOOMS.size) zoneFrom[l * ZONE_ZOOMS.size + z + 1] else lineEnd[l]
                frame.pointOn(number, -a / EARTH_RADIUS_M, point)
                var lat = abs(point[SunFrame.LAT])
                frame.pointOn(number, -b / EARTH_RADIUS_M, point)
                lat = min(MAX_LATITUDE, max(lat, abs(point[SunFrame.LAT])))
                val pixelM = 2.0 * PI * EARTH_RADIUS_M * cos(Math.toRadians(lat)) / (DEM_TILE_PX.toLong() shl ZONE_ZOOMS[z]).toDouble()
                zoneStep[l * ZONE_ZOOMS.size + z] = pixelM / 2.0
            }
        }
    }

    /** The distance in m of the point of line [line] at u from the view's bounds in degrees (the box of SETS.md). */
    private fun distanceFromView(line: Long, u: Double, point: DoubleArray): Double {
        frame.pointOn(line, -u / EARTH_RADIUS_M, point)
        val lat = point[SunFrame.LAT]
        val lon = normalizeLongitude(point[SunFrame.LON] - grid.area.center.lon)
        val dLat = max(0.0, max(south - lat, lat - north))
        val dLon = max(0.0, max(westRel - lon, lon - eastRel))
        val dy = Math.toRadians(dLat) * EARTH_RADIUS_M
        val dx = Math.toRadians(dLon) * EARTH_RADIUS_M * cos(Math.toRadians(lat))
        return sqrt(dx * dx + dy * dy)
    }

    /**
     * Computes the lines from [from] up to [to] (exclusive), as [lineCount] counts them. Calls on
     * disjoint ranges may run at the same time, once [prepare] has run. Throws
     * [CancellationException] once [cancel] says so; [progress] hears of each line done, counted
     * within this call's range.
     */
    fun computeLines(from: Int, to: Int, cancel: Cancel, progress: OverlayProgress? = null) {
        check(prepared) { "prepare the overlay first" }
        if (from >= to) return
        val walker = Walker()
        val hull = Hull()
        var read = 0L
        for (l in from until to) {
            if (cancel.cancelled()) throw CancellationException("overlay cancelled")
            read += sweep(l, walker, hull, cancel)
            progress?.progress(l - from + 1, to - from)
        }
        synchronized(this) { samples += read }
    }

    /** The states, once every line is computed. */
    fun result(): CellStates {
        check(prepared) { "prepare the overlay first" }
        for (i in 0 until cells) check(codes[i] != NOT_DONE) { "the cell $i is not computed" }
        return CellStates(grid, CellStates.pack(codes), sun)
    }

    /** Sweeps line [l]: its samples onto the hull, each of its sample points decided in the order of u. Returns the samples read. */
    private fun sweep(l: Int, walker: Walker, hull: Hull, cancel: Cancel): Long {
        walker.begin(l)
        hull.clear()
        var pending = walker.next()
        var read = 0L
        // The samples before the second cut ([prepare]): walked, so that the ones after it are the same, but not read.
        val from = lineFrom?.get(l)
        if (from != null) while (pending && walker.u < from) pending = walker.next()
        for (n in lineFirst[l] until lineFirst[l + 1]) {
            val i = order[n]
            val u = cellU[i]
            // Every sample at least 5 m before the sample point joins its profile.
            while (pending && walker.u <= u - NEAREST_M) {
                val h = terrain.heightAtPixel(walker.x, walker.y, walker.zoom)
                if (h.isNaN()) hull.missing(walker.u) else hull.push(walker.u, h - CURVATURE * walker.u * walker.u)
                read++
                if (read % CANCEL_EVERY == 0L && cancel.cancelled()) throw CancellationException("overlay cancelled")
                pending = walker.next()
            }
            codes[i] = decide(i, u, hull).toByte()
        }
        return read
    }

    /** The state of LIGHT-1 at cell [i]'s sample point at [u], from the profile in [hull] (TERR-4, TERR-5). */
    private fun decide(i: Int, u: Double, hull: Hull): Int {
        val eye = eyes[i]
        val g = eye - CURVATURE * u * u
        // tan α = (g_j − g) / (u − u_j) − 2c · u for each sample j before the point (curvature exact).
        val lower = hull.tangent(u, g) - 2.0 * CURVATURE * u
        val upper = hull.gapBound(u, cellBound[i] - eye)
        if (upper > lower) {
            return when {
                tanEdge > upper -> CELL_SUN
                tanEdge <= lower -> CELL_SHADE
                else -> CELL_UNKNOWN
            }
        }
        return if (tanEdge > lower) CELL_SUN else CELL_SHADE
    }

    /**
     * The samples of one line, from where it starts towards the sun to 5 m before its last sample
     * point: in each zone half a pixel of the zone's zoom apart, the positions exact every
     * [KNOT_EVERY] samples and linear between, as global pixels of the zone's zoom.
     */
    private inner class Walker {
        var u = 0.0
        var x = 0.0
        var y = 0.0
        var zoom = 0
        private var line = 0L
        private var l = 0
        private var zone = -1
        private var k = 0
        private var count = 0
        private var zoneStart = 0.0
        private var step = 0.0
        private var worldPx = 0.0
        private var knot = -1
        private var wx0 = 0.0
        private var wy0 = 0.0
        private var wx1 = 0.0
        private var wy1 = 0.0
        private var lastWx = Double.NaN
        private var lastWy = Double.NaN
        private val point = DoubleArray(SunFrame.SAMPLE_SIZE)

        fun begin(index: Int) {
            l = index
            line = lineNumbers[index]
            zone = -1
            k = 0
            count = 0
            knot = -1
            lastWx = Double.NaN
        }

        /** Moves to the next sample; false past the line's end. */
        fun next(): Boolean {
            while (k >= count) {
                zone++
                if (zone >= ZONE_ZOOMS.size) return false
                val base = l * ZONE_ZOOMS.size
                zoneStart = zoneFrom[base + zone]
                val end = if (zone + 1 < ZONE_ZOOMS.size) zoneFrom[base + zone + 1] else lineEnd[l]
                step = zoneStep[base + zone]
                zoom = ZONE_ZOOMS[zone]
                worldPx = (DEM_TILE_PX.toLong() shl zoom).toDouble()
                k = 0
                knot = -1
                count = when {
                    end < zoneStart -> 0
                    zone + 1 < ZONE_ZOOMS.size -> ceil((end - zoneStart) / step).toInt()
                    else -> floor((end - zoneStart) / step).toInt() + 1
                }
            }
            val kn = k / KNOT_EVERY
            if (kn != knot) {
                if (kn == knot + 1 && knot >= 0) {
                    wx0 = wx1
                    wy0 = wy1
                } else {
                    at(zoneStart + kn * KNOT_EVERY * step)
                    wx0 = lastWx
                    wy0 = lastWy
                }
                at(zoneStart + (kn + 1) * KNOT_EVERY * step)
                wx1 = lastWx
                wy1 = lastWy
                knot = kn
            }
            val f = (k - kn * KNOT_EVERY).toDouble() / KNOT_EVERY
            u = zoneStart + k * step
            x = (wx0 + (wx1 - wx0) * f) * worldPx - 0.5
            y = (wy0 + (wy1 - wy0) * f) * worldPx - 0.5
            k++
            return true
        }

        /** The exact position at [at] as world fractions into [lastWx] (kept continuous across 180°) and [lastWy]. */
        private fun at(at: Double) {
            frame.pointOn(line, -at / EARTH_RADIUS_M, point)
            var wx = worldX(point)
            if (!lastWx.isNaN()) {
                while (wx - lastWx > 0.5) wx -= 1.0
                while (lastWx - wx > 0.5) wx += 1.0
            }
            lastWx = wx
            lastWy = worldY(point)
        }
    }

    private companion object {
        /** A cell not decided yet. */
        const val NOT_DONE: Byte = -1

        /** The Web Mercator x of a frame point as a fraction of the world, 0 at 180° W (TERR-1 before × N − 0.5). */
        fun worldX(point: DoubleArray): Double = atan2(point[SunFrame.Y], point[SunFrame.X]) / (2.0 * PI) + 0.5

        /** The Web Mercator y of a frame point as a fraction of the world, 0 at the top: (1 − atanh(sin φ) / π) / 2. */
        fun worldY(point: DoubleArray): Double {
            val z = point[SunFrame.Z]
            return 0.5 - 0.25 * ln((1.0 + z) / (1.0 - z)) / PI
        }
    }
}

/**
 * The profile of one line seen from its sample points: the upper convex hull of the samples with a
 * height, as (u, height − c · u²), and the gaps of the samples without one (TERR-5).
 */
private class Hull {
    private var us = DoubleArray(1024)
    private var gs = DoubleArray(1024)
    private var size = 0

    /** The gaps: each one's farthest missing sample and the nearest point to which it may reach. */
    private var gapFar = DoubleArray(16)
    private var gapNear = DoubleArray(16)
    private var gaps = 0
    private var inGap = false

    fun clear() {
        size = 0
        gaps = 0
        inGap = false
    }

    /** Adds a sample with a height at [u], beyond every sample before it. */
    fun push(u: Double, g: Double) {
        if (inGap) {
            // The gap may reach up to this sample.
            gapNear[gaps - 1] = u
            inGap = false
        }
        while (size >= 2) {
            val u1 = us[size - 2]
            val g1 = gs[size - 2]
            val u2 = us[size - 1]
            val g2 = gs[size - 1]
            // The last vertex goes when it lies on or below the segment from the one before to the new sample.
            if ((u2 - u1) * (g - g1) - (g2 - g1) * (u - u1) >= 0.0) size-- else break
        }
        if (size == us.size) {
            us = us.copyOf(size * 2)
            gs = gs.copyOf(size * 2)
        }
        us[size] = u
        gs[size] = g
        size++
    }

    /** A sample without a height at [u]. */
    fun missing(u: Double) {
        if (!inGap) {
            if (gaps == gapFar.size) {
                gapFar = gapFar.copyOf(gaps * 2)
                gapNear = gapNear.copyOf(gaps * 2)
            }
            gapFar[gaps] = u
            gaps++
            inGap = true
        }
        gapNear[gaps - 1] = u
    }

    /** The largest (g_j − [g]) / ([u] − u_j) over the samples, by the tangent from the point to the hull; −∞ without samples. */
    fun tangent(u: Double, g: Double): Double {
        if (size == 0) return Double.NEGATIVE_INFINITY
        var lo = 0
        var hi = size - 1
        // The first vertex whose next edge falls no steeper than the line from it to the point.
        while (lo < hi) {
            val mid = (lo + hi) ushr 1
            val du = us[mid + 1] - us[mid]
            if ((gs[mid + 1] - gs[mid]) * (u - us[mid]) <= (g - gs[mid]) * du) hi = mid else lo = mid + 1
        }
        return (gs[lo] - g) / (u - us[lo])
    }

    /**
     * The tangent of TERR-5's upper bound from the gaps at a point at [u] whose ground lies [rise] m
     * below the height bound H: terrain up to H anywhere in a gap, from the sample after it (or 5 m,
     * where the gap reaches the point); −∞ without a gap.
     */
    fun gapBound(u: Double, rise: Double): Double {
        if (gaps == 0) return Double.NEGATIVE_INFINITY
        val nearest = if (inGap) NEAREST_M else max(NEAREST_M, u - gapNear[gaps - 1])
        if (rise >= 0.0) return rise / nearest - CURVATURE * nearest
        // With the ground above H the bound's angle rises to √(−rise / c) and falls beyond: the most within each gap.
        val peak = sqrt(-rise / CURVATURE)
        var best = Double.NEGATIVE_INFINITY
        for (k in 0 until gaps) {
            val near = if (k == gaps - 1) nearest else max(NEAREST_M, u - gapNear[k])
            val far = max(near, u - gapFar[k])
            val d = peak.coerceIn(near, far)
            best = max(best, rise / d - CURVATURE * d)
        }
        return best
    }
}

/** The tiles that a set of samples reads (TERR-1's footprint), collected without a set per sample. */
private class TileCollector {
    val keys = LinkedHashSet<TileKey>()
    private var last = Long.MIN_VALUE

    /** Whether a sample lay where no tile is (beyond the map): its height is unknown, a gap of TERR-5. */
    var missed = false
        private set

    fun add(x: Double, y: Double, zoom: Int) {
        if (x.isNaN() || y.isNaN()) {
            missed = true
            return
        }
        val n = DEM_TILE_PX.toLong() shl zoom
        val fx = floor(x)
        val fy = floor(y)
        val column = Math.floorMod(fx.toLong(), n)
        val row = fy.toLong()
        if (row < 0 || row >= n - 1) {
            // At the world's top and bottom rows the footprint is clamped: ask every time.
            last = Long.MIN_VALUE
            val edge = tilesAtPixel(x, y, zoom)
            if (edge.isEmpty()) missed = true
            keys.addAll(edge)
            return
        }
        // The footprint is the same as long as the zoom, the tile and whether it reaches into the next tiles are.
        val edge = (DEM_TILE_PX - 1).toLong()
        val east = if (column and edge == edge && x > fx) 2L else 0L
        val south = if (row and edge == edge && y > fy) 1L else 0L
        val key = (zoom.toLong() shl 58) or ((column shr 9) shl 30) or ((row shr 9) shl 2) or east or south
        if (key == last) return
        last = key
        keys.addAll(tilesAtPixel(x, y, zoom))
    }
}
