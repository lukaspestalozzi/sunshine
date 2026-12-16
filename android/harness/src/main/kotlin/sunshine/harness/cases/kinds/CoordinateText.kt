package sunshine.harness.cases.kinds

import sunshine.core.CoordFormat
import sunshine.core.formatCoords
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.CoordinateFormat
import sunshine.harness.cases.CoordinateTextInput
import sunshine.harness.cases.CoordinateTextResult

/**
 * The kind `coordinate-text` (`spec/cases/README.md` 3.14): computes, with the app's own code of
 * `sunshine.core`, the text of the position in the format (`formatCoords`, EARTH-5). The case names
 * the format by the setting's label; each label is one of the app's formats. `KindChecks` derives
 * the fields of `[expected]` from the result.
 */
fun coordinateTextKind(input: CoordinateTextInput, env: CaseEnv): CoordinateTextResult {
    val format = when (input.format) {
        CoordinateFormat.DECIMAL -> CoordFormat.DECIMAL
        CoordinateFormat.DMS -> CoordFormat.DMS
        CoordinateFormat.LV95 -> CoordFormat.LV95
    }
    return CoordinateTextResult(formatCoords(input.position, format))
}
