package sunshine.harness.cases

import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** The times of README 2.3, read with java.time. */
class CaseTimeTest {
    private val zurich = ZoneId.of("Europe/Zurich")

    private fun ms(y: Int, mo: Int, d: Int, h: Int, mi: Int, s: Int = 0, zone: ZoneId = zurich) =
        ZonedDateTime.of(y, mo, d, h, mi, s, 0, zone).toInstant().toEpochMilli()

    private fun malformed(text: String, date: LocalDate, zone: ZoneId = zurich): String =
        assertThrows(Malformed::class.java) { CaseTime.instant(text, date, zone) }.message!!

    @Test
    fun aTimeIsOnTheCasesDateInItsZone() {
        val date = LocalDate.of(2025, 12, 21)
        assertEquals(ms(2025, 12, 21, 12, 0), CaseTime.instant("12:00", date, zurich))
        assertEquals(ms(2025, 12, 21, 8, 11, 30), CaseTime.instant("08:11:30", date, zurich))
        assertEquals(ms(2025, 12, 21, 12, 0), CaseTime.instant("12:00 UTC+1", date, zurich))
        assertEquals(ms(2025, 12, 21, 0, 0), CaseTime.instant("00:00", date, zurich))
    }

    @Test
    fun twentyFourHundredIsTheNextMidnight() {
        val date = LocalDate.of(2025, 12, 21)
        assertEquals(ms(2025, 12, 22, 0, 0), CaseTime.instant("24:00", date, zurich))
        assertEquals(ms(2025, 12, 22, 0, 0), CaseTime.instant("24:00 UTC+1", date, zurich))
        assertTrue(malformed("24:01", date).contains("24:00"))
        malformed("24:00 UTC+2", date)
    }

    @Test
    fun aTimeThatAClockChangeSkipsIsMalformed() {
        // 2025-03-30: Zurich's clocks go from 02:00 to 03:00.
        val date = LocalDate.of(2025, 3, 30)
        assertTrue(malformed("02:30", date).contains("does not exist"))
        malformed("02:30 UTC+1", date)
        malformed("02:30 UTC+2", date)
        assertEquals(ms(2025, 3, 30, 3, 0), CaseTime.instant("03:00", date, zurich))
    }

    @Test
    fun aTimeThatOccursTwiceNeedsItsOffset() {
        // 2025-10-26: Zurich's clocks go back from 03:00 to 02:00.
        val date = LocalDate.of(2025, 10, 26)
        assertTrue(malformed("02:30", date).contains("twice"))
        val first = CaseTime.instant("02:30 UTC+2", date, zurich)
        val second = CaseTime.instant("02:30 UTC+1", date, zurich)
        assertEquals(3_600_000L, second - first)
        malformed("02:30 UTC+3", date)
        // The selected day has 25 hours.
        assertEquals(25 * 3_600_000L, CaseTime.dayEnd(date, zurich) - CaseTime.dayStart(date, zurich))
    }

    @Test
    fun anOffsetMustBeTheZonesOnThatDay() {
        malformed("12:00 UTC+2", LocalDate.of(2025, 12, 21))
        malformed("12:00 UTC", LocalDate.of(2025, 12, 21))
        val kolkata = ZoneId.of("Asia/Kolkata")
        assertEquals(ms(2025, 6, 21, 12, 0, zone = kolkata), CaseTime.instant("12:00 UTC+5:30", LocalDate.of(2025, 6, 21), kolkata))
        val utc = ZoneId.of("UTC")
        assertEquals(ms(2025, 6, 21, 12, 0, zone = utc), CaseTime.instant("12:00 UTC", LocalDate.of(2025, 6, 21), utc))
    }

    @Test
    fun anythingElseIsMalformed() {
        val date = LocalDate.of(2025, 12, 21)
        val texts = listOf("12", "12:0", "1:00", "12:60", "12:00:60", "25:00") +
            listOf("12:00 CET", "12:00 UTC+", "12:00  UTC+1", "12:00 utc+1", " 12:00")
        for (text in texts) {
            malformed(text, date)
        }
        assertThrows(Malformed::class.java) { CaseTime.date("2025-02-30") }
        assertThrows(Malformed::class.java) { CaseTime.date("21.12.2025") }
        assertThrows(Malformed::class.java) { CaseTime.zone("CET") }
        assertThrows(Malformed::class.java) { CaseTime.zone("Europe/Nowhere") }
        assertEquals(zurich, CaseTime.zone("Europe/Zurich"))
    }

    @Test
    fun theReportShowsTimesAsTheCaseWritesThem() {
        val date = LocalDate.of(2025, 12, 21)
        assertEquals("08:11:00 UTC+1", CaseTime.format(ms(2025, 12, 21, 8, 11), date, zurich))
        assertEquals("08:11:00.250 UTC+1", CaseTime.format(ms(2025, 12, 21, 8, 11) + 250, date, zurich))
        assertEquals("24:00:00 UTC+1", CaseTime.format(ms(2025, 12, 22, 0, 0), date, zurich))
        assertEquals("2025-12-22 00:00:01 UTC+1", CaseTime.format(ms(2025, 12, 22, 0, 0, 1), date, zurich))
        assertEquals("2025-12-20 23:59:00 UTC+1", CaseTime.format(ms(2025, 12, 20, 23, 59), date, zurich))
        assertEquals("12:00:00 UTC+2", CaseTime.format(ms(2025, 6, 21, 12, 0), LocalDate.of(2025, 6, 21), zurich))
    }
}
