package sunshine.core

import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import kotlin.math.abs
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SunTest {
    private val interlaken = LatLon(46.6863, 7.8632)
    private val zurich = ZoneId.of("Europe/Zurich")
    private val oslo = ZoneId.of("Europe/Oslo")
    private val longyearbyen = LatLon(78.2232, 15.6267)
    private val tromso = LatLon(69.6492, 18.9553)

    private fun at(text: String): Long = ZonedDateTime.parse(text).toInstant().toEpochMilli()

    private fun day(date: String, zone: ZoneId = zurich) = dayOf(LocalDate.parse(date), zone)

    private fun assertAzimuth(expected: Double, actual: Double, tolerance: Double) {
        val d = abs(((actual - expected) % 360.0 + 540.0) % 360.0 - 180.0)
        assertTrue("azimuth $actual, expected $expected ± $tolerance", d <= tolerance)
    }

    private fun assertMinutes(expected: Long, actual: Long?, minutes: Double) {
        assertNotNull(actual)
        assertTrue("${(actual!! - expected) / 60_000.0} min off", abs(actual - expected) <= minutes * 60_000)
    }

    @Test
    fun positionsOfTheCasesWithinSky1() {
        // ref-1, ref-2, ref-5: azimuth ±0.2°, elevation (apparent) ±0.1°.
        val noon = sunPosition(at("2025-12-21T12:00+01:00"), interlaken)
        assertAzimuth(173.5, noon.azimuthDeg, 0.2)
        assertEquals(19.7, apparentElevation(noon.elevationDeg), 0.1)
        val summer = sunPosition(at("2025-06-21T15:00+02:00"), interlaken)
        assertAzimuth(225.4, summer.azimuthDeg, 0.2)
        assertEquals(60.6, apparentElevation(summer.elevationDeg), 0.1)
        val night = sunPosition(at("2025-12-21T02:00+01:00"), interlaken)
        assertAzimuth(46.9, night.azimuthDeg, 0.2)
        assertEquals(-60.1, apparentElevation(night.elevationDeg), 0.1)
    }

    @Test
    fun refractionLiftsTheSunOnlyAbove0() {
        // ref-3: geometric 0.53°, apparent 0.9°; ref-4 and ref-6: −0.725°, no refraction.
        val low = sunPosition(at("2025-12-21T08:20+01:00"), interlaken)
        assertAzimuth(126.1, low.azimuthDeg, 0.2)
        assertEquals(0.53, low.elevationDeg, 0.1)
        assertEquals(0.9, apparentElevation(low.elevationDeg), 0.1)
        val below = sunPosition(at("2025-12-21T08:11+01:00"), interlaken)
        assertEquals(-0.725, below.elevationDeg, 0.1)
        assertEquals(below.elevationDeg, apparentElevation(below.elevationDeg), 0.0)
        assertTrue(aboveHorizon(below.elevationDeg))
        // ref-7: six minutes earlier it is below the horizon.
        assertFalse(aboveHorizon(sunPosition(at("2025-12-21T08:05+01:00"), interlaken).elevationDeg))
    }

    @Test
    fun saemundssonsRefraction() {
        // SKY-2: 1.02 / tan(h + 10.3 / (h + 5.11)) arcminutes for h > 0.
        assertEquals(0.0, apparentElevation(0.0), 0.0)
        assertEquals(-1.0, apparentElevation(-1.0), 0.0)
        // spec/notes.md: 0.466° at +0.12°; just above 0° about 0.48°.
        assertEquals(0.12 + 0.466, apparentElevation(0.12), 0.002)
        assertEquals(0.48, apparentElevation(1e-9), 0.01)
        assertEquals(45.0 + 1.02 / Math.tan(Math.toRadians(45.0 + 10.3 / 50.11)) / 60.0, apparentElevation(45.0), 1e-12)
        assertEquals(90.0, apparentElevation(90.0), 0.001)
        // The upper edge is 0.266° above the apparent centre.
        assertEquals(0.266, upperEdge(0.0), 1e-12)
        assertEquals(apparentElevation(10.0) + 0.266, upperEdge(10.0), 1e-12)
        assertEquals(-4.734, upperEdge(-5.0), 1e-12)
    }

    @Test
    fun theHorizonThresholdIncludesMinus0833() {
        assertTrue(aboveHorizon(-0.833))
        assertFalse(aboveHorizon(-0.8331))
        assertTrue(aboveHorizon(0.0))
    }

    @Test
    fun eventsAtInterlakenWithinSky3() {
        // ref-8, ref-9: ±2 min.
        val june = sunEvents(day("2025-06-21"), interlaken)
        assertMinutes(at("2025-06-21T04:55+02:00"), june.civilDawnMs, 2.0)
        assertMinutes(at("2025-06-21T05:34+02:00"), june.sunriseMs, 2.0)
        assertMinutes(at("2025-06-21T21:25+02:00"), june.sunsetMs, 2.0)
        assertMinutes(at("2025-06-21T22:06+02:00"), june.civilDuskMs, 2.0)
        assertEquals(951.0, june.dayLengthMs / 60_000.0, 2.0)
        assertNull(june.allDay)
        val december = sunEvents(day("2025-12-21"), interlaken)
        assertMinutes(at("2025-12-21T07:35+01:00"), december.civilDawnMs, 2.0)
        assertMinutes(at("2025-12-21T08:10+01:00"), december.sunriseMs, 2.0)
        assertMinutes(at("2025-12-21T16:43+01:00"), december.sunsetMs, 2.0)
        assertMinutes(at("2025-12-21T17:19+01:00"), december.civilDuskMs, 2.0)
        assertEquals(513.0, december.dayLengthMs / 60_000.0, 2.0)
    }

    @Test
    fun eventsOnClockChangeDaysAndInTokyo() {
        // ref-12, ref-13, ref-14.
        val forward = sunEvents(day("2025-03-30"), interlaken)
        assertMinutes(at("2025-03-30T07:12+02:00"), forward.sunriseMs, 2.0)
        assertMinutes(at("2025-03-30T19:55+02:00"), forward.sunsetMs, 2.0)
        val back = sunEvents(day("2025-10-26"), interlaken)
        assertMinutes(at("2025-10-26T07:02+01:00"), back.sunriseMs, 2.0)
        assertMinutes(at("2025-10-26T17:22+01:00"), back.sunsetMs, 2.0)
        val tokyo = sunEvents(day("2025-06-21", ZoneId.of("Asia/Tokyo")), LatLon(35.6762, 139.6503))
        assertMinutes(at("2025-06-21T04:26+09:00"), tokyo.sunriseMs, 2.0)
        assertMinutes(at("2025-06-21T19:00+09:00"), tokyo.sunsetMs, 2.0)
    }

    @Test
    fun theEventIsFoundToTheThreshold() {
        // The sunrise found is where the centre crosses −0.833°, to well within a second.
        val e = sunEvents(day("2025-12-21"), interlaken)
        val sunrise = e.sunriseMs!!
        assertTrue(sunPosition(sunrise - 1_000, interlaken).elevationDeg < HORIZON_DEG)
        assertTrue(sunPosition(sunrise + 1_000, interlaken).elevationDeg > HORIZON_DEG)
        val dawn = e.civilDawnMs!!
        assertTrue(sunPosition(dawn - 1_000, interlaken).elevationDeg < CIVIL_DEG)
        assertTrue(sunPosition(dawn + 1_000, interlaken).elevationDeg > CIVIL_DEG)
        // The day length is the time from sunrise to sunset on an ordinary day.
        assertEquals(e.sunsetMs!! - sunrise, e.dayLengthMs)
    }

    @Test
    fun polarDayAndPolarNight() {
        // ref-17, ref-18: no events, above or below the horizon all day.
        val midnightSun = sunEvents(day("2025-06-21", oslo), longyearbyen)
        assertNull(midnightSun.civilDawnMs)
        assertNull(midnightSun.sunriseMs)
        assertNull(midnightSun.sunsetMs)
        assertNull(midnightSun.civilDuskMs)
        assertEquals(24 * 60 * 60_000L, midnightSun.dayLengthMs)
        assertEquals(SunAllDay.ABOVE, midnightSun.allDay)
        val polarNight = sunEvents(day("2025-12-21", oslo), longyearbyen)
        assertNull(polarNight.sunriseMs)
        assertNull(polarNight.sunsetMs)
        assertEquals(0L, polarNight.dayLengthMs)
        assertEquals(SunAllDay.BELOW, polarNight.allDay)
    }

    @Test
    fun aDayWithASunriseButNoSunset() {
        // ref-19: Tromsø on 16 May.
        val e = sunEvents(day("2025-05-16", oslo), tromso)
        assertNotNull(e.sunriseMs)
        assertNull(e.sunsetMs)
        assertNull(e.civilDawnMs)
        assertNull(e.civilDuskMs)
        assertNull(e.allDay)
        assertEquals(day("2025-05-16", oslo).endMs - e.sunriseMs!!, e.dayLengthMs)
    }

    @Test
    fun aSunsetBeforeTheSunriseOfTheSameDay() {
        // ref-20: Tromsø on 17 May, the sunset just after midnight, the sunrise about an hour later.
        val d = day("2025-05-17", oslo)
        val e = sunEvents(d, tromso)
        val sunset = e.sunsetMs!!
        val sunrise = e.sunriseMs!!
        assertTrue(sunset < sunrise)
        assertTrue(roundToMinute(sunset) >= at("2025-05-17T00:01+02:00") && roundToMinute(sunset) <= at("2025-05-17T00:10+02:00"))
        assertTrue(roundToMinute(sunrise) >= at("2025-05-17T01:10+02:00") && roundToMinute(sunrise) <= at("2025-05-17T01:19+02:00"))
        assertEquals(d.endMs - d.startMs - (sunrise - sunset), e.dayLengthMs)
    }

    @Test
    fun aDayWithoutSunriseAtTheStartOfThePolarNight() {
        // Tromsø's last sunset of the year; the next days have no sunrise and no sunset.
        var date = LocalDate.parse("2025-11-20")
        var sawLastSunset = false
        while (date.isBefore(LocalDate.parse("2025-12-05"))) {
            val e = sunEvents(dayOf(date, oslo), tromso)
            if (e.sunriseMs == null) {
                assertNull(e.sunsetMs)
                assertEquals(SunAllDay.BELOW, e.allDay)
                assertEquals(0L, e.dayLengthMs)
                // Civil dawn and dusk still occur around noon.
                assertNotNull(e.civilDawnMs)
                assertNotNull(e.civilDuskMs)
                sawLastSunset = true
            } else {
                assertNotNull(e.sunsetMs)
                assertTrue(e.sunriseMs!! < e.sunsetMs!!)
            }
            date = date.plusDays(1)
        }
        assertTrue(sawLastSunset)
    }

    @Test
    fun noEventIsSearchedBeyondTheDay() {
        // Longyearbyen's polar night: no "sunrise" in February (spec/notes.md).
        for (date in listOf("2025-11-15", "2025-12-21", "2026-01-31")) {
            val d = day(date, oslo)
            val e = sunEvents(d, longyearbyen)
            for (t in listOfNotNull(e.civilDawnMs, e.sunriseMs, e.sunsetMs, e.civilDuskMs)) {
                assertTrue(t >= d.startMs && t < d.endMs)
            }
        }
    }

    @Test
    fun eventsLieWithinTheDayAcrossTheDateLine() {
        // A zone far from the place's longitude: Interlaken seen with the clock of Kiritimati (UTC+14).
        val kiritimati = ZoneId.of("Pacific/Kiritimati")
        val d = day("2025-12-21", kiritimati)
        val e = sunEvents(d, interlaken)
        for (t in listOf(e.civilDawnMs, e.sunriseMs, e.sunsetMs, e.civilDuskMs)) {
            assertNotNull(t)
            assertTrue(t!! >= d.startMs && t < d.endMs)
        }
        // The window runs from 10:00 UTC on the 20th: the sunset of the 20th comes before the sunrise of the 21st.
        assertTrue(e.sunsetMs!! < e.sunriseMs!!)
        assertEquals(513.0, e.dayLengthMs / 60_000.0, 3.0)
        // Places on both sides of the date line.
        for (lon in listOf(179.9, -179.9)) {
            val p = LatLon(-17.0, lon)
            val fiji = sunEvents(day("2025-12-21", ZoneId.of("Pacific/Fiji")), p)
            assertNotNull(fiji.sunriseMs)
            assertNotNull(fiji.sunsetMs)
        }
    }

    @Test
    fun thePolesHaveNoEventsAtTheSolstices() {
        val utc = ZoneId.of("UTC")
        val northSummer = sunEvents(day("2025-06-21", utc), LatLon(90.0, 0.0))
        assertEquals(SunAllDay.ABOVE, northSummer.allDay)
        val southSummer = sunEvents(day("2025-06-21", utc), LatLon(-90.0, 0.0))
        assertEquals(SunAllDay.BELOW, southSummer.allDay)
        val north = sunPosition(at("2025-06-21T12:00Z"), LatLon(90.0, 0.0))
        assertEquals(23.44, north.elevationDeg, 0.05)
        assertFalse(north.azimuthDeg.isNaN())
    }

    @Test
    fun theEventsAgreeWithASampledDayAllYear() {
        // Every 5th day of 2025 at places from the equator to the polar circles: the events and the
        // day length against the sun's position sampled every 30 s (sunPosition, not the search).
        val places = listOf(
            interlaken to zurich,
            LatLon(0.5, -78.5) to ZoneId.of("America/Guayaquil"),
            LatLon(-33.9, 151.2) to ZoneId.of("Australia/Sydney"),
            tromso to oslo,
            LatLon(66.5, 25.7) to ZoneId.of("Europe/Helsinki"),
            longyearbyen to oslo,
            LatLon(-77.8, 166.7) to ZoneId.of("Antarctica/McMurdo")
        )
        val sample = 30_000L
        for ((p, zone) in places) {
            var date = LocalDate.parse("2025-01-01")
            while (date.year == 2025) {
                val d = dayOf(date, zone)
                val e = sunEvents(d, p)
                val rises = ArrayList<Long>()
                val sets = ArrayList<Long>()
                val dawns = ArrayList<Long>()
                val dusks = ArrayList<Long>()
                var above = 0L
                var t = d.startMs
                var h = sunPosition(t, p).elevationDeg
                while (t < d.endMs) {
                    val next = minOf(t + sample, d.endMs)
                    val hn = sunPosition(next, p).elevationDeg
                    if (h >= HORIZON_DEG) above += next - t
                    if (next < d.endMs) {
                        if (h < HORIZON_DEG && hn >= HORIZON_DEG) rises += next
                        if (h >= HORIZON_DEG && hn < HORIZON_DEG) sets += next
                        if (h < CIVIL_DEG && hn >= CIVIL_DEG) dawns += next
                        if (h >= CIVIL_DEG && hn < CIVIL_DEG) dusks += next
                    }
                    t = next
                    h = hn
                }
                val where = "$p on $date"
                val pairs = listOf(e.sunriseMs to rises, e.sunsetMs to sets, e.civilDawnMs to dawns, e.civilDuskMs to dusks)
                for ((found, sampled) in pairs) {
                    if (sampled.isEmpty()) {
                        assertNull(where, found)
                    } else {
                        assertNotNull(where, found)
                        assertTrue("$where: ${found!! - sampled[0]} ms", found <= sampled[0] + 100 && found > sampled[0] - sample - 100)
                    }
                }
                assertEquals(where, above.toDouble(), e.dayLengthMs.toDouble(), 2.0 * sample + 1_000.0)
                if (e.sunriseMs == null && e.sunsetMs == null) {
                    assertEquals(where, if (above > 0L) SunAllDay.ABOVE else SunAllDay.BELOW, e.allDay)
                } else {
                    assertNull(where, e.allDay)
                }
                date = date.plusDays(5)
            }
        }
    }

    @Test
    fun aDayWithoutLengthHasNoEvents() {
        val apia = day("2011-12-30", ZoneId.of("Pacific/Apia"))
        val e = sunEvents(apia, LatLon(-13.8, -171.8))
        assertNull(e.sunriseMs)
        assertNull(e.sunsetMs)
        assertEquals(0L, e.dayLengthMs)
    }
}
