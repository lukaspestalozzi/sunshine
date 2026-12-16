package sunshine.harness.cases

import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

/**
 * The dates, times and zones of a case (`spec/cases/README.md` 2.3), read with java.time and never
 * with the app's code, so that a fault of the app's time code cannot hide in the reading.
 *
 * A time is `HH:MM` or `HH:MM:SS` on the case's date in its zone, optionally followed by a space and
 * the UTC offset as INFO-4 writes it (`UTC`, `UTC+1`, `UTC+5:30`, `UTC-5`). With an offset it names
 * the instant at which the zone's clock shows that time at that offset; without one the time must
 * occur exactly once on that date. `24:00` names the end of the selected day, the next midnight
 * (CLOCK-3). Anything else makes the case malformed ([Malformed]).
 */
object CaseTime {
    private val TIME = Regex("""^(\d{2}):(\d{2})(?::(\d{2}))?(?: (UTC(?:([+-])(\d{1,2})(?::(\d{2}))?)?))?$""")
    private val DATE = Regex("""^\d{4}-\d{2}-\d{2}$""")

    /** The zone of an IANA id; [Malformed] for an unknown one. */
    fun zone(id: String): ZoneId {
        if (!id.contains('/') && id != "UTC") throw Malformed("the zone \"$id\" is no IANA time zone id")
        return try {
            ZoneId.of(id)
        } catch (e: Exception) {
            throw Malformed("the zone \"$id\" is no IANA time zone id")
        }
    }

    /** A date `YYYY-MM-DD`; [Malformed] otherwise. */
    fun date(text: String): LocalDate {
        if (!DATE.matches(text)) throw Malformed("the date \"$text\" is not written YYYY-MM-DD")
        return try {
            LocalDate.parse(text)
        } catch (e: Exception) {
            throw Malformed("the date \"$text\" is no date of the calendar")
        }
    }

    /** The first instant of the selected day of [date] in [zone] (CLOCK-3), in ms. */
    fun dayStart(date: LocalDate, zone: ZoneId): Long = date.atStartOfDay(zone).toInstant().toEpochMilli()

    /** The end of the selected day: the start of the next one (CLOCK-3), in ms. */
    fun dayEnd(date: LocalDate, zone: ZoneId): Long = dayStart(date.plusDays(1), zone)

    /** The instant, in ms, of a time of README 2.3 on [date] in [zone]; [Malformed] when it names none or two. */
    fun instant(text: String, date: LocalDate, zone: ZoneId): Long {
        val m = TIME.matchEntire(text) ?: throw Malformed("the time \"$text\" is not written HH:MM or HH:MM:SS with an optional UTC offset")
        val hour = m.groupValues[1].toInt()
        val minute = m.groupValues[2].toInt()
        val second = m.groupValues[3].ifEmpty { "0" }.toInt()
        val offset = if (m.groupValues[4].isEmpty()) null else offset(text, m)
        if (minute > 59 || second > 59) throw Malformed("the time \"$text\" has no such minute or second")
        if (hour == 24) {
            if (minute != 0 || second != 0) throw Malformed("the time \"$text\" does not exist: only 24:00 names the end of the day")
            val end = dayEnd(date, zone)
            if (offset != null && zone.rules.getOffset(Instant.ofEpochMilli(end)) != offset) {
                throw Malformed("the time \"$text\": the zone ${zone.id} is not at that offset at the end of $date")
            }
            return end
        }
        if (hour > 23) throw Malformed("the time \"$text\" has no such hour")
        val local = LocalDateTime.of(date, LocalTime.of(hour, minute, second))
        val valid = zone.rules.getValidOffsets(local)
        if (offset == null) {
            return when (valid.size) {
                1 -> local.atOffset(valid[0]).toInstant().toEpochMilli()
                0 -> throw Malformed("the time \"$text\" does not exist on $date in ${zone.id} (a clock change skips it)")
                else -> throw Malformed("the time \"$text\" occurs twice on $date in ${zone.id}: it needs its UTC offset")
            }
        }
        if (offset !in valid) throw Malformed("the time \"$text\": ${zone.id} does not show this time at this offset on $date")
        return local.atOffset(offset).toInstant().toEpochMilli()
    }

    private fun offset(text: String, m: MatchResult): ZoneOffset {
        if (m.groupValues[5].isEmpty()) return ZoneOffset.UTC
        val h = m.groupValues[6].toInt()
        val min = m.groupValues[7].ifEmpty { "0" }.toInt()
        if (h > 18 || min > 59) throw Malformed("the offset of \"$text\" does not exist")
        val sign = if (m.groupValues[5] == "-") -1 else 1
        return ZoneOffset.ofTotalSeconds(sign * (h * 3600 + min * 60))
    }

    /**
     * An instant as a time of README 2.3, for the report: `HH:MM:SS UTC+1` on [date], with the date in
     * front when it lies on another one; the end of the day reads as `24:00:00`.
     */
    fun format(instantMs: Long, date: LocalDate, zone: ZoneId): String {
        if (instantMs == dayEnd(date, zone) && instantMs != dayStart(date, zone)) {
            return "24:00:00 ${offsetLabel(zone.rules.getOffset(Instant.ofEpochMilli(instantMs)))}"
        }
        val at = Instant.ofEpochMilli(instantMs).atZone(zone)
        val millis = instantMs.mod(1000L)
        val time =
            at.format(DateTimeFormatter.ofPattern("HH:mm:ss", java.util.Locale.ROOT)) +
                if (millis != 0L) ".%03d".format(java.util.Locale.ROOT, millis) else ""
        val text = "$time ${offsetLabel(at.offset)}"
        return if (at.toLocalDate() == date) text else "${at.toLocalDate()} $text"
    }

    /** An offset as INFO-4 writes it: `UTC`, `UTC+1`, `UTC+5:30`, `UTC-5`. */
    fun offsetLabel(offset: ZoneOffset): String {
        val total = offset.totalSeconds
        if (total == 0) return "UTC"
        val sign = if (total < 0) "-" else "+"
        val abs = kotlin.math.abs(total)
        val h = abs / 3600
        val m = abs % 3600 / 60
        return if (m == 0) "UTC$sign$h" else "UTC$sign$h:%02d".format(java.util.Locale.ROOT, m)
    }
}
