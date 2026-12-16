package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation
import sunshine.harness.cases.Wgs84ToLv95Input
import sunshine.harness.cases.Wgs84ToLv95Result

/**
 * The kind `wgs84-to-lv95` (`spec/cases/README.md` 3.12): computes, with the app's own code of
 * `sunshine.core`, LV95 east and north of each point by swisstopo's approximate formulas
 * (`wgs84ToLv95`) and whether it lies in the area of use (`inLv95Area`, EARTH-5). `KindChecks`
 * derives the fields of `[expected]` from the result.
 *
 * Package 14 writes the body. Until then the kind's cases fail with "no calculation for kind
 * wgs84-to-lv95" (design D6.1): never skipped.
 */
fun wgs84ToLv95Kind(input: Wgs84ToLv95Input, env: CaseEnv): Wgs84ToLv95Result = throw NoCalculation(Kind.WGS84_TO_LV95)
