package sunshine.harness.cases.kinds

import sunshine.core.dayOf
import sunshine.core.steps
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.DayStepsInput
import sunshine.harness.cases.DayStepsResult

/**
 * The kind `day-steps` (`spec/cases/README.md` 3.3): computes, with the app's own code of
 * `sunshine.core`, the selected day of CLOCK-3 (`dayOf`) and the number of its steps of CLOCK-4
 * (`steps`) for each step size of the input. `KindChecks` derives the fields of `[expected]` from
 * the result.
 */
fun dayStepsKind(input: DayStepsInput, env: CaseEnv): DayStepsResult {
    val day = dayOf(input.date, input.zone)
    return DayStepsResult(day.startMs, day.endMs, input.stepMinutes.map { steps(day, it).size })
}
