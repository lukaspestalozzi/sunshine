package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation
import sunshine.harness.cases.SunEventsInput
import sunshine.harness.cases.SunEventsResult

/**
 * The kind `sun-events` (`spec/cases/README.md` 3.2): computes, with the app's own code of
 * `sunshine.core`, the events of the selected day (`dayOf(date, zone)`, `sunEvents`), its day
 * length, and whether the sun is above or below the horizon all day where neither sunrise nor
 * sunset occurs (INFO-9). `KindChecks` derives the fields of `[expected]` from the result.
 *
 * Package 14 writes the body. Until then the kind's cases fail with "no calculation for kind
 * sun-events" (design D6.1): never skipped.
 */
fun sunEventsKind(input: SunEventsInput, env: CaseEnv): SunEventsResult = throw NoCalculation(Kind.SUN_EVENTS)
