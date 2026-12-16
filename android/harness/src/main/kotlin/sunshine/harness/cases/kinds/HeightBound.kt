package sunshine.harness.cases.kinds

import sunshine.core.heightBound
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.HeightBoundInput
import sunshine.harness.cases.HeightBoundResult

/**
 * The kind `height-bound` (`spec/cases/README.md` 3.8): computes, with the app's own code of
 * `sunshine.core`, H of TERR-5 at each point (`heightBound`). `KindChecks` derives the fields of
 * `[expected]` from the result.
 */
fun heightBoundKind(input: HeightBoundInput, env: CaseEnv): HeightBoundResult = HeightBoundResult(input.points.map(::heightBound))
