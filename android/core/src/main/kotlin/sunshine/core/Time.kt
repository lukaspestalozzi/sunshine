package sunshine.core

import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime

// Days, steps and the clock's texts (CLOCK-1 to CLOCK-4, INFO-4, INFO-8; design D4.1), on
// java.time. The zone is always passed in: core reads no clock. Signatures by package 04; bodies
// by package 14. Texts are English and ignore the device's locale (PRIN-7, SPEC 0.2).

/** A calendar day in a zone: from its first instant [startMs] (included) to [endMs] (excluded), in ms. */
data class Day(val date: LocalDate, val zone: ZoneId, val startMs: Long, val endMs: Long)

/** One minute in ms. */
const val MINUTE_MS = 60_000L

/**
 * The day of a date in a zone (CLOCK-3): from 00:00 of the date up to 00:00 of the next date, on the
 * real timeline, so 24 hours, or 23 or 25 on a day with a clock change. Where a clock change skips
 * 00:00, the day starts at the first instant after the gap; where 00:00 occurs twice, at its first
 * occurrence (java.time's start of day does both).
 */
fun dayOf(date: LocalDate, zone: ZoneId): Day = Day(date, zone, startOfDayMs(date, zone), startOfDayMs(date.plusDays(1), zone))

/** The day that holds an instant in a zone: the day whose window of CLOCK-3 holds it. */
fun dayOf(instantMs: Long, zone: ZoneId): Day {
    val local = Instant.ofEpochMilli(instantMs).atZone(zone).toLocalDate()
    val day = dayOf(local, zone)
    // A clock that goes back across midnight shows the earlier date again after the next day began.
    return when {
        instantMs >= day.endMs -> dayOf(local.plusDays(1), zone)
        instantMs < day.startMs -> dayOf(local.minusDays(1), zone)
        else -> day
    }
}

private fun startOfDayMs(date: LocalDate, zone: ZoneId): Long = date.atStartOfDay(zone).toInstant().toEpochMilli()

/**
 * The instant that a wall-clock time of a date shows in a zone (CLOCK-2): a time that a clock
 * change skips moves forward by the gap; a time that occurs twice means its first occurrence.
 */
fun resolveWallClock(date: LocalDate, hour: Int, minute: Int, zone: ZoneId): Long =
    // ZonedDateTime.of takes the earlier offset of an overlap and moves a time in a gap forward by
    // the gap's length: CLOCK-2 exactly.
    ZonedDateTime.of(LocalDateTime.of(date, LocalTime.of(hour, minute)), zone).toInstant().toEpochMilli()

/** The step sizes of CLOCK-4, in minutes. */
val STEP_MINUTES = listOf(5, 10, 15, 20, 30)

/** The number of steps of [stepMinutes] in a day: one for every k · s shorter than the day (CLOCK-4). */
fun stepCount(day: Day, stepMinutes: Int): Int {
    require(stepMinutes > 0) { "a step of $stepMinutes min" }
    val length = day.endMs - day.startMs
    val step = stepMinutes * MINUTE_MS
    return ((length + step - 1) / step).toInt()
}

/** The starts of a day's steps of [stepMinutes], in order: the day's start plus k · s, for every k · s shorter than the day (CLOCK-4). */
fun steps(day: Day, stepMinutes: Int): LongArray {
    val step = stepMinutes * MINUTE_MS
    return LongArray(stepCount(day, stepMinutes)) { k -> day.startMs + k * step }
}

/**
 * The start of the step of the day that is nearest to the instant by real time (CLOCK-4): an
 * exact half goes to the later step, a time after the last step to the last step, and a time
 * before the day's start to the first step. A day without steps (a date that the zone skips)
 * gives its start.
 */
fun nearestStep(day: Day, stepMinutes: Int, instantMs: Long): Long {
    val step = stepMinutes * MINUTE_MS
    val count = stepCount(day, stepMinutes)
    // A date that the zone skips has a day without length and no step (CLOCK-3): its start stands for it.
    if (count == 0) return day.startMs
    val k = Math.floorDiv(instantMs - day.startMs + step / 2, step).coerceIn(0L, (count - 1).toLong())
    return day.startMs + k * step
}

/** An instant rounded to the nearest minute, an exact half up (SPEC 0.2: times shown to the minute). */
fun roundToMinute(instantMs: Long): Long = Math.floorDiv(instantMs + MINUTE_MS / 2, MINUTE_MS) * MINUTE_MS

/**
 * `HH:mm` of an instant in a zone, rounded to the nearest minute (SPEC 0.2), followed by a space and
 * its UTC offset ([utcOffsetLabel]) where that differs from the offset at [referenceMs], the
 * selected time (INFO-8, INFO-9): `07:12`, `07:12 UTC+2`. No reference: no offset.
 */
fun formatClock(instantMs: Long, zone: ZoneId, referenceMs: Long?): String {
    val shown = roundToMinute(instantMs)
    val local = Instant.ofEpochMilli(shown).atZone(zone)
    val text = "${two(local.hour)}:${two(local.minute)}"
    if (referenceMs == null) return text
    val offset = offsetSeconds(shown, zone)
    return if (offset == offsetSeconds(referenceMs, zone)) text else "$text ${utcOffsetLabel(shown, zone)}"
}

/**
 * The time chip's text (INFO-4): `HH:mm` of the selected time in the selected day's zone, followed
 * by its UTC offset on a day whose offset changes ([offsetChanges]): `12:00`, `12:00 UTC+2`.
 */
fun formatTimeChip(instantMs: Long, day: Day): String {
    val shown = roundToMinute(instantMs)
    val local = Instant.ofEpochMilli(shown).atZone(day.zone)
    val text = "${two(local.hour)}:${two(local.minute)}"
    return if (offsetChanges(day)) "$text ${utcOffsetLabel(shown, day.zone)}" else text
}

/**
 * The UTC offset of an instant as INFO-4 writes it: `UTC`, `UTC+1`, `UTC+5:30`, `UTC-5`; whole
 * hours without minutes, seconds of a historical offset left out.
 */
fun utcOffsetLabel(instantMs: Long, zone: ZoneId): String {
    val total = offsetSeconds(instantMs, zone)
    if (total == 0) return "UTC"
    val sign = if (total < 0) '-' else '+'
    val minutes = Math.abs(total) / 60
    val h = minutes / 60
    val m = minutes % 60
    return if (m == 0) "UTC$sign$h" else "UTC$sign$h:${two(m)}"
}

/** Whether the zone's offset changes during the day (INFO-4): a change after the day's first instant and before its end. */
fun offsetChanges(day: Day): Boolean {
    val next = day.zone.rules.nextTransition(Instant.ofEpochMilli(day.startMs)) ?: return false
    return next.instant.toEpochMilli() < day.endMs
}

/**
 * The date chip's text (INFO-4): `<Weekday> <d> <Mon>` with the full English weekday and the
 * three-letter English month, and the year only where it is not the year of [nowMs] in the day's
 * zone: `Sunday 21 Dec`, `Sunday 21 Dec 2025`.
 */
fun formatDateChip(day: Day, nowMs: Long): String = formatDateChip(day, yearAt(nowMs, day.zone))

/** The date chip's text (INFO-4), with the year only where it is not [currentYear]. */
fun formatDateChip(day: Day, currentYear: Int): String {
    val d = day.date
    val text = "${WEEKDAYS[d.dayOfWeek.value - 1]} ${d.dayOfMonth} ${MONTHS[d.monthValue - 1]}"
    return if (d.year == currentYear) text else "$text ${d.year}"
}

/** The year of the instant [nowMs] in [zone]. */
fun yearAt(nowMs: Long, zone: ZoneId): Int = Instant.ofEpochMilli(nowMs).atZone(zone).year

/** The first instant of the year after that of [nowMs] in [zone]: 1 January's 00:00, or the first instant after a gap there. */
fun nextYearStartMs(nowMs: Long, zone: ZoneId): Long =
    LocalDate.of(yearAt(nowMs, zone) + 1, 1, 1).atStartOfDay(zone).toInstant().toEpochMilli()

/** The English weekdays, Monday first (ISO order). */
val WEEKDAYS = listOf("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")

/** The three-letter English months. */
val MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

private fun offsetSeconds(instantMs: Long, zone: ZoneId): Int = zone.rules.getOffset(Instant.ofEpochMilli(instantMs)).totalSeconds

private fun two(n: Int): String = if (n < 10) "0$n" else n.toString()
