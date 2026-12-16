package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.Kind
import sunshine.harness.cases.Lv95ToWgs84Input
import sunshine.harness.cases.Lv95ToWgs84Result
import sunshine.harness.cases.NoCalculation

/**
 * The kind `lv95-to-wgs84` (`spec/cases/README.md` 3.13): computes, with the app's own code of
 * `sunshine.core`, the WGS84 position of the LV95 coordinates (`lv95ToWgs84`, EARTH-5).
 * `KindChecks` derives the fields of `[expected]` from the result.
 *
 * Package 14 writes the body. Until then the kind's cases fail with "no calculation for kind
 * lv95-to-wgs84" (design D6.1): never skipped.
 */
fun lv95ToWgs84Kind(input: Lv95ToWgs84Input, env: CaseEnv): Lv95ToWgs84Result = throw NoCalculation(Kind.LV95_TO_WGS84)
