package sunshine.harness.cases.kinds

import sunshine.core.inLv95Area
import sunshine.core.wgs84ToLv95
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.Lv95At
import sunshine.harness.cases.Wgs84ToLv95Input
import sunshine.harness.cases.Wgs84ToLv95Result

/**
 * The kind `wgs84-to-lv95` (`spec/cases/README.md` 3.12): computes, with the app's own code of
 * `sunshine.core`, LV95 east and north of each point by swisstopo's approximate formulas
 * (`wgs84ToLv95`) and whether it lies in the area of use (`inLv95Area`, EARTH-5). `KindChecks`
 * derives the fields of `[expected]` from the result.
 */
fun wgs84ToLv95Kind(input: Wgs84ToLv95Input, env: CaseEnv): Wgs84ToLv95Result = Wgs84ToLv95Result(
    input.points.map { p ->
        val (east, north) = wgs84ToLv95(p)
        Lv95At(east, north, inLv95Area(p))
    }
)
