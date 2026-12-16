package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation
import sunshine.harness.cases.PointStateInput
import sunshine.harness.cases.PointStateResult

/**
 * The kind `point-state` (`spec/cases/README.md` 3.9): computes, with the app's own code of
 * `sunshine.core`, the state of LIGHT-1 (`pointState`) at each instant, with the computed sun, or
 * for each synthetic upper edge at the synthetic azimuth, against the position's horizon on
 * `env.ground` or `env.tiles`. `KindChecks` derives the fields of `[expected]` from the result.
 *
 * Package 19 writes the body. Until then the kind's cases fail with "no calculation for kind
 * point-state" (design D6.1): never skipped.
 */
fun pointStateKind(input: PointStateInput, env: CaseEnv): PointStateResult = throw NoCalculation(Kind.POINT_STATE)
