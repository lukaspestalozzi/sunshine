package sunshine.harness.cases.kinds

import sunshine.core.metresPerPt
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.MapScaleInput
import sunshine.harness.cases.MapScaleResult

/**
 * The kind `map-scale` (`spec/cases/README.md` 3.11): computes, with the app's own code of
 * `sunshine.core`, the metres per pt at the centre's latitude and the map zoom (`metresPerPt`,
 * EARTH-4). `KindChecks` derives the fields of `[expected]` from the result.
 */
fun mapScaleKind(input: MapScaleInput, env: CaseEnv): MapScaleResult = MapScaleResult(metresPerPt(input.centre.lat, input.zoom))
