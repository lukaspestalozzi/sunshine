package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.CoordinateTextInput
import sunshine.harness.cases.CoordinateTextResult
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation

/**
 * The kind `coordinate-text` (`spec/cases/README.md` 3.14): computes, with the app's own code of
 * `sunshine.core`, the text of the position in the format (`formatCoords`, EARTH-5). `KindChecks`
 * derives the fields of `[expected]` from the result.
 *
 * Package 14 writes the body. Until then the kind's cases fail with "no calculation for kind
 * coordinate-text" (design D6.1): never skipped.
 */
fun coordinateTextKind(input: CoordinateTextInput, env: CaseEnv): CoordinateTextResult = throw NoCalculation(Kind.COORDINATE_TEXT)
