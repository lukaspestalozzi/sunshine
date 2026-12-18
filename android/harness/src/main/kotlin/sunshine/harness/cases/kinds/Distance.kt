package sunshine.harness.cases.kinds

import sunshine.core.distanceM
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.DistanceInput
import sunshine.harness.cases.DistanceResult

/**
 * The kind `distance` (`spec/cases/README.md` 3.16): computes, with the app's own code of
 * `sunshine.core`, the great-circle distance from `from` to each of `to` (`distanceM`, EARTH-6).
 * `KindChecks` derives the fields of `[expected]` from the result.
 */
fun distanceKind(input: DistanceInput, env: CaseEnv): DistanceResult = DistanceResult(input.to.map { distanceM(input.from, it) })
