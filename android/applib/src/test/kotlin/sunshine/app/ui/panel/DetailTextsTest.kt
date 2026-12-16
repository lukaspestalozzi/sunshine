package sunshine.app.ui.panel

import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import kotlin.math.abs
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.core.LatLon
import sunshine.core.MINUTE_MS
import sunshine.core.SunPosition
import sunshine.core.dayOf

/**
 * The details' texts (INFO-9, SPEC 0.2): the day length, the azimuth with its compass direction,
 * the apparent elevation, the events with `none this day` and their UTC offset, and the line about
 * the whole day; for Interlaken against the numbers of the scenarios, within their tolerances.
 */
class DetailTextsTest {
    private val zurich = ZoneId.of("Europe/Zurich")
    private val interlaken = LatLon(46.6863, 7.8632)

    private fun at(date: String, time: String, zone: ZoneId = zurich): Long =
        LocalDate.parse(date).atTime(LocalTime.parse(time)).atZone(zone).toInstant().toEpochMilli()

    /** Asserts that [text] is `HH:mm` within [toleranceMin] of [expected]. */
    private fun assertClock(expected: String, text: String, toleranceMin: Int = 2) {
        val e = LocalTime.parse(expected).toSecondOfDay() / 60
        val t = LocalTime.parse(text).toSecondOfDay() / 60
        assertTrue("$text is within $toleranceMin min of $expected", abs(e - t) <= toleranceMin)
    }

    @Test
    fun theDayLengthIsHoursAndMinutesRoundedToTheMinute() {
        assertEquals("8 h 33 min", dayLengthText((8 * 60 + 33) * MINUTE_MS))
        assertEquals("8 h 34 min", dayLengthText((8 * 60 + 33) * MINUTE_MS + 30_000))
        assertEquals("8 h 33 min", dayLengthText((8 * 60 + 33) * MINUTE_MS + 29_999))
        assertEquals("0 h 0 min", dayLengthText(0))
        assertEquals("24 h 0 min", dayLengthText(24 * 60 * MINUTE_MS))
        assertEquals("25 h 0 min", dayLengthText(25 * 60 * MINUTE_MS))
    }

    @Test
    fun theAzimuthIsInWholeDegreesWith360AsZeroAndItsCompassDirection() {
        assertEquals("127° SE", azimuthText(126.6))
        assertEquals("127° SE", azimuthText(126.5))
        assertEquals("126° SE", azimuthText(126.49))
        assertEquals("0° N", azimuthText(359.6))
        assertEquals("0° N", azimuthText(0.0))
        assertEquals("2° N", azimuthText(2.0))
        assertEquals("45° NE", azimuthText(45.0))
        assertEquals("90° E", azimuthText(90.0))
        assertEquals("113° SE", azimuthText(113.0))
        assertEquals("180° S", azimuthText(180.0))
        assertEquals("225° SW", azimuthText(225.0))
        assertEquals("270° W", azimuthText(270.0))
        assertEquals("315° NW", azimuthText(315.0))
    }

    @Test
    fun theCompassDirectionChangesHalfwayBetweenItsPoints() {
        assertEquals("N", compass(22))
        assertEquals("NE", compass(23))
        assertEquals("NE", compass(67))
        assertEquals("E", compass(68))
        assertEquals("NW", compass(337))
        assertEquals("N", compass(338))
        assertEquals("S", compass(173))
    }

    @Test
    fun theElevationHasOneDecimalAndAMinusSign() {
        assertEquals("23.4°", elevationText(23.35))
        assertEquals("-12.3°", elevationText(-12.34))
        assertEquals("-12.4°", elevationText(-12.35))
        assertEquals("0.0°", elevationText(-0.04))
        assertEquals("0.0°", elevationText(0.0))
        assertEquals("-60.1°", elevationText(-60.1))
    }

    @Test
    fun aStatedSunGivesItsAzimuthAndApparentElevation() {
        val t = at("2025-12-21", "12:00")
        val texts = detailTexts(t, dayOf(t, zurich), interlaken, SunPosition(126.6, 23.33))
        assertEquals("127° SE", texts.azimuth)
        assertEquals("23.4°", texts.elevation)
        val below = detailTexts(t, dayOf(t, zurich), interlaken, SunPosition(359.6, -12.34))
        assertEquals("0° N", below.azimuth)
        assertEquals("-12.3°", below.elevation)
    }

    @Test
    fun theEventsOfTheShortestDayAtInterlaken() {
        val t = at("2025-12-21", "12:00")
        val texts = detailTexts(t, dayOf(t, zurich), interlaken)
        assertClock("08:10", texts.sunrise)
        assertClock("16:43", texts.sunset)
        assertClock("07:35", texts.civilDawn)
        assertClock("17:19", texts.civilDusk)
        val (h, m) = Regex("""(\d+) h (\d+) min""").matchEntire(texts.dayLength)!!.destructured
        assertEquals(8, h.toInt())
        assertTrue("${texts.dayLength}: 33 min ± 2", abs(m.toInt() - 33) <= 2)
        assertNull(texts.wholeDay)
        assertTrue(texts.azimuth, texts.azimuth.endsWith(" S"))
        val azimuth = texts.azimuth.substringBefore("°").toInt()
        assertTrue("${texts.azimuth}: 173.5 ± 0.5", azimuth in 173..174)
        val elevation = texts.elevation.removeSuffix("°").toDouble()
        assertTrue("${texts.elevation}: 19.7 ± 0.1", abs(elevation - 19.7) <= 0.1 + 1e-9)
    }

    @Test
    fun theSunAtTwoAtNightIsInTheNorthEastFarBelowTheHorizon() {
        val t = at("2025-12-21", "02:00")
        val texts = detailTexts(t, dayOf(t, zurich), interlaken)
        assertEquals("47° NE", texts.azimuth)
        val elevation = texts.elevation.removeSuffix("°").toDouble()
        assertTrue("${texts.elevation}: -60.1 ± 0.1", abs(elevation + 60.1) <= 0.1 + 1e-9)
    }

    @Test
    fun theTimesAreThoseOfTheDevicesZone() {
        val newYork = ZoneId.of("America/New_York")
        val t = at("2025-12-21", "12:00", newYork)
        val texts = detailTexts(t, dayOf(t, newYork), interlaken)
        assertClock("02:10", texts.sunrise)
        assertClock("10:43", texts.sunset)
    }

    @Test
    fun anEventWithAnotherOffsetThanTheSelectedTimesCarriesIt() {
        // 2025-03-30: the clocks go forward at 02:00; dawn and sunrise are after it, as the selected 01:00 is not.
        val t = at("2025-03-30", "01:00")
        val texts = detailTexts(t, dayOf(t, zurich), interlaken)
        assertTrue(texts.sunrise, texts.sunrise.endsWith(" UTC+2"))
        val noon = at("2025-03-30", "12:00")
        assertTrue(detailTexts(noon, dayOf(noon, zurich), interlaken).sunrise.matches(Regex("""\d\d:\d\d""")))
    }

    @Test
    fun thePolarNightAndTheMidnightSunHaveTheirLine() {
        val oslo = ZoneId.of("Europe/Oslo")
        val svalbard = LatLon(78.2232, 15.6267)
        val winter = at("2025-12-21", "12:00", oslo)
        val night = detailTexts(winter, dayOf(winter, oslo), svalbard)
        assertEquals("Sun below the horizon all day", night.wholeDay)
        assertEquals(NONE_THIS_DAY, night.sunrise)
        assertEquals(NONE_THIS_DAY, night.sunset)
        assertEquals(NONE_THIS_DAY, night.civilDawn)
        assertEquals(NONE_THIS_DAY, night.civilDusk)
        assertEquals("0 h 0 min", night.dayLength)
        val summer = at("2025-06-21", "12:00", oslo)
        val day = detailTexts(summer, dayOf(summer, oslo), svalbard)
        assertEquals("Sun above the horizon all day", day.wholeDay)
        assertEquals("24 h 0 min", day.dayLength)
    }

    @Test
    fun aDayWithASunriseAndNoSunsetHasNoLineAboutTheWholeDay() {
        val oslo = ZoneId.of("Europe/Oslo")
        val t = at("2025-05-16", "12:00", oslo)
        val texts = detailTexts(t, dayOf(t, oslo), LatLon(69.6492, 18.9553))
        assertTrue(texts.sunrise, texts.sunrise.matches(Regex("""\d\d:\d\d""")))
        assertEquals(NONE_THIS_DAY, texts.sunset)
        assertNull(texts.wholeDay)
    }
}
