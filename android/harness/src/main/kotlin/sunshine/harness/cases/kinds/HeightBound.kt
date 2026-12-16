package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.HeightBoundInput
import sunshine.harness.cases.HeightBoundResult
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation

/**
 * The kind `height-bound` (`spec/cases/README.md` 3.8): computes, with the app's own code of
 * `sunshine.core`, H of TERR-5 at each point (`heightBound`). `KindChecks` derives the fields of
 * `[expected]` from the result.
 *
 * Package 15 writes the body. Until then the kind's cases fail with "no calculation for kind
 * height-bound" (design D6.1): never skipped.
 */
fun heightBoundKind(input: HeightBoundInput, env: CaseEnv): HeightBoundResult = throw NoCalculation(Kind.HEIGHT_BOUND)
