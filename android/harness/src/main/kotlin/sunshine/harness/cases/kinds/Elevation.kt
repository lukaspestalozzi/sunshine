package sunshine.harness.cases.kinds

import java.util.concurrent.CancellationException
import kotlin.math.floor
import sunshine.core.ALTITUDE_ZOOM
import sunshine.core.DemTile
import sunshine.core.LatLon
import sunshine.core.Terrain
import sunshine.core.TileAnswer
import sunshine.core.TileKey
import sunshine.core.TileLoader
import sunshine.core.TileTerrain
import sunshine.core.altitude
import sunshine.core.decodeDem
import sunshine.core.globalPixel
import sunshine.core.tilesAt
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.CaseTileAnswer
import sunshine.harness.cases.ElevationAt
import sunshine.harness.cases.ElevationInput
import sunshine.harness.cases.ElevationResult

/**
 * The kind `elevation` (`spec/cases/README.md` 3.6): computes, with the app's own code of
 * `sunshine.core`, the elevation at each point at the input's DEM zoom by the app's bilinear
 * interpolation (`TileTerrain`, TERR-1 to TERR-3; at zoom 12 through `altitude`, as the app reads
 * an altitude), on `env.tiles` (pinned sets, sampled pixels, or the recorded 0 m tiles whose keys
 * give `tiles`) or on the synthetic tile of the input; the decoded heights of the samples (the
 * app's decoding, `decodeDem`, read at the sample's column and row); the weights of the
 * interpolation (`globalPixel`, whose coordinates the interpolation weighs by). Each point gets a
 * terrain of its own, so that its `tiles` are the tiles that its elevation asked for.
 * `KindChecks` derives the fields of `[expected]` from the result.
 */
fun elevationKind(input: ElevationInput, env: CaseEnv): ElevationResult {
    val synthetic = input.syntheticTile
    val points = input.points.map { p ->
        if (synthetic != null) {
            // README 3.6: one synthetic tile 0/0/0 of S × S px that covers the world, at zoom 0.
            require(input.zoom == 0) { "a synthetic tile covers the world at zoom 0, not ${input.zoom}" }
            val size = synthetic.sizePx
            val heights = DoubleArray(size * size) { synthetic.heightsM[it / size][it % size] }
            val world = TileKey(0, 0, 0)
            val tile = DemTile.ofHeights(world, heights, size)
            val terrain = TileTerrain(
                { keys, _ -> keys.associateWith { if (it == world) TileAnswer.Data(tile) else TileAnswer.Unavailable } },
                tileSizePx = size
            )
            at(terrain, p, input.zoom, env, size)
        } else {
            at(TileTerrain(caseLoader(env)), p, input.zoom, env, sunshine.core.DEM_TILE_PX)
        }
    }
    val samples = input.samples?.map { s ->
        val answer = env.tiles.load(listOf(s.tile), { key, data -> decodeDem(key, data.bytes, data.decoder) }, TileAnswer.NotPublished)
        when (val a = answer.getValue(s.tile)) {
            is TileAnswer.Data -> a.tile.height(s.column, s.row)
            else -> Double.NaN
        }
    }
    return ElevationResult(points, samples)
}

/** The elevation at [p] at [zoom] on [terrain], with the tiles it asked for and the interpolation's weights. */
private fun at(terrain: TileTerrain, p: LatLon, zoom: Int, env: CaseEnv, tileSizePx: Int): ElevationAt {
    val elevation = if (zoom == ALTITUDE_ZOOM && tileSizePx == sunshine.core.DEM_TILE_PX) {
        altitude(terrain, p, env.cancel)
    } else {
        heightAt(terrain, p, zoom, env, tileSizePx)
    }
    val (x, y) = globalPixel(p, zoom, tileSizePx).let { it[0] to it[1] }
    return ElevationAt(elevation, terrain.tilesRead(), x - floor(x), y - floor(y))
}

/** The height at [p] at a zoom other than the altitude's: its tiles prepared, then read (TERR-1, TERR-2). */
private fun heightAt(terrain: Terrain, p: LatLon, zoom: Int, env: CaseEnv, tileSizePx: Int): Double {
    val keys = tilesAt(p, zoom, tileSizePx)
    if (keys.isEmpty()) return Double.NaN
    terrain.prepare(keys, env.cancel)
    if (env.cancel.cancelled()) throw CancellationException("the case was cancelled")
    return terrain.height(p, zoom)
}

/**
 * The app's `TileLoader` over the tiles that the case serves (README 2.4): a tile's bytes decoded
 * by the app's own `decodeDem` (with the size and range checks of TERR-1), a recorded 404 as "not
 * published". A tile outside the case's sets fails the case (the runner's `TileOutsideSets`).
 */
internal fun caseLoader(env: CaseEnv): TileLoader = TileLoader { keys, _ ->
    env.tiles.load(keys, { key, data: CaseTileAnswer.Data -> decodeDem(key, data.bytes, data.decoder) }, TileAnswer.NotPublished)
}
