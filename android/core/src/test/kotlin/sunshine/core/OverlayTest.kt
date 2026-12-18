package sunshine.core

import java.util.concurrent.CancellationException
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.abs
import kotlin.math.atan
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan
import kotlin.random.Random
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** OVL-3 and OVL-4: the overlay's lattice, its sample points, its states, and how it reads terrain. */
class OverlayTest {
    private val never = Cancel { false }
    private val centre = LatLon(46.6, 7.9)
    private val c = (1 - REFRACTION_K) / (2 * EARTH_RADIUS_M)

    private fun flat(height: Double = 500.0) = HillTerrain(centre, height) { _, _ -> 0.0 }

    /** The distance north of [centre] in m, as [HillTerrain] measures it. */
    private fun northOf(p: LatLon) = Math.toRadians(p.lat - centre.lat) * EARTH_RADIUS_M

    private fun eastOf(p: LatLon) = Math.toRadians(p.lon - centre.lon) * EARTH_RADIUS_M * cos(Math.toRadians(centre.lat))

    /**
     * For each sun a hill 900 m high 2 km towards it and 300 m to its side, so that the edge of its
     * shadow crosses a view of 400 m around [centre]; and a massif 10 km to the north-east, for the
     * horizon beyond. Gaussians in local metres on a plain of 600 m.
     */
    private fun hills(suns: List<SunEdge>): HillTerrain {
        val hills = suns.map {
            val t = Math.toRadians(it.azimuthDeg)
            doubleArrayOf(2000.0 * cos(t) - 300.0 * sin(t), 2000.0 * sin(t) + 300.0 * cos(t), 900.0, 300.0)
        } + listOf(doubleArrayOf(8660.0, 5000.0, 2500.0, 2500.0))
        return HillTerrain(centre, 600.0) { north, east ->
            var h = 0.0
            for (hill in hills) {
                h +=
                    hill[2] * exp(-((north - hill[0]) * (north - hill[0]) + (east - hill[1]) * (east - hill[1])) / (2 * hill[3] * hill[3]))
            }
            h
        }
    }

    // The lattice ------------------------------------------------------------------------------

    @Test
    fun theGridHoldsEveryCellOfTheLatticeThatTheViewShows() {
        val random = Random(19)
        repeat(200) {
            val zoom = 11.0 + random.nextDouble() * 6.0
            val cell = intArrayOf(1, 2, 4, 3)[random.nextInt(4)]
            val area = ViewArea(
                LatLon(-60.0 + random.nextDouble() * 130.0, -180.0 + random.nextDouble() * 360.0),
                zoom,
                50.0 + random.nextDouble() * 400.0,
                50.0 + random.nextDouble() * 900.0
            )
            val g = overlayGrid(area, cell)
            val w = toWorld(area.center, zoom)
            val west = w[0] - area.widthPt / 2
            val east = w[0] + area.widthPt / 2
            val north = w[1] - area.heightPt / 2
            val south = w[1] + area.heightPt / 2
            assertTrue(g.westPt(0) <= west && west < g.westPt(1))
            assertTrue(g.westPt(g.columns - 1) < east && east <= g.westPt(g.columns))
            assertTrue(g.northPt(0) <= north && north < g.northPt(1))
            assertTrue(g.northPt(g.rows - 1) < south && south <= g.northPt(g.rows))
            assertEquals(0.0, g.westPt(0) % cell, 0.0)
            assertEquals(0.0, g.northPt(0) % cell, 0.0)
            assertEquals(g.columns * g.rows, g.cellCount)
            assertEquals(g.columns + 3, g.index(3, 1))
            assertEquals(zoom, g.zoom, 0.0)
        }
    }

    @Test
    fun aMovedViewKeepsItsLattice() {
        val a = overlayGrid(ViewArea(centre, 12.0, 400.0, 850.0), 2)
        val shifted = fromWorld(toWorld(centre, 12.0)[0] + 13.3, toWorld(centre, 12.0)[1] - 7.7, 12.0)
        val b = overlayGrid(ViewArea(shifted, 12.0, 400.0, 850.0), 2)
        assertTrue(a.sameLattice(b))
        // The cells of both views that cover the same world pt are the same cells.
        assertEquals(a.westPt(10), b.westPt((a.firstColumn + 10 - b.firstColumn).toInt()), 0.0)
        assertEquals(a.northPt(10), b.northPt((a.firstRow + 10 - b.firstRow).toInt()), 0.0)
        assertFalse(a.sameLattice(overlayGrid(ViewArea(centre, 12.5, 400.0, 850.0), 2)))
        assertFalse(a.sameLattice(overlayGrid(ViewArea(centre, 12.0, 400.0, 850.0), 4)))
    }

    @Test
    fun everySamplePointLiesInItsCell() {
        val places =
            listOf(centre, LatLon(-45.3, 170.2), LatLon(70.5, 25.0), LatLon(0.01, -0.02), LatLon(46.0, 179.999), LatLon(-33.0, -179.998))
        val azimuths = doubleArrayOf(0.0, 45.0, 90.0, 135.7, 180.0, 233.0, 270.0, 359.99)
        var checked = 0
        for (p in places) {
            for ((zoom, cell) in listOf(11.0 to 4, 12.0 to 2, 13.7 to 1, 17.0 to 2)) {
                val g = overlayGrid(ViewArea(p, zoom, 64.0, 90.0), cell)
                val size = worldSizePt(zoom)
                for (azimuth in azimuths) {
                    val sweep = OverlaySweep(flat(), g, SunEdge(azimuth, 10.0))
                    for (row in 0 until g.rows) {
                        for (column in 0 until g.columns) {
                            val s = sweep.samplePoint(column, row)
                            val w = toWorld(s, zoom)
                            var dx = w[0] - g.westPt(column)
                            if (dx > size / 2) dx -= size
                            if (dx < -size / 2) dx += size
                            val dy = w[1] - g.northPt(row)
                            val where = "$p z$zoom cell $cell at $azimuth°, cell $column, $row: $dx, $dy"
                            assertTrue(where, dx > 0.0 && dx < cell && dy > 0.0 && dy < cell)
                            checked++
                        }
                    }
                    val s = samplePoint(g, azimuth, g.columns / 2, g.rows / 3)
                    assertEquals(sweep.samplePoint(g.columns / 2, g.rows / 3), s)
                }
            }
        }
        assertTrue(checked > 100_000)
    }

    // States -----------------------------------------------------------------------------------

    @Test
    fun atNightEveryCellIsShadeNoTerrainIsReadAndItTakesAtMost20Ms() {
        val terrain = flat()
        val grid = overlayGrid(ViewArea(centre, 12.0, 400.0, 850.0), 2)
        val runs = LongArray(7)
        for (k in runs.indices) {
            val t0 = System.nanoTime()
            val states = computeOverlay(terrain, grid, SunEdge(180.0, if (k % 2 == 0) 0.0 else -12.0), never)
            runs[k] = System.nanoTime() - t0
            assertEquals(grid.cellCount, states.count(SunState.SHADE))
        }
        assertEquals(0L, terrain.reads)
        assertEquals(0, terrain.prepares)
        val median = runs.drop(2).sorted()[2] / 1e6
        println("OVERLAY night 400 × 850 pt at zoom 12, Normal (${grid.cellCount} cells): median ${"%.2f".format(median)} ms")
        assertTrue("BUDGET-4: the night overlay takes $median ms", median <= 20.0)
        // The overload with the sun's geometric position: night where its upper edge is at or below 0°.
        assertEquals(grid.cellCount, computeOverlay(terrain, grid, SunPosition(180.0, -3.0), never).count(SunState.SHADE))
    }

    @Test
    fun aFlatPlainIsInSunWheneverTheSunIsUp() {
        val grid = overlayGrid(ViewArea(centre, 12.0, 120.0, 200.0), 2)
        for (edge in doubleArrayOf(30.0, 5.0, 0.05)) {
            val sweep = OverlaySweep(flat(), grid, SunEdge(133.0, edge))
            sweep.prepare(never)
            sweep.computeLines(0, sweep.lineCount, never)
            val states = sweep.result()
            assertEquals("at $edge°", grid.cellCount, states.count(SunState.SUN))
            for (i in 0 until grid.cellCount) assertEquals(500.0, sweep.groundHeight(i), 1e-9)
            assertEquals(SunEdge(133.0, edge), states.sun)
        }
        assertEquals(grid.cellCount, computeOverlay(flat(), grid, SunEdge(133.0, -10.0), never).count(SunState.SHADE))
    }

    @Test
    fun aRidgeCastsItsShadowAsFarAsItsHeightAndTheSunSay() {
        // An east-west ridge 1000 m above the plain, from 100 m south of the centre to the centre; the sun in the south at 20°.
        val terrain = HillTerrain(centre, 500.0) { north, _ -> if (north >= -100.0 && north <= 0.0) 1000.0 else 0.0 }
        val grid = overlayGrid(ViewArea(centre, 13.0, 150.0, 900.0), 2)
        val edge = 20.0
        val sweep = OverlaySweep(terrain, grid, SunEdge(180.0, edge))
        sweep.prepare(never)
        sweep.computeLines(0, sweep.lineCount, never)
        val states = sweep.result()
        val cellM = 2 * metresPerPt(centre.lat, 13.0)
        var shade = 0
        var sun = 0
        for (row in 0 until grid.rows) {
            for (column in 0 until grid.columns) {
                val n = northOf(sweep.samplePoint(column, row))
                // The ridge's angle from n m north of its north foot: largest at the foot (TERR-4, EARTH-3).
                val d = max(n, 5.0)
                val angle = Math.toDegrees(atan((1000.0 - c * d * d) / d))
                if (abs(n) < 30.0 || (n > 0 && abs(angle - edge) < 0.2) || abs(n - 2747.0) < 2 * cellM) continue
                val expected = if (n > 0 && angle >= edge) SunState.SHADE else SunState.SUN
                assertEquals("cell $column, $row at $n m", expected, states.state(column, row))
                if (expected == SunState.SHADE) shade++ else sun++
            }
        }
        assertTrue("$shade cells in shade, $sun in sun", shade > 10_000 && sun > 10_000)
    }

    @Test
    fun theCellsAgreeWithPointSunshineAtTheirSamplePoints() {
        val suns = listOf(SunEdge(150.0, 12.0), SunEdge(241.3, 8.0), SunEdge(95.0, 20.0))
        val terrain = hills(suns)
        val grid = overlayGrid(ViewArea(centre, 13.0, 60.0, 60.0), 2)
        for (sun in suns) {
            val states = computeOverlay(terrain, grid, sun, never)
            var agree = 0
            val seen = HashSet<SunState>()
            for (row in 0 until grid.rows) {
                for (column in 0 until grid.columns) {
                    val point = traceState(terrain, samplePoint(states, column, row), sun, never)
                    seen += point
                    if (point == states.state(column, row)) agree++
                }
            }
            val share = 100.0 * agree / grid.cellCount
            println(
                "OVERLAY agreement on hills, sun at ${sun.azimuthDeg}°, ${sun.upperEdgeDeg}°: ${"%.2f".format(
                    share
                )} % of ${grid.cellCount} cells"
            )
            assertTrue("OVL-4 at zoom 13: $share %", share >= 99.5)
            assertEquals("both states occur at ${sun.azimuthDeg}°", setOf(SunState.SUN, SunState.SHADE), seen)
        }
    }

    @Test
    fun aGapInTheTerrainTowardsTheSunMakesCellsUnknownBetweenTheBounds() {
        // A wall 400 m high 5 to 10 km east, and no data 20 to 25 km east (TERR-5, H = 4810 m in the Alps).
        val terrain = HillTerrain(centre, 500.0) { north, east ->
            when {
                abs(north) > 8000.0 -> 0.0
                east in 20_000.0..25_000.0 -> Double.NaN
                east in 5_000.0..10_000.0 -> 400.0
                else -> 0.0
            }
        }
        val grid = overlayGrid(ViewArea(centre, 13.0, 100.0, 140.0), 2)
        val expected = mapOf(1.0 to SunState.SHADE, 5.0 to SunState.UNKNOWN, 20.0 to SunState.SUN)
        for ((edge, state) in expected) {
            val states = computeOverlay(terrain, grid, SunEdge(90.0, edge), never)
            assertEquals("at $edge°", grid.cellCount, states.count(state))
        }
        // No data from 300 m east on: H may stand right behind the cells.
        val open = HillTerrain(centre, 500.0) { _, east -> if (east > 300.0) Double.NaN else 0.0 }
        val near = computeOverlay(open, overlayGrid(ViewArea(centre, 13.0, 40.0, 40.0), 2), SunEdge(90.0, 80.0), never)
        assertEquals(near.grid.cellCount, near.count(SunState.UNKNOWN))
    }

    @Test
    fun aCellWithoutGroundIsUnknown() {
        // No data in a square of 300 m north-east of the centre; the sun in the south.
        val terrain = HillTerrain(centre, 500.0) { north, east -> if (north in 0.0..300.0 && east in 0.0..300.0) Double.NaN else 0.0 }
        val grid = overlayGrid(ViewArea(centre, 13.0, 200.0, 200.0), 2)
        val sweep = OverlaySweep(terrain, grid, SunEdge(180.0, 60.0))
        sweep.prepare(never)
        sweep.computeLines(0, sweep.lineCount, never)
        val states = sweep.result()
        var holes = 0
        for (row in 0 until grid.rows) {
            for (column in 0 until grid.columns) {
                val p = sweep.samplePoint(column, row)
                val n = northOf(p)
                val e = eastOf(p)
                val i = grid.index(column, row)
                if (n in 10.0..290.0 && e in 10.0..290.0) {
                    assertEquals(SunState.UNKNOWN, states.stateAt(i))
                    assertTrue(sweep.groundHeight(i).isNaN())
                    holes++
                } else if (n < -10.0) {
                    // Upwind of the hole nothing is missing.
                    assertEquals(SunState.SUN, states.stateAt(i))
                    assertEquals(500.0, sweep.groundHeight(i), 1e-9)
                }
            }
        }
        assertTrue(holes > 100)
    }

    @Test
    fun theLinesStartWhereTerrainUpToTheHeightBoundCouldNoLongerRiseAboveTheSun() {
        // A flat plain at 500 m in the Alps: H = 4810 m; the sun in the south at 30°.
        val terrain = flat()
        var southmost = 0.0
        terrain.onRead = { north, _ -> synchronized(this) { southmost = min(southmost, north) } }
        val grid = overlayGrid(ViewArea(centre, 12.0, 100.0, 100.0), 2)
        computeOverlay(terrain, grid, SunEdge(180.0, 30.0), never)
        // The southern edge of the grid's last row, whose sample points lie at most one cell north of it.
        val viewSouth = northOf(fromWorld(grid.westPt(0), grid.northPt(grid.rows), 12.0))
        val t = tan(Math.toRadians(30.0))
        val rise = 4810.0 - 500.0
        val cut = (-t + sqrt(t * t + 4 * c * rise)) / (2 * c)
        val reached = viewSouth - southmost
        assertTrue("the lines reach $reached m south of the view, the cut is $cut m", reached >= cut && reached <= cut * 1.01 + 50.0 + 1.0)
    }

    /** [inner], which also says the highest height of its tiles, as a terrain of tiles does once they are prepared. */
    private class Topped(private val inner: Terrain, private val top: Double) : Terrain by inner {
        override fun highestHeight(keys: Collection<TileKey>): Double = top
    }

    @Test
    fun theSecondCutFromTheTilesHighestHeightGivesTheSameCellsAndReadsLess() {
        // Round 7's group AD: on a plain at 500 m the first cut walks as far as terrain up to H = 4810 m could reach.
        val grid = overlayGrid(ViewArea(centre, 12.0, 120.0, 260.0), 2)
        var flatFull = 0L
        var flatCut = 0L
        for (sun in listOf(SunEdge(133.0, 30.0), SunEdge(180.0, 18.0), SunEdge(232.0, 1.5), SunEdge(125.0, 0.2))) {
            val full = flat()
            val cut = flat()
            val all = computeOverlay(full, grid, sun, never)
            val second = computeOverlay(Topped(cut, 500.0), grid, sun, never)
            assertArrayEquals("at ${sun.azimuthDeg}°, ${sun.upperEdgeDeg}°", all.packed, second.packed)
            assertTrue("${cut.reads} heights read against ${full.reads}", cut.reads < full.reads)
            flatFull += full.reads
            flatCut += cut.reads
        }
        assertTrue("$flatCut heights read against $flatFull", flatCut * 2 < flatFull)
        // Hills: the cut from their highest point (600 + 900 + 2500 m at most) keeps every state.
        val suns = listOf(SunEdge(150.0, 12.0), SunEdge(241.3, 8.0), SunEdge(95.0, 3.0), SunEdge(200.0, 0.7))
        val hilly = overlayGrid(ViewArea(centre, 13.0, 60.0, 60.0), 2)
        var fullReads = 0L
        var cutReads = 0L
        for (sun in suns) {
            val full = hills(suns)
            val cut = hills(suns)
            val all = computeOverlay(full, hilly, sun, never)
            val second = computeOverlay(Topped(cut, 4000.0), hilly, sun, never)
            assertArrayEquals("on hills at ${sun.azimuthDeg}°, ${sun.upperEdgeDeg}°", all.packed, second.packed)
            assertTrue("${cut.reads} heights read against ${full.reads}", cut.reads <= full.reads)
            fullReads += full.reads
            cutReads += cut.reads
        }
        assertTrue("$cutReads heights read against $fullReads", cutReads < fullReads)
    }

    @Test
    fun theSecondCutIsNotTakenWhereTheTilesHighestHeightIsUnknownOrAtH() {
        val grid = overlayGrid(ViewArea(centre, 12.0, 60.0, 60.0), 2)
        val sun = SunEdge(180.0, 10.0)
        val reads = flat().also { computeOverlay(it, grid, sun, never) }.reads
        for (top in doubleArrayOf(Double.POSITIVE_INFINITY, 4810.0, 6000.0)) {
            val terrain = flat()
            computeOverlay(Topped(terrain, top), grid, sun, never)
            assertEquals("with the highest height $top m", reads, terrain.reads)
        }
    }

    @Test
    fun theStatesArePackedTwoBitsACell() {
        val random = Random(4)
        val codes = ByteArray(1001) { random.nextInt(3).toByte() }
        val grid = OverlayGrid(ViewArea(centre, 12.0, 10.0, 10.0), 1, 7, 143, 0, 0)
        val states = CellStates(grid, CellStates.pack(codes))
        assertEquals(251, states.packed.size)
        for (i in codes.indices) {
            assertEquals(codes[i].toInt(), states.code(i))
            assertEquals(CellStates.stateOf(codes[i].toInt()), states.stateAt(i))
            assertEquals(codes[i].toInt(), CellStates.codeOf(states.stateAt(i)))
        }
        assertEquals(codes.count { it.toInt() == CELL_SHADE }, states.count(SunState.SHADE))
        assertEquals(states.stateAt(grid.index(3, 100)), states.state(3, 100))
        assertThrows(IllegalArgumentException::class.java) { CellStates(grid, ByteArray(250)) }
    }

    @Test
    fun theCellOfAPositionGivesItsState() {
        // The shadow of a wall south of the centre: cells north of it in shade, the others in sun.
        val terrain = HillTerrain(centre, 500.0) { north, _ -> if (north in -400.0..-300.0) 2000.0 else 0.0 }
        val grid = overlayGrid(ViewArea(centre, 13.0, 80.0, 160.0), 2)
        val states = computeOverlay(terrain, grid, SunEdge(180.0, 30.0), never)
        assertTrue(states.count(SunState.SUN) > 0 && states.count(SunState.SHADE) > 0)
        for (row in 0 until grid.rows) {
            for (column in 0 until grid.columns) {
                assertEquals(states.state(column, row), cellState(states, samplePoint(states, column, row)))
                // The cell's centre too.
                val p = fromWorld(grid.westPt(column) + 1.0, grid.northPt(row) + 1.0, grid.zoom)
                assertEquals(states.state(column, row), cellState(states, p))
            }
        }
        assertEquals(SunState.UNKNOWN, cellState(states, LatLon(centre.lat + 1.0, centre.lon)))
        assertEquals(SunState.UNKNOWN, cellState(states, LatLon(Double.NaN, centre.lon)))
    }

    @Test
    fun cellsOfAKeptDayOnTheSameLatticeAreTakenOver() {
        val grid = overlayGrid(ViewArea(centre, 13.0, 60.0, 60.0), 2)
        val kept = computeOverlay(flat(), grid, SunEdge(180.0, 30.0), never)
        assertEquals(grid.cellCount, kept.count(SunState.SUN))
        // A view moved 20 pt east over terrain that hides the sun everywhere.
        val wall = HillTerrain(centre, 500.0) { north, _ -> if (north in -900.0..-800.0) 3000.0 else 0.0 }
        val world = toWorld(centre, 13.0)
        val moved = overlayGrid(ViewArea(fromWorld(world[0] + 20.0, world[1], 13.0), 13.0, 60.0, 60.0), 2)
        val states = computeOverlay(wall, moved, SunEdge(180.0, 30.0), never, kept)
        for (row in 0 until moved.rows) {
            for (column in 0 until moved.columns) {
                val keptColumn = moved.firstColumn + column - grid.firstColumn
                val keptRow = moved.firstRow + row - grid.firstRow
                val inKept = keptColumn in 0 until grid.columns && keptRow in 0 until grid.rows
                assertEquals("$column, $row", if (inKept) SunState.SUN else SunState.SHADE, states.state(column, row))
            }
        }
        // Unknown cells are computed again; another lattice is not taken over.
        val unknown = CellStates(grid, CellStates.pack(ByteArray(grid.cellCount) { CELL_UNKNOWN.toByte() }))
        assertEquals(grid.cellCount, computeOverlay(wall, grid, SunEdge(180.0, 30.0), never, unknown).count(SunState.SHADE))
        val other = overlayGrid(ViewArea(centre, 13.0, 60.0, 60.0), 4)
        assertEquals(other.cellCount, computeOverlay(wall, other, SunEdge(180.0, 30.0), never, kept).count(SunState.SHADE))
    }

    @Test
    fun linesComputedOnSeveralThreadsGiveTheSameCells() {
        val sun = SunEdge(170.0, 15.0)
        val terrain = hills(listOf(sun))
        val grid = overlayGrid(ViewArea(centre, 13.0, 60.0, 60.0), 2)
        val one = computeOverlay(terrain, grid, sun, never)
        val sweep = OverlaySweep(terrain, grid, sun)
        sweep.prepare(never)
        val half = sweep.lineCount / 2
        val a = Thread { sweep.computeLines(0, half, never) }
        val b = Thread { sweep.computeLines(half, sweep.lineCount, never) }
        a.start()
        b.start()
        a.join()
        b.join()
        val two = sweep.result()
        assertArrayEquals(one.packed, two.packed)
        assertTrue(
            "${one.count(SunState.SHADE)} in shade, ${one.count(SunState.SUN)} in sun",
            one.count(SunState.SHADE) > 0 && one.count(SunState.SUN) > 0
        )
        assertTrue(sweep.samples > 0)
    }

    @Test
    fun anOverlayIsCancellableAndReportsItsProgress() {
        val grid = overlayGrid(ViewArea(centre, 13.0, 100.0, 100.0), 2)
        val sun = SunEdge(200.0, 10.0)
        assertThrows(CancellationException::class.java) { computeOverlay(flat(), grid, sun, Cancel { true }) }
        // Cancelled once it is under way, between its lines.
        val asked = AtomicInteger()
        assertThrows(CancellationException::class.java) { computeOverlay(flat(), grid, sun, Cancel { asked.incrementAndGet() > 30 }) }
        val calls = ArrayList<Pair<Int, Int>>()
        computeOverlay(flat(), grid, sun, never, null) { done, total -> calls += done to total }
        assertTrue(calls.size > 10)
        assertEquals(calls.size, calls.last().second)
        for (k in calls.indices) assertEquals(k + 1 to calls.size, calls[k])
        // A sweep computes nothing before it is prepared.
        val sweep = OverlaySweep(flat(), grid, sun)
        assertThrows(IllegalStateException::class.java) { sweep.computeLines(0, 1, never) }
        sweep.prepare(never)
        assertThrows(IllegalStateException::class.java) { sweep.result() }
    }

    @Test
    fun tilesAreReadAtTheZoomsOfTerr4AroundTheView() {
        val asked = HashSet<TileKey>()
        val heights = DoubleArray(DEM_TILE_PX * DEM_TILE_PX) { 600.0 }
        val loader = TileLoader { keys, _ ->
            synchronized(asked) { asked.addAll(keys) }
            keys.associateWith { TileAnswer.Data(DemTile.ofHeights(it, heights, DEM_TILE_PX)) }
        }
        val terrain = TileTerrain(loader)
        val area = ViewArea(LatLon(46.6863, 7.8632), 12.0, 400.0, 850.0)
        val grid = overlayGrid(area, 2)
        val states = computeOverlay(terrain, grid, SunEdge(180.0, 20.0), never)
        assertEquals(grid.cellCount, states.count(SunState.SUN))
        val zooms = asked.groupingBy { it.z }.eachCount()
        println("OVERLAY tiles of a flat Interlaken, 400 × 850 pt at zoom 12, sun in the south at 20°: ${asked.size} ($zooms)")
        assertTrue(zooms.keys.all { it in setOf(10, 11, 12, 14) })
        // Every tile of zoom 14 lies within 1.5 km of the view (and the half pixel of TERR-1).
        val w = toWorld(area.center, 12.0)
        val nw = fromWorld(w[0] - 200.0, w[1] - 425.0, 12.0)
        val se = fromWorld(w[0] + 200.0, w[1] + 425.0, 12.0)
        val dLat = Math.toDegrees(1_520.0 / EARTH_RADIUS_M)
        val dLon = dLat / cos(Math.toRadians(nw.lat))
        val n = (1 shl 14).toDouble()
        val x0 = floor((nw.lon - dLon + 180.0) / 360.0 * n).toInt()
        val x1 = floor((se.lon + dLon + 180.0) / 360.0 * n).toInt()
        val y0 = floor(toWorld(LatLon(nw.lat + dLat, 0.0), 14.0)[1] / TILE_SIZE_PT).toInt()
        val y1 = floor(toWorld(LatLon(se.lat - dLat, 0.0), 14.0)[1] / TILE_SIZE_PT).toInt()
        for (key in asked.filter { it.z == 14 }) assertTrue("$key", key.x in x0..x1 && key.y in y0..y1)
        assertEquals(asked, terrain.tilesRead())
    }

    @Test
    fun theOverloadWithTheSunsPositionUsesItsUpperEdge() {
        val terrain = HillTerrain(centre, 500.0) { north, _ -> if (north in -400.0..-300.0) 2000.0 else 0.0 }
        val grid = overlayGrid(ViewArea(centre, 13.0, 60.0, 100.0), 2)
        val sun = SunPosition(180.0, 25.0)
        val a = computeOverlay(terrain, grid, sun, never)
        val b = computeOverlay(terrain, grid, sunEdge(sun), never)
        assertArrayEquals(a.packed, b.packed)
        assertEquals(sunEdge(sun), a.sun)
    }
}
