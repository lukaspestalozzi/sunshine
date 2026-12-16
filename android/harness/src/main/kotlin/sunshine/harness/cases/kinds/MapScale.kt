package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.Kind
import sunshine.harness.cases.MapScaleInput
import sunshine.harness.cases.MapScaleResult
import sunshine.harness.cases.NoCalculation

/**
 * The kind `map-scale` (`spec/cases/README.md` 3.11): computes, with the app's own code of
 * `sunshine.core`, the metres per pt at the centre's latitude and the map zoom (`metresPerPt`,
 * EARTH-4). `KindChecks` derives the fields of `[expected]` from the result.
 *
 * Package 14 writes the body. Until then the kind's cases fail with "no calculation for kind
 * map-scale" (design D6.1): never skipped.
 */
fun mapScaleKind(input: MapScaleInput, env: CaseEnv): MapScaleResult = throw NoCalculation(Kind.MAP_SCALE)
