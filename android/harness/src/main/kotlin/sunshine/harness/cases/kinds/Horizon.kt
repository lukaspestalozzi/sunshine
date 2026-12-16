package sunshine.harness.cases.kinds

import kotlin.math.PI
import kotlin.math.atan
import kotlin.math.floor
import kotlin.math.sinh
import sunshine.core.AZIMUTHS
import sunshine.core.AZIMUTH_STEP_DEG
import sunshine.core.Cancel
import sunshine.core.HorizonOptions
import sunshine.core.LatLon
import sunshine.core.Terrain
import sunshine.core.TileKey
import sunshine.core.TileTerrain
import sunshine.core.traceHorizon
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.HorizonAt
import sunshine.harness.cases.HorizonInput
import sunshine.harness.cases.HorizonResult
import sunshine.harness.cases.SyntheticGround

/**
 * The kind `horizon` (`spec/cases/README.md` 3.7): computes, with the app's own code of
 * `sunshine.core`, the observer's ground height and its horizon (`traceHorizon`, TERR-4, TERR-5) at
 * each azimuth (`lowerAt`, `upperAt`, `completeAt`), on `env.ground` (a `Terrain` whose heights are
 * the synthetic ones at every zoom, README 2.5) or on `env.tiles`. The trace computes the grid
 * azimuths around the case's azimuths, between which TERR-4 and TERR-5 interpolate (each grid
 * azimuth is a ray of its own, the same in a whole horizon), and only h_eye when the case asks for
 * no azimuth. `KindChecks` derives the fields of `[expected]` from the result.
 */
fun horizonKind(input: HorizonInput, env: CaseEnv): HorizonResult {
    val ground = env.ground
    val terrain: Terrain = if (ground != null) SyntheticTerrain(ground) else TileTerrain(caseLoader(env))
    val azimuths = input.azimuthsDeg
    val grid = azimuths.orEmpty().flatMap(::gridAround).distinct().toIntArray()
    val horizon = traceHorizon(terrain, input.observer, HorizonOptions(grid), env.cancel)
        ?: return HorizonResult(Double.NaN, null)
    return HorizonResult(horizon.eyeM, azimuths?.map { HorizonAt(horizon.lowerAt(it), horizon.upperAt(it), horizon.completeAt(it)) })
}

/** The grid azimuths (by index) whose values an azimuth takes: itself on the grid, else the two around it (TERR-4). */
private fun gridAround(azimuthDeg: Double): List<Int> {
    val steps = azimuthDeg.mod(360.0) / AZIMUTH_STEP_DEG
    val index = floor(steps).toInt().mod(AZIMUTHS)
    return if (steps == floor(steps)) listOf(index) else listOf(index, (index + 1) % AZIMUTHS)
}

/**
 * A case's synthetic terrain as the app's `Terrain` (README 2.5, QA-4): at every DEM zoom the
 * height at a position is the synthetic one, in place of the interpolation of tiles; it holds no
 * tile and reads none. A global pixel of TERR-1 is turned back into its position (the inverse of
 * TERR-1's formula), whose height the synthetic terrain gives.
 */
internal class SyntheticTerrain(private val ground: SyntheticGround) : Terrain {
    override fun prepare(keys: Collection<TileKey>, cancel: Cancel) = Unit

    override fun height(p: LatLon, demZoom: Int): Double = ground.heightAt(p)

    override fun heightAtPixel(x: Double, y: Double, demZoom: Int): Double {
        val n = 512.0 * (1 shl demZoom)
        if (!(y >= -0.5 && y <= n - 0.5) || x.isNaN()) return Double.NaN
        val lon = ((x + 0.5) / n * 360.0).mod(360.0) - 180.0
        val lat = Math.toDegrees(atan(sinh(PI * (1.0 - 2.0 * (y + 0.5) / n))))
        return ground.heightAt(LatLon(lat, lon))
    }

    override fun tilesRead(): Set<TileKey> = emptySet()
}
