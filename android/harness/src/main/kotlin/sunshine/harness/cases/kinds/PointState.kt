package sunshine.harness.cases.kinds

import sunshine.core.COMPUTED_SUN
import sunshine.core.HorizonOptions
import sunshine.core.SunEdge
import sunshine.core.Terrain
import sunshine.core.TileTerrain
import sunshine.core.azimuthsAround
import sunshine.core.edgeState
import sunshine.core.sunEdge
import sunshine.core.traceHorizon
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.PointStateInput
import sunshine.harness.cases.PointStateResult
import sunshine.harness.cases.PointSun

/**
 * The kind `point-state` (`spec/cases/README.md` 3.9): computes, with the app's own code of
 * `sunshine.core`, the state of LIGHT-1 (`edgeState`) at each instant with the computed sun
 * (`COMPUTED_SUN`, its upper edge by `sunEdge`), or for each synthetic upper edge at the synthetic
 * azimuth (`SunEdge`, README 2.6), against the position's horizon on `env.ground` or `env.tiles`.
 * The horizon is traced (`traceHorizon`, TERR-4, TERR-5) at the grid azimuths around the sun's
 * azimuths at which the upper edge is above 0° (`azimuthsAround`), which give the same state as the
 * whole horizon; when it is night at every instant (SKY-4) no terrain is read. `KindChecks` derives
 * the fields of `[expected]` from the result.
 */
fun pointStateKind(input: PointStateInput, env: CaseEnv): PointStateResult {
    val edges =
        when (val sun = input.sun) {
            is PointSun.AtInstants -> sun.instantsMs.map { sunEdge(COMPUTED_SUN.at(it, input.position)) }
            is PointSun.Synthetic -> sun.upperEdgesDeg.map { SunEdge(sun.azimuthDeg, it) }
        }
    val azimuths = edges.filterNot { it.night }.flatMap { azimuthsAround(it.azimuthDeg).toList() }.distinct()
    val horizon =
        if (azimuths.isEmpty()) {
            null
        } else {
            val ground = env.ground
            val terrain: Terrain = if (ground != null) SyntheticTerrain(ground) else TileTerrain(caseLoader(env))
            traceHorizon(terrain, input.position, HorizonOptions(azimuths.toIntArray()), env.cancel)
        }
    return PointStateResult(edges.map { edgeState(it, horizon) })
}
