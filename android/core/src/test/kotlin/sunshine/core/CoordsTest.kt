package sunshine.core

import org.junit.Assert.assertEquals
import org.junit.Test

class CoordsTest {
    private fun text(lat: Double, lon: Double, format: CoordFormat) = formatCoords(LatLon(lat, lon), format)

    @Test
    fun decimalShowsFourDecimals() {
        // EARTH-5 and its scenarios.
        assertEquals("46.6863° N, 7.8632° E", text(46.6863, 7.8632, CoordFormat.DECIMAL))
        assertEquals("12.3456° S, 45.6789° W", text(-12.3456, -45.6789, CoordFormat.DECIMAL))
        assertEquals("0.0000° N, 0.0000° E", text(-0.00004, -0.00004, CoordFormat.DECIMAL))
        assertEquals("0.0001° S, 0.0001° W", text(-0.00006, -0.00006, CoordFormat.DECIMAL))
        assertEquals("47.4211° N, 10.9853° E", text(47.4211, 10.9853, CoordFormat.DECIMAL))
    }

    @Test
    fun decimalRoundsHalfAwayFromZeroAsWritten() {
        // SPEC 0.2: rounded half away from zero; 46.68625 as written is a half.
        assertEquals("46.6863° N, 7.8633° E", text(46.68625, 7.86325, CoordFormat.DECIMAL))
        assertEquals("46.6863° S, 7.8633° W", text(-46.68625, -7.86325, CoordFormat.DECIMAL))
        assertEquals("90.0000° N, 180.0000° E", text(89.99999, 179.99999, CoordFormat.DECIMAL))
    }

    @Test
    fun dmsShowsTenthsOfAnArcsecondWithCarries() {
        // ref-77 and the scenarios of EARTH-5.
        assertEquals("46°41′10.7″ N, 7°51′47.5″ E", text(46.6863, 7.8632, CoordFormat.DMS))
        assertEquals("47°00′00.0″ N, 8°00′00.0″ E", text(46.99999, 7.99999, CoordFormat.DMS))
        assertEquals("0°00′00.0″ N, 0°00′00.0″ E", text(-0.00001, -0.00001, CoordFormat.DMS))
        assertEquals("12°20′44.2″ S, 45°40′44.0″ W", text(-12.3456, -45.6789, CoordFormat.DMS))
        // 59.96″ carries into the minutes.
        assertEquals("46°50′00.0″ N, 8°00′00.0″ E", text(46.0 + 49.0 / 60.0 + 59.96 / 3600.0, 8.0, CoordFormat.DMS))
        // 46°49′05.5″ N, 8°13′39.0″ E: the Alps overview's scenario text.
        val overview = LatLon(46.0 + 49.0 / 60.0 + 5.5 / 3600.0, 8.0 + 13.0 / 60.0 + 39.0 / 3600.0)
        assertEquals("46°49′05.5″ N, 8°13′39.0″ E", formatCoords(overview, CoordFormat.DMS))
    }

    @Test
    fun dmsUsesThePrimeCharacters() {
        val t = text(46.6863, 7.8632, CoordFormat.DMS)
        assertEquals(2, t.count { it == '′' })
        assertEquals(2, t.count { it == '″' })
        assertEquals(2, t.count { it == '°' })
    }

    @Test
    fun lv95ShowsWholeMetresWithApostrophes() {
        // ref-73-text and the scenarios of EARTH-5.
        assertEquals("2'632'479, 1'170'652", text(46.6863, 7.8632, CoordFormat.LV95))
        // Rounded half up, not cut off: 2 699 999.76 and 1 099 999.97 at swisstopo's reference.
        assertEquals("2'700'000, 1'100'000", text(46.044131, 8.730497, CoordFormat.LV95))
    }

    @Test
    fun lv95OutsideItsAreaShowsDecimal() {
        assertEquals("47.4211° N, 10.9853° E", text(47.4211, 10.9853, CoordFormat.LV95))
        assertEquals("45.8099° N, 8.0000° E", text(45.8099, 8.0, CoordFormat.LV95))
        // The bounds count as inside.
        assertEquals(formatCoords(LatLon(45.81, 8.0), CoordFormat.LV95).contains('°'), false)
    }

    @Test
    fun swissThousandsGroupsOfThree() {
        assertEquals("0", swissThousands(0))
        assertEquals("999", swissThousands(999))
        assertEquals("1'000", swissThousands(1_000))
        assertEquals("2'632'479", swissThousands(2_632_479))
        assertEquals("-12'345", swissThousands(-12_345))
    }
}
