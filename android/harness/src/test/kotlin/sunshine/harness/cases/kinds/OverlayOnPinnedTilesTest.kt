package sunshine.harness.cases.kinds

import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.math.min
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode
import sunshine.app.platform.PlatformDecoder
import sunshine.core.Cancel
import sunshine.core.CellStates
import sunshine.core.LatLon
import sunshine.core.OverlaySweep
import sunshine.core.SunEdge
import sunshine.core.SunState
import sunshine.core.TileAnswer
import sunshine.core.TileKey
import sunshine.core.TileLoader
import sunshine.core.TileTerrain
import sunshine.core.ViewArea
import sunshine.core.computeOverlay
import sunshine.core.decodeDem
import sunshine.core.overlayGrid
import sunshine.core.resolveWallClock
import sunshine.core.samplePoint
import sunshine.core.sunEdge
import sunshine.core.sunPosition
import sunshine.core.traceState
import sunshine.harness.cases.PinnedTiles
import sunshine.harness.cases.TestRoot

/**
 * The app's overlay (OVL-3, OVL-4) on the pinned overlay sets of `spec/testdata/SETS.md`, decoded by
 * the app's decoder, at the reference setup of BUDGET-1: the tiles it reads (BUDGET-5: at most 70,
 * none outside the set), its agreement with the point sunshine at its sample points (OVL-4), and its
 * time on this JVM with the tiles decoded and in memory, per overlay (a step of the day) and per
 * cell (BUDGET-4 is a device budget: printed here, not checked; the night's 20 ms is checked by the
 * core's own test and the timing scenarios).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class OverlayOnPinnedTilesTest {
    private val never = Cancel { false }

    private class View(
        val set: String,
        val centre: LatLon,
        val date: LocalDate,
        val hour: Int,
        val widthPt: Double = 400.0,
        val heightPt: Double = 850.0
    ) {
        override fun toString() = "$set $date $hour:00 ${widthPt.toInt()} × ${heightPt.toInt()} pt"
    }

    private class Measured(
        val states: CellStates,
        val tiles: Set<TileKey>,
        val coldMs: Double,
        val warmMs: Double,
        val lines: Int,
        val samples: Long
    )

    private companion object {
        val pinned by lazy { PinnedTiles(TestRoot.dir, PlatformDecoder(), cacheTiles = 400) }
        val zone: ZoneId = ZoneId.of("Europe/Zurich")
        val interlaken = LatLon(46.6863, 7.8632)
        val lauterbrunnen = LatLon(46.5935, 7.9091)
        val december: LocalDate = LocalDate.of(2025, 12, 21)
        val june: LocalDate = LocalDate.of(2025, 6, 21)
        val measured = HashMap<String, Measured>()
    }

    /** A loader over the pinned tiles of [set], decoded by the app's own `decodeDem`; a tile outside the set throws. */
    private fun loader(set: String): TileLoader {
        val tiles = pinned.forSets(listOf(set))
        return TileLoader { keys, _ ->
            tiles.load(keys, { key, data -> decodeDem(key, data.bytes, data.decoder) }, TileAnswer.NotPublished)
        }
    }

    private fun sunOf(view: View): SunEdge = sunEdge(sunPosition(resolveWallClock(view.date, view.hour, 0, zone), view.centre))

    /** The overlay of [view] at zoom 12 with cells of [cellPt]: first with the tiles loaded and decoded, then 5 times with them in memory. */
    private fun measure(view: View, cellPt: Int = 2): Measured = measured.getOrPut("$view $cellPt") {
        val grid = overlayGrid(ViewArea(view.centre, 12.0, view.widthPt, view.heightPt), cellPt)
        val sun = sunOf(view)
        val cold = TileTerrain(loader(view.set))
        val t0 = System.nanoTime()
        val states = computeOverlay(cold, grid, sun, never)
        val coldMs = (System.nanoTime() - t0) / 1e6
        val tiles = cold.tilesRead()
        val answers = loader(view.set).load(tiles, never)
        val warm = TileTerrain(TileLoader { keys, _ -> keys.associateWith { answers.getValue(it) } })
        computeOverlay(warm, grid, sun, never)
        var lines = 0
        var samples = 0L
        val runs = (0 until 5).map {
            val t = System.nanoTime()
            val sweep = OverlaySweep(warm, grid, sun)
            sweep.prepare(never)
            sweep.computeLines(0, sweep.lineCount, never)
            val again = sweep.result()
            val ms = (System.nanoTime() - t) / 1e6
            assertTrue(again.packed.contentEquals(states.packed))
            lines = sweep.lineCount
            samples = sweep.samples
            ms
        }.sorted()
        val byZoom = tiles.groupingBy { it.z }.eachCount().toSortedMap().entries.joinToString(", ") { "z${it.key} ${it.value}" }
        println(
            "OVERLAY $view, cells of $cellPt pt (${grid.cellCount}), sun ${"%.1f".format(
                sun.azimuthDeg
            )}° at ${"%.2f".format(sun.upperEdgeDeg)}°: " +
                "${tiles.size} tiles ($byZoom); first with decoding ${"%.0f".format(
                    coldMs
                )} ms; tiles in memory ${"%.0f".format(runs[2])} ms " +
                "(median of 5: ${runs.joinToString(" ") {
                    "%.0f".format(it)
                }}), ${"%.0f".format(grid.cellCount / runs[2] * 1000)} cells/s, " +
                "$lines lines, $samples samples; sun ${states.count(
                    SunState.SUN
                )}, shade ${states.count(SunState.SHADE)}, unknown ${states.count(SunState.UNKNOWN)}"
        )
        Measured(states, tiles, coldMs, runs[2], lines, samples)
    }

    @Test
    fun theOverlayReadsAtMost70TilesAtTheReferenceSetup() {
        for (view in listOf(
            View("T-INT-O", interlaken, december, 12),
            View("T-INT-O", interlaken, june, 12),
            View("T-LAU-O", lauterbrunnen, december, 12),
            View("T-LAU-O", lauterbrunnen, june, 12)
        )) {
            val m = measure(view)
            assertTrue("$view: ${m.tiles.size} tiles", m.tiles.size <= 70)
            assertEquals("$view: every cell is known where every tile is there", 0, m.states.count(SunState.UNKNOWN))
        }
        // BUDGET-1: a view of 402 × 874 pt scales the limit to 72.
        val larger = measure(View("T-INT-O", interlaken, december, 12, 402.0, 874.0))
        assertTrue("${larger.tiles.size} tiles", larger.tiles.size <= 72)
    }

    @Test
    fun theTimesOfAnOverlayAtEachResolution() {
        // The setting of BUDGET-4's manual checks at Lauterbrunnen, and the overlay of ref-65.
        for (cellPt in intArrayOf(4, 2, 1)) measure(View("T-LAU-O", lauterbrunnen, december, 12), cellPt)
        measure(View("T-LAU-O", lauterbrunnen, june, 12))
        measure(View("T-LAU-O", lauterbrunnen, december, 15))
        val night = View("T-LAU-O", lauterbrunnen, december, 2)
        val grid = overlayGrid(ViewArea(night.centre, 12.0, night.widthPt, night.heightPt), 2)
        val terrain = TileTerrain(loader(night.set))
        val runs = (0 until 7).map {
            val t = System.nanoTime()
            computeOverlay(terrain, grid, sunOf(night), never)
            (System.nanoTime() - t) / 1e6
        }.drop(2).sorted()
        println("OVERLAY $night (night): ${"%.2f".format(runs[2])} ms (median of 5), ${terrain.tilesRead().size} tiles")
        assertTrue(terrain.tilesRead().isEmpty())
    }

    @Test
    fun theCellsAgreeWithPointSunshineAtTheirSamplePoints() {
        for (view in listOf(
            View("T-LAU-O", lauterbrunnen, december, 15),
            View("T-INT-O", interlaken, december, 12),
            View("T-LAU-O", lauterbrunnen, june, 12)
        )) {
            val states = measure(view).states
            val sun = states.sun!!
            val terrain = TileTerrain(loader(view.set))
            // Every 5th cell, spread over the cores.
            val cells = (0 until states.grid.cellCount step 5).toList()
            val pool = Executors.newFixedThreadPool(4)
            val agree = try {
                cells.chunked(500).map { chunk ->
                    pool.submit(
                        Callable {
                            chunk.count { i ->
                                val g = states.grid
                                val point = traceState(terrain, samplePoint(states, i % g.columns, i / g.columns), sun, never)
                                point == states.stateAt(i)
                            }
                        }
                    )
                }.sumOf { it.get() }
            } finally {
                pool.shutdown()
                pool.awaitTermination(1, TimeUnit.MINUTES)
            }
            val share = 100.0 * agree / cells.size
            println(
                "OVERLAY $view: ${"%.2f".format(
                    share
                )} % of ${cells.size} cells agree with LIGHT-1 at their sample points (${cells.size - agree} differ)"
            )
            assertTrue("OVL-4 at zoom 12: $view, $share %", share >= 99.5)
            assertTrue(min(states.count(SunState.SUN), states.count(SunState.SHADE)) > 0)
        }
    }
}
