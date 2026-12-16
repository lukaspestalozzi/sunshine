package sunshine.harness.cases.kinds

import java.util.concurrent.Callable
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.math.min
import sunshine.core.COMPUTED_SUN
import sunshine.core.Cancel
import sunshine.core.LatLon
import sunshine.core.OverlaySweep
import sunshine.core.SunEdge
import sunshine.core.SunState
import sunshine.core.Terrain
import sunshine.core.TileKey
import sunshine.core.TileTerrain
import sunshine.core.ViewArea
import sunshine.core.fromWorld
import sunshine.core.normalizeLongitude
import sunshine.core.overlayGrid
import sunshine.core.sunEdge
import sunshine.core.traceState
import sunshine.core.worldSizePt
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.OverlayCell
import sunshine.harness.cases.OverlayInput
import sunshine.harness.cases.OverlayResult
import sunshine.harness.cases.OverlaySun

/**
 * The kind `overlay` (`spec/cases/README.md` 3.10): computes, with the app's own code of
 * `sunshine.core`, every cell of the overlay of OVL-3 for the view: the grid of `overlayGrid` at the
 * resolution's cell size, decided by the app's sweep (`OverlaySweep`: `prepare`, `computeLines`
 * over every line, `result`, as `computeOverlay` does, without kept days), with the sun at the map
 * centre at the instant (`sunEdge` of `COMPUTED_SUN`) or the synthetic sun (`SunEdge`, README 2.6),
 * on `env.ground` or `env.tiles`. Each cell gives its bounds on the lattice, its sample point
 * (`OverlaySweep.samplePoint`) and whether its own ground height was known (null at night, when
 * none is read). With `agreementWanted`, the point sunshine at each cell's sample point with the
 * overlay's sun (`traceState`: the horizon at the two grid azimuths around the sun's), on the same
 * terrain, spread over the machine's cores. `KindChecks` derives the fields of `[expected]` from
 * the result.
 */
fun overlayKind(input: OverlayInput, env: CaseEnv): OverlayResult {
    val ground = env.ground
    val terrain: Terrain = if (ground != null) SyntheticTerrain(ground) else TileTerrain(caseLoader(env))
    val grid = overlayGrid(ViewArea(input.centre, input.zoom, input.widthPt, input.heightPt), input.resolution.cellPt)
    val sun =
        when (val s = input.sun) {
            is OverlaySun.AtInstant -> sunEdge(COMPUTED_SUN.at(s.instantMs, input.centre))
            is OverlaySun.Synthetic -> SunEdge(s.azimuthDeg, s.upperEdgeDeg)
        }
    val sweep = OverlaySweep(terrain, grid, sun)
    sweep.prepare(env.cancel)
    sweep.computeLines(0, sweep.lineCount, env.cancel)
    val states = sweep.result()
    val samples = Array(grid.cellCount) { sweep.samplePoint(it % grid.columns, it / grid.columns) }
    val points = if (input.agreementWanted) pointStates(terrain, samples, sun, env) else null
    val size = worldSizePt(grid.zoom)
    val cellDeg = grid.cellPt / size * 360.0
    val cells =
        List(grid.cellCount) { i ->
            val column = i % grid.columns
            val row = i / grid.columns
            val west = normalizeLongitude(grid.westPt(column) / size * 360.0 - 180.0)
            val x = grid.westPt(column)
            OverlayCell(
                state = states.stateAt(i),
                south = fromWorld(x, grid.northPt(row + 1), grid.zoom).lat,
                west = west,
                north = fromWorld(x, grid.northPt(row), grid.zoom).lat,
                east = west + cellDeg,
                sample = samples[i],
                groundKnown = if (sun.night) null else !sweep.groundHeight(i).isNaN(),
                pointState = points?.get(i)
            )
        }
    return OverlayResult(cells)
}

/**
 * The case's terrain for the point states: [prepare] passes on only keys that it has not decided
 * yet for this case, so that the traces of many cells do not wait for one another at the terrain's
 * lock to learn what is decided already. The heights are the terrain's own.
 */
private class PreparedOnce(private val terrain: Terrain) : Terrain by terrain {
    private val decided = ConcurrentHashMap.newKeySet<TileKey>()

    override fun prepare(keys: Collection<TileKey>, cancel: Cancel) {
        if (decided.containsAll(keys)) return
        terrain.prepare(keys, cancel)
        if (!cancel.cancelled()) decided.addAll(keys)
    }
}

/** LIGHT-1 at each sample point with the overlay's sun, in parallel over the cores; cancelled with the case. */
private fun pointStates(caseTerrain: Terrain, samples: Array<LatLon>, sun: SunEdge, env: CaseEnv): Array<SunState> {
    val terrain = PreparedOnce(caseTerrain)
    val out = arrayOfNulls<SunState>(samples.size)
    val threads = min(4, Runtime.getRuntime().availableProcessors()).coerceAtLeast(1)
    val pool = Executors.newFixedThreadPool(threads)
    try {
        val chunk = 256
        val jobs =
            (samples.indices step chunk).map { from ->
                pool.submit(
                    Callable {
                        for (i in from until min(samples.size, from + chunk)) out[i] = traceState(terrain, samples[i], sun, env.cancel)
                    }
                )
            }
        for (job in jobs) {
            try {
                job.get()
            } catch (e: ExecutionException) {
                throw e.cause ?: e
            }
        }
    } finally {
        pool.shutdownNow()
        pool.awaitTermination(1, TimeUnit.MINUTES)
    }
    return Array(samples.size) { out[it]!! }
}
