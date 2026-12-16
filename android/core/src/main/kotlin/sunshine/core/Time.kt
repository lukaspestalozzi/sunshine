package sunshine.core

import java.time.LocalDate
import java.time.ZoneId

// Days, steps and the clock's texts (CLOCK-1 to CLOCK-4, INFO-4, INFO-8; design D4.1), on
// java.time. The zone is always passed in: core reads no clock. Signatures by package 04; package
// 14 writes the bodies.

/** A calendar day in a zone: from its first instant [startMs] (included) to [endMs] (excluded), in ms. */
data class Day(val date: LocalDate, val zone: ZoneId, val startMs: Long, val endMs: Long)

/** The day of a date in a zone (CLOCK-3). */
fun dayOf(date: LocalDate, zone: ZoneId): Day = TODO("package 14")

/** The day that holds an instant in a zone. */
fun dayOf(instantMs: Long, zone: ZoneId): Day = TODO("package 14")

/** The instant that a wall-clock time of a date shows in a zone; a skipped or repeated time as CLOCK-2 says. */
fun resolveWallClock(date: LocalDate, hour: Int, minute: Int, zone: ZoneId): Long = TODO("package 14")

/** The starts of a day's steps of [stepMinutes], in order (CLOCK-4). */
fun steps(day: Day, stepMinutes: Int): LongArray = TODO("package 14")

/** The start of the step of the day that holds the instant, or the nearest one (CLOCK-4). */
fun nearestStep(day: Day, stepMinutes: Int, instantMs: Long): Long = TODO("package 14")

/** `HH:mm` of an instant in a zone, with its UTC offset where it differs from the reference's (INFO-8, INFO-9). */
fun formatClock(instantMs: Long, zone: ZoneId, referenceMs: Long?): String = TODO("package 14")

/** The UTC offset of an instant as INFO-4 writes it: `UTC`, `UTC+1`, `UTC+5:30`, `UTC-5`. */
fun utcOffsetLabel(instantMs: Long, zone: ZoneId): String = TODO("package 14")

/** Whether the zone's offset changes during the day (INFO-4). */
fun offsetChanges(day: Day): Boolean = TODO("package 14")

/** The date chip's text (INFO-4): `Sunday 21 Dec`, with the year where it is not the year of [nowMs]. */
fun formatDateChip(day: Day, nowMs: Long): String = TODO("package 14")
