package sunshine.harness.cases.kinds

import sunshine.core.COMPUTED_SUN
import sunshine.core.HorizonOptions
import sunshine.core.Terrain
import sunshine.core.TileTerrain
import sunshine.core.dayOf
import sunshine.core.horizonOf
import sunshine.core.sunPeriods
import sunshine.core.traceHorizon
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.Period
import sunshine.harness.cases.SunPeriodsInput
import sunshine.harness.cases.SunPeriodsResult

/**
 * The kind `sun-periods` (`spec/cases/README.md` 3.4): computes, with the app's own code of
 * `sunshine.core`, the sun periods of LIGHT-2 (`sunPeriods`) of the day `dayOf(date, zone)` with the
 * computed sun (`COMPUTED_SUN`, SKY-1) and the position's horizon: with `horizonDeg`, the complete
 * stated horizon of that angle (`horizonOf`), which reads no terrain; otherwise the whole horizon
 * traced (`traceHorizon`, TERR-4, TERR-5) on `env.ground` or `env.tiles`. Each period is given from
 * its start to its end. `KindChecks` derives the fields of `[expected]` from the result.
 */
fun sunPeriodsKind(input: SunPeriodsInput, env: CaseEnv): SunPeriodsResult {
    val day = dayOf(input.date, input.zone)
    val horizon =
        if (input.horizonDeg != null) {
            horizonOf(listOf(0.0 to input.horizonDeg))
        } else {
            val ground = env.ground
            val terrain: Terrain = if (ground != null) SyntheticTerrain(ground) else TileTerrain(caseLoader(env))
            traceHorizon(terrain, input.position, HorizonOptions(), env.cancel)
        }
    val periods = sunPeriods(day, input.position, horizon, COMPUTED_SUN).list
    return SunPeriodsResult(periods?.map { Period(it.first, it.last) })
}
