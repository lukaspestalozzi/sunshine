package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.DistanceInput
import sunshine.harness.cases.DistanceResult
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation

/**
 * The kind `distance` (`spec/cases/README.md` 3.16): computes, with the app's own code of
 * `sunshine.core`, the great-circle distance from `from` to each of `to` (`distanceM`, EARTH-6).
 * `KindChecks` derives the fields of `[expected]` from the result.
 *
 * Package 14 writes the body. Until then the kind's cases fail with "no calculation for kind
 * distance" (design D6.1): never skipped.
 */
fun distanceKind(input: DistanceInput, env: CaseEnv): DistanceResult = throw NoCalculation(Kind.DISTANCE)
