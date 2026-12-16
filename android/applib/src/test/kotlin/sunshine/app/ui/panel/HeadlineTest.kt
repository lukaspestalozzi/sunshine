package sunshine.app.ui.panel

import java.time.LocalDateTime
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Test
import sunshine.core.Periods
import sunshine.core.dayOf

/**
 * The headline's texts (INFO-8, PRIN-7): loading, unknown, none, the periods with a comma between
 * them and each kept whole as one part, a period to the day's end at `00:00`, and the UTC offsets
 * that differ from the selected time's.
 */
class HeadlineTest {
    private val zurich = ZoneId.of("Europe/Zurich")
    private val newYork = ZoneId.of("America/New_York")

    private fun at(local: String, zone: ZoneId = zurich): Long = LocalDateTime.parse(local).atZone(zone).toInstant().toEpochMilli()

    private val noon = at("2025-12-21T12:00")

    @Test
    fun loadingUnknownAndNoneAreSaidInWords() {
        assertEquals(listOf("Sunshine", "…"), headlineParts(null, zurich, noon))
        assertEquals(listOf("Sunshine", "unknown"), headlineParts(Periods(null), zurich, noon))
        assertEquals(listOf("Sunshine", "none this day"), headlineParts(Periods(emptyList()), zurich, noon))
        assertEquals("Sunshine none this day", headlineText(Periods(emptyList()), zurich, noon))
    }

    @Test
    fun periodsAreKeptWholeWithACommaBetweenThem() {
        val periods = Periods(
            listOf(
                at("2025-12-21T10:09")..at("2025-12-21T14:51"),
                at("2025-12-21T15:11")..at("2025-12-21T15:52")
            )
        )
        assertEquals(listOf("Sunshine", "10:09–14:51,", "15:11–15:52"), headlineParts(periods, zurich, noon))
        assertEquals("Sunshine 10:09–14:51, 15:11–15:52", headlineText(periods, zurich, noon))
    }

    @Test
    fun timesAreRoundedToTheMinute() {
        val periods = Periods(listOf((at("2025-12-21T10:09") + 29_999)..(at("2025-12-21T14:51") + 30_000)))
        assertEquals("Sunshine 10:09–14:52", headlineText(periods, zurich, noon))
    }

    @Test
    fun aPeriodToTheEndOfTheDayEndsAtMidnight() {
        val oslo = ZoneId.of("Europe/Oslo")
        val day = dayOf(at("2025-06-21T12:00", oslo), oslo)
        assertEquals("Sunshine 00:00–00:00", headlineText(Periods(listOf(day.startMs..day.endMs)), oslo, at("2025-06-21T12:00", oslo)))
    }

    @Test
    fun aTimeCarriesItsOffsetWhereItDiffersFromTheSelectedTimes() {
        // 9 March 2025 in New York: UTC-5 until 02:00, UTC-4 after.
        val period = Periods(listOf(at("2025-03-09T00:56", newYork)..at("2025-03-09T13:23", newYork)))
        assertEquals("Sunshine 00:56 UTC-5–13:23", headlineText(period, newYork, at("2025-03-09T12:00", newYork)))
        assertEquals("Sunshine 00:56–13:23 UTC-4", headlineText(period, newYork, at("2025-03-09T01:00", newYork)))
    }
}
