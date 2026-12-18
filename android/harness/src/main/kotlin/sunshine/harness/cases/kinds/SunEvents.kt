package sunshine.harness.cases.kinds

import sunshine.core.SunAllDay
import sunshine.core.dayOf
import sunshine.core.sunEvents
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.SunEventsInput
import sunshine.harness.cases.SunEventsResult
import sunshine.harness.cases.WholeDay

/**
 * The kind `sun-events` (`spec/cases/README.md` 3.2): computes, with the app's own code of
 * `sunshine.core`, the events of the selected day (`dayOf(date, zone)`, `sunEvents`), its day
 * length, and whether the sun is above or below the horizon all day where neither sunrise nor
 * sunset occurs (INFO-9, `SunEvents.allDay`). `KindChecks` derives the fields of `[expected]` from
 * the result.
 */
fun sunEventsKind(input: SunEventsInput, env: CaseEnv): SunEventsResult {
    val events = sunEvents(dayOf(input.date, input.zone), input.position)
    return SunEventsResult(
        civilDawnMs = events.civilDawnMs,
        sunriseMs = events.sunriseMs,
        sunsetMs = events.sunsetMs,
        civilDuskMs = events.civilDuskMs,
        dayLengthMs = events.dayLengthMs,
        wholeDay = when (events.allDay) {
            SunAllDay.ABOVE -> WholeDay.ABOVE
            SunAllDay.BELOW -> WholeDay.BELOW
            null -> WholeDay.NEITHER
        }
    )
}
