package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation
import sunshine.harness.cases.SunPositionInput
import sunshine.harness.cases.SunPositionResult

/**
 * The kind `sun-position` (`spec/cases/README.md` 3.1): computes, with the app's own code of
 * `sunshine.core`, the sun position of SKY-1 at the input's instant and position (`sunPosition`),
 * its apparent elevation (SKY-2, `apparentElevation`), and whether the geometric centre is at or
 * above SKY-3's −0.833°, by the app's own threshold. `KindChecks` derives the fields of
 * `[expected]` from the result.
 *
 * Package 14 writes the body. Until then the kind's cases fail with "no calculation for kind
 * sun-position" (design D6.1): never skipped.
 */
fun sunPositionKind(input: SunPositionInput, env: CaseEnv): SunPositionResult = throw NoCalculation(Kind.SUN_POSITION)
