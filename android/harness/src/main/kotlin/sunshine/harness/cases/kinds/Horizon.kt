package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.HorizonInput
import sunshine.harness.cases.HorizonResult
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation

/**
 * The kind `horizon` (`spec/cases/README.md` 3.7): computes, with the app's own code of
 * `sunshine.core`, the observer's ground height and its horizon (`traceHorizon`, TERR-4, TERR-5) at
 * each azimuth (`lowerAt`, `upperAt`, `completeAt`), on `env.ground` (a `Terrain` whose heights are
 * the synthetic ones at every zoom, README 2.5) or on `env.tiles`. `KindChecks` derives the fields
 * of `[expected]` from the result.
 *
 * Package 15 writes the body. Until then the kind's cases fail with "no calculation for kind
 * horizon" (design D6.1): never skipped.
 */
fun horizonKind(input: HorizonInput, env: CaseEnv): HorizonResult = throw NoCalculation(Kind.HORIZON)
