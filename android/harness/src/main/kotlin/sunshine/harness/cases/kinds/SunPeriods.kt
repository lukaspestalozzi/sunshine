package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation
import sunshine.harness.cases.SunPeriodsInput
import sunshine.harness.cases.SunPeriodsResult

/**
 * The kind `sun-periods` (`spec/cases/README.md` 3.4): computes, with the app's own code of
 * `sunshine.core`, the sun periods of LIGHT-2 (`sunPeriods`) with the computed sun (`SunModel` of
 * `sunPosition`) and the position's horizon: traced on `env.tiles` (TERR-4, TERR-5) or, with
 * `horizonDeg`, the complete synthetic horizon of that angle (`horizonOf`), which reads no terrain.
 * `KindChecks` derives the fields of `[expected]` from the result.
 *
 * Package 19 writes the body. Until then the kind's cases fail with "no calculation for kind
 * sun-periods" (design D6.1): never skipped.
 */
fun sunPeriodsKind(input: SunPeriodsInput, env: CaseEnv): SunPeriodsResult = throw NoCalculation(Kind.SUN_PERIODS)
