package sunshine.core

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TimeTest {
    private val zurich = ZoneId.of("Europe/Zurich")
    private val hour = 3_600_000L

    private fun at(text: String): Long = ZonedDateTime.parse(text).toInstant().toEpochMilli()

    private fun day(date: String, zone: ZoneId = zurich) = dayOf(LocalDate.parse(date), zone)

    @Test
    fun daysAre24Or23Or25HoursOnTheRealTimeline() {
        // CLOCK-3 and ref-22.
        assertEquals(24 * hour, day("2025-12-21").let { it.endMs - it.startMs })
        assertEquals(23 * hour, day("2025-03-30").let { it.endMs - it.startMs })
        assertEquals(25 * hour, day("2025-10-26").let { it.endMs - it.startMs })
        assertEquals(at("2025-12-21T00:00+01:00"), day("2025-12-21").startMs)
        assertEquals(at("2025-12-22T00:00+01:00"), day("2025-12-21").endMs)
    }

    @Test
    fun aDayWhoseMidnightIsSkippedStartsAfterTheGap() {
        // CLOCK-3: Santiago skipped 00:00 on 2024-09-08; the day starts at 01:00 −03.
        val santiago = ZoneId.of("America/Santiago")
        val d = day("2024-09-08", santiago)
        assertEquals(at("2024-09-08T01:00-03:00"), d.startMs)
        assertEquals(23 * hour, d.endMs - d.startMs)
        assertFalse(offsetChanges(d))
    }

    @Test
    fun aDateThatTheZoneSkipsIsADayWithoutLength() {
        // The date line moved: Apia had no 2011-12-30. CLOCK-3 gives an empty window.
        val apia = ZoneId.of("Pacific/Apia")
        val d = day("2011-12-30", apia)
        assertEquals(d.startMs, d.endMs)
        assertEquals(0, steps(d, 5).size)
        assertEquals(d.startMs, nearestStep(d, 5, d.startMs + hour))
        // The day after is whole.
        assertEquals(24 * hour, day("2011-12-31", apia).let { it.endMs - it.startMs })
    }

    @Test
    fun theDayOfAnInstantHoldsIt() {
        assertEquals(LocalDate.parse("2025-12-21"), dayOf(at("2025-12-21T23:59:59+01:00"), zurich).date)
        assertEquals(LocalDate.parse("2025-12-22"), dayOf(at("2025-12-22T00:00+01:00"), zurich).date)
        // The repeated hour belongs to the day of the clock change.
        val repeated = at("2025-10-26T02:30+01:00")
        val d = dayOf(repeated, zurich)
        assertEquals(LocalDate.parse("2025-10-26"), d.date)
        assertTrue(repeated >= d.startMs && repeated < d.endMs)
        // Tokyo's day is a day of its own zone, not of UTC (CLOCK-1, ref-14).
        val tokyo = ZoneId.of("Asia/Tokyo")
        assertEquals(LocalDate.parse("2025-06-21"), dayOf(at("2025-06-20T15:00Z"), tokyo).date)
    }

    @Test
    fun skippedTimesMoveForwardAndRepeatedTimesTakeTheFirst() {
        // CLOCK-2.
        assertEquals(at("2025-03-30T03:30+02:00"), resolveWallClock(LocalDate.parse("2025-03-30"), 2, 30, zurich))
        assertEquals(at("2025-10-26T02:30+02:00"), resolveWallClock(LocalDate.parse("2025-10-26"), 2, 30, zurich))
        assertEquals(at("2025-12-21T08:05+01:00"), resolveWallClock(LocalDate.parse("2025-12-21"), 8, 5, zurich))
        assertEquals(at("2024-09-08T01:00-03:00"), resolveWallClock(LocalDate.parse("2024-09-08"), 0, 0, ZoneId.of("America/Santiago")))
    }

    @Test
    fun stepCountsFollowTheDayLength() {
        // CLOCK-4 and ref-22.
        val counts = { d: Day -> STEP_MINUTES.map { steps(d, it).size } }
        assertEquals(listOf(288, 144, 96, 72, 48), counts(day("2025-12-21")))
        assertEquals(listOf(276, 138, 92, 69, 46), counts(day("2025-03-30")))
        assertEquals(listOf(300, 150, 100, 75, 50), counts(day("2025-10-26")))
        // A clock change of 30 min: Lord Howe's 24.5-hour day; 1470 / 20 = 73.5 gives 74 steps.
        val lordHowe = day("2025-04-06", ZoneId.of("Australia/Lord_Howe"))
        assertEquals(24 * hour + hour / 2, lordHowe.endMs - lordHowe.startMs)
        assertEquals(listOf(294, 147, 98, 74, 49), counts(lordHowe))
        assertEquals(lordHowe.startMs + 73 * 20 * MINUTE_MS, steps(lordHowe, 20).last())
    }

    @Test
    fun stepsArePlacedByRealTime() {
        val d = day("2025-03-30")
        val s = steps(d, 30)
        assertEquals(d.startMs, s[0])
        assertEquals(d.startMs + 30 * MINUTE_MS, s[1])
        // After the gap the steps lie at wall-clock 03:00, 03:30, … (real time keeps going).
        assertEquals(at("2025-03-30T03:00+02:00"), s[4])
        assertArrayEquals(LongArray(46) { d.startMs + it * 30 * MINUTE_MS }, s)
    }

    @Test
    fun aTimeRoundsToTheNearestStep() {
        // CLOCK-4: nearest by real time, an exact half to the later step, after the last to the last.
        val d = day("2025-12-21")
        val s = 10 * MINUTE_MS
        assertEquals(d.startMs, nearestStep(d, 10, d.startMs + s / 2 - 1))
        assertEquals(d.startMs + s, nearestStep(d, 10, d.startMs + s / 2))
        assertEquals(d.startMs + 6 * s, nearestStep(d, 10, d.startMs + 6 * s + 4 * MINUTE_MS))
        val last = steps(d, 10).last()
        assertEquals(last, nearestStep(d, 10, d.endMs - 1))
        assertEquals(last, nearestStep(d, 10, last + 5 * MINUTE_MS))
        assertEquals(d.startMs, nearestStep(d, 10, d.startMs - hour))
        // On the 25-hour day the repeated hour has steps of its own.
        val back = day("2025-10-26")
        val repeated = at("2025-10-26T02:07+01:00")
        assertEquals(at("2025-10-26T02:05+01:00"), nearestStep(back, 5, repeated))
    }

    @Test
    fun clockTextsRoundToTheMinuteAndCarryADifferentOffset() {
        // SPEC 0.2, INFO-8, INFO-9.
        val noon = at("2025-03-30T12:00+02:00")
        assertEquals("07:12", formatClock(at("2025-03-30T07:12:29+02:00"), zurich, noon))
        assertEquals("07:13", formatClock(at("2025-03-30T07:12:30+02:00"), zurich, noon))
        assertEquals("07:12 UTC+2", formatClock(at("2025-03-30T07:12:00+02:00"), zurich, at("2025-03-30T01:00+01:00")))
        assertEquals("01:00 UTC+1", formatClock(at("2025-03-30T01:00+01:00"), zurich, noon))
        assertEquals("01:00", formatClock(at("2025-03-30T01:00+01:00"), zurich, null))
        // A period that runs to the end of the day ends at 00:00.
        assertEquals("00:00", formatClock(day("2025-12-21").endMs, zurich, at("2025-12-21T12:00+01:00")))
        // New York on its clock-change day (INFO-8's scenario): 00:56 UTC-5 against noon at UTC-4.
        val ny = ZoneId.of("America/New_York")
        assertEquals("00:56 UTC-5", formatClock(at("2025-03-09T00:56-05:00"), ny, at("2025-03-09T12:00-04:00")))
        assertEquals("13:23", formatClock(at("2025-03-09T13:23-04:00"), ny, at("2025-03-09T12:00-04:00")))
    }

    @Test
    fun offsetLabelsAsInfo4WritesThem() {
        assertEquals("UTC", utcOffsetLabel(at("2025-01-15T12:00Z"), ZoneId.of("Europe/London")))
        assertEquals("UTC+1", utcOffsetLabel(at("2025-01-15T12:00Z"), zurich))
        assertEquals("UTC+2", utcOffsetLabel(at("2025-07-15T12:00Z"), zurich))
        assertEquals("UTC+5:30", utcOffsetLabel(at("2025-01-15T12:00Z"), ZoneId.of("Asia/Kolkata")))
        assertEquals("UTC+5:45", utcOffsetLabel(at("2025-01-15T12:00Z"), ZoneId.of("Asia/Kathmandu")))
        assertEquals("UTC-5", utcOffsetLabel(at("2025-01-15T12:00Z"), ZoneId.of("America/New_York")))
        assertEquals("UTC-3:30", utcOffsetLabel(at("2025-01-15T12:00Z"), ZoneId.of("America/St_Johns")))
        assertEquals("UTC+14", utcOffsetLabel(at("2025-01-15T12:00Z"), ZoneId.of("Pacific/Kiritimati")))
    }

    @Test
    fun theTimeChipCarriesTheOffsetOnADayWhoseOffsetChanges() {
        // INFO-4's scenarios.
        assertEquals("08:05", formatTimeChip(at("2025-12-21T08:05+01:00"), day("2025-12-21")))
        assertEquals("12:00 UTC+2", formatTimeChip(at("2025-03-30T12:00+02:00"), day("2025-03-30")))
        assertEquals("01:30 UTC+1", formatTimeChip(at("2025-03-30T01:30+01:00"), day("2025-03-30")))
        assertEquals("12:00", formatTimeChip(at("2025-03-31T12:00+02:00"), day("2025-03-31")))
        val london = ZoneId.of("Europe/London")
        assertEquals("00:30 UTC", formatTimeChip(at("2025-03-30T00:30Z"), day("2025-03-30", london)))
        val colombo = ZoneId.of("Asia/Colombo")
        assertEquals("12:00 UTC+5:30", formatTimeChip(at("2006-04-15T12:00+05:30"), day("2006-04-15", colombo)))
        val ny = ZoneId.of("America/New_York")
        assertEquals("12:00 UTC-4", formatTimeChip(at("2025-03-09T12:00-04:00"), day("2025-03-09", ny)))
        // The repeated hour: its two occurrences differ by their offsets.
        assertEquals("02:30 UTC+2", formatTimeChip(at("2025-10-26T02:30+02:00"), day("2025-10-26")))
        assertEquals("02:30 UTC+1", formatTimeChip(at("2025-10-26T02:30+01:00"), day("2025-10-26")))
    }

    @Test
    fun offsetChangesOnlyWithinTheDay() {
        assertTrue(offsetChanges(day("2025-03-30")))
        assertTrue(offsetChanges(day("2025-10-26")))
        assertFalse(offsetChanges(day("2025-03-29")))
        assertFalse(offsetChanges(day("2025-03-31")))
        assertFalse(offsetChanges(day("2025-06-21", ZoneId.of("Asia/Tokyo"))))
        assertFalse(offsetChanges(day("2025-06-21", ZoneId.of("UTC"))))
    }

    @Test
    fun theDateChipNamesTheYearOnlyWhenItIsNotTheCurrentOne() {
        // INFO-4.
        val now2025 = at("2025-12-21T08:05+01:00")
        assertEquals("Sunday 21 Dec", formatDateChip(day("2025-12-21"), now2025))
        assertEquals("Sunday 21 Dec 2025", formatDateChip(day("2025-12-21"), at("2026-01-01T00:00+01:00")))
        assertEquals("Tuesday 9 Sep", formatDateChip(day("2025-09-09"), now2025))
        assertEquals("Friday 10 Oct", formatDateChip(day("2025-10-10"), now2025))
        assertEquals("Thursday 13 Nov", formatDateChip(day("2025-11-13"), now2025))
        assertEquals("Friday 1 Jan 2100", formatDateChip(day("2100-01-01"), now2025))
        val colombo = ZoneId.of("Asia/Colombo")
        assertEquals("Saturday 15 Apr", formatDateChip(day("2006-04-15", colombo), at("2006-04-15T12:00+05:30")))
        // The current year is that of the device's zone: New Year's Eve in UTC is already 2026 in Tokyo.
        val tokyo = ZoneId.of("Asia/Tokyo")
        assertEquals("Thursday 1 Jan", formatDateChip(day("2026-01-01", tokyo), Instant.parse("2025-12-31T16:00:00Z").toEpochMilli()))
        assertEquals("Thursday 1 Jan", formatDateChip(day("2026-01-01", tokyo), 2026))
        assertEquals("Thursday 1 Jan 2026", formatDateChip(day("2026-01-01", tokyo), 2025))
    }

    @Test
    fun theNextYearStartsAtTheFirstInstantOf1JanuaryInTheZone() {
        val zurich = ZoneId.of("Europe/Zurich")
        assertEquals(2025, yearAt(at("2025-12-31T23:59:59.999+01:00"), zurich))
        assertEquals(2026, yearAt(at("2026-01-01T00:00+01:00"), zurich))
        assertEquals(at("2026-01-01T00:00+01:00"), nextYearStartMs(at("2025-03-30T12:00+02:00"), zurich))
        assertEquals(at("2027-01-01T00:00+01:00"), nextYearStartMs(at("2026-01-01T00:00+01:00"), zurich))
        // Samoa skipped 30 December 2011 whole; 1 January 2012 began at 00:00 UTC+14.
        val apia = ZoneId.of("Pacific/Apia")
        assertEquals(at("2012-01-01T00:00+14:00"), nextYearStartMs(at("2011-12-29T12:00-10:00"), apia))
    }

    @Test
    fun roundingToTheMinuteTakesTheHalfUp() {
        assertEquals(0L, roundToMinute(29_999L))
        assertEquals(MINUTE_MS, roundToMinute(30_000L))
        assertEquals(-MINUTE_MS, roundToMinute(-30_001L))
        assertEquals(0L, roundToMinute(-30_000L))
    }
}
