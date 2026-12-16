package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.DayStepsInput
import sunshine.harness.cases.DayStepsResult
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation

/**
 * The kind `day-steps` (`spec/cases/README.md` 3.3): computes, with the app's own code of
 * `sunshine.core`, the selected day of CLOCK-3 (`dayOf`) and the number of its steps of CLOCK-4
 * (`steps`) for each step size of the input. `KindChecks` derives the fields of `[expected]` from
 * the result.
 *
 * Package 14 writes the body. Until then the kind's cases fail with "no calculation for kind
 * day-steps" (design D6.1): never skipped.
 */
fun dayStepsKind(input: DayStepsInput, env: CaseEnv): DayStepsResult = throw NoCalculation(Kind.DAY_STEPS)
