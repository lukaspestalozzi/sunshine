package sunshine.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CoordsParseTest {
    private fun position(text: String): LatLon {
        val parsed = parseCoords(text)
        assertNotNull("`$text` must be read as coordinates", parsed)
        return parsed!!.position
    }

    private fun assertAt(text: String, lat: Double, lon: Double, tolerance: Double = 1e-9) {
        val p = position(text)
        assertEquals("latitude of `$text`", lat, p.lat, tolerance)
        assertEquals("longitude of `$text`", lon, p.lon, tolerance)
    }

    private fun assertName(text: String) = assertNull("`$text` must be searched as a name", parseCoords(text))

    // --- the cases ref-78 and ref-79, and the scenarios of FIND-6 ------------------------------------

    @Test
    fun degreesMinutesSecondsWithTypographicOrAsciiMarks() {
        // ref-78: 46 + 41 / 60 + 10.7 / 3600, 7 + 51 / 60 + 47.5 / 3600.
        val lat = 46.0 + 41.0 / 60.0 + 10.7 / 3600.0
        val lon = 7.0 + 51.0 / 60.0 + 47.5 / 3600.0
        assertAt("46°41′10.7″ N, 7°51′47.5″ E", lat, lon)
        assertAt("46°41'10.7\" N 7°51'47.5\" E", lat, lon)
        assertAt("46°41’10.7” N, 7°51’47.5” E", lat, lon)
        assertEquals(46.686306, lat, 0.00001)
        assertEquals(7.863194, lon, 0.00001)
    }

    @Test
    fun lv95WithSeparatorsAndInEitherOrder() {
        // ref-79 against the analytic values of its notes (±0.00002°).
        assertAt("2'700'000, 1'100'000", 46.04413, 8.73050, 0.00002)
        assertAt("1170652 2632479", 46.6863, 7.8632, 0.00002)
        assertAt("2’632’479 1’170’652", 46.6863, 7.8632, 0.00002)
        assertAt("2632479, 1170652", 46.6863, 7.8632, 0.00002)
        assertAt("2'632'479,1'170'652", 46.6863, 7.8632, 0.00002)
        // The position is lv95ToWgs84 of the typed values exactly.
        assertEquals(lv95ToWgs84(2_632_479.0, 1_170_652.0), position("1'170'652, 2'632'479"))
    }

    @Test
    fun decimalDegreesWithSigns() {
        assertAt("-33.9249, 18.4241", -33.9249, 18.4241)
        assertAt("+46.5935 +7.9091", 46.5935, 7.9091)
        assertAt("46.5935, 7.9091", 46.5935, 7.9091)
        assertAt("46.7,8", 46.7, 8.0)
        assertAt("−33.9249, −18.4241", -33.9249, -18.4241)
    }

    @Test
    fun decimalDegreesWithHemisphereLettersInEitherOrder() {
        assertAt("40.7128 N, 74.0060 W", 40.7128, -74.006)
        assertAt("7.8632 E, 46.6863 N", 46.6863, 7.8632)
        assertAt("N 46.6863, E 7.8632", 46.6863, 7.8632)
        assertAt("33.5 s 70.5 w", -33.5, -70.5)
        assertAt("46.6863N 7.8632E", 46.6863, 7.8632)
    }

    @Test
    fun decimalDegreesAsTheAppWritesThem() {
        // The `Decimal` text of EARTH-5 (findings c6).
        assertAt("46.6863° N, 7.8632° E", 46.6863, 7.8632)
        assertAt(formatCoords(LatLon(-12.3456, -45.6789), CoordFormat.DECIMAL), -12.3456, -45.6789)
        assertAt("46.6863°, 7.8632°", 46.6863, 7.8632)
    }

    @Test
    fun degreesMinutesSecondsOfTheSouthernAndWesternHemispheres() {
        assertAt("33°30′00.0″ S, 70°30′00.0″ W", -33.5, -70.5)
        assertAt("70°30′00.0″ W, 33°30′00.0″ S", -33.5, -70.5)
        assertAt("S 33° 30′ 00.0″, W 70° 30′ 00.0″", -33.5, -70.5)
    }

    @Test
    fun degreesAndMinutesWithoutSeconds() {
        assertAt("46°41′ N, 7°51′ E", 46.0 + 41.0 / 60.0, 7.0 + 51.0 / 60.0)
        assertAt("46°41.5′ N, 7°51.25′ E", 46.0 + 41.5 / 60.0, 7.0 + 51.25 / 60.0)
    }

    @Test
    fun theAppsOwnTextsReadBack() {
        val interlaken = LatLon(46.6863, 7.8632)
        for (format in CoordFormat.values()) {
            val p = position(formatCoords(interlaken, format))
            assertEquals(format.name, interlaken.lat, p.lat, 0.00002)
            assertEquals(format.name, interlaken.lon, p.lon, 0.00002)
        }
    }

    // --- searched as names -----------------------------------------------------------------------------

    @Test
    fun aLatitudeBeyondTheMapsLimitIsAName() {
        assertName("85.06, 8.0")
        assertName("-85.06, 8.0")
        assertName("85.06 N, 8.0 E")
        assertAt("85.05, 8.0", 85.05, 8.0)
        assertAt("85.0511287798, 8.0", MAX_LATITUDE, 8.0)
        assertName("85.0511287799, 8.0")
    }

    @Test
    fun aLongitudeBeyond180IsAName() {
        assertName("46.7, 180.5")
        assertName("46.7, -180.5")
        assertName("46.7 N, 180.5 W")
        assertAt("46.7, 180.0", 46.7, 180.0)
        assertAt("46.7, -180", 46.7, -180.0)
    }

    @Test
    fun minutesOrSecondsOf60AreAName() {
        assertName("46°60′00.0″ N, 7°51′47.5″ E")
        assertName("46°41′60.0″ N, 7°51′47.5″ E")
        assertName("46°41′10.7″ N, 7°60′47.5″ E")
        assertAt("46°59′59.9″ N, 7°51′47.5″ E", 46.0 + 59.0 / 60.0 + 59.9 / 3600.0, 7.0 + 51.0 / 60.0 + 47.5 / 3600.0)
    }

    @Test
    fun lv95OutsideItsAreaIsAName() {
        assertName("2'700'000, 1'400'000")
        assertName("2'000'000, 1'100'000")
        // Both numbers starting with the same digit name no easting and northing.
        assertName("2'632'479, 2'170'652")
        assertName("1'632'479, 1'170'652")
    }

    @Test
    fun otherTextsAreNames() {
        for (text in listOf(
            "", "   ", "eiger", "46.7", "46.7, 8.0, 9.0", "46.7 N", "46.7 N, 8.0", "46.7, 8.0 E", "46.7 N, 8.0 N",
            "46.7 E, 8.0 W", "-46.7 N, 8.0 E", "46°41′10.7″, 7°51′47.5″", "46°41′10.7″ N", "Nord 46.7, 8.0",
            "46.78.0", "46.7-8.0", "46,7, 8,0", "46.5°30′ N, 7°51′ E", "46°41.5′10″ N, 7°51′47.5″ E", "3800 Interlaken",
            "Route 66", "46.7,, 8.0", "632479, 170652", "26324790, 11706520", "46°41′10.7 N, 7°51′47.5 E"
        )) {
            assertName(text)
        }
    }

    // --- the entry's title ----------------------------------------------------------------------------

    @Test
    fun theTitleRepeatsTheTypedValuesInTheirOwnFormat() {
        assertEquals("2'632'479, 1'170'652", parseCoords("2'632'479, 1'170'652")!!.title)
        assertEquals("46°41′10.7″ N, 7°51′47.5″ E", parseCoords("46°41′10.7″ N, 7°51′47.5″ E")!!.title)
        assertEquals("46.6863° N, 7.8632° E", parseCoords("46.6863° N, 7.8632° E")!!.title)
        assertEquals("1170652 2632479", parseCoords("  1170652   2632479 ")!!.title)
        assertEquals("-33.9249, 18.4241", parseCoords("\t-33.9249, 18.4241\n")!!.title)
    }

    @Test
    fun parsingIsFast() {
        // spec/notes.md: parsing coordinates within 1 ms (BUDGET-4's search budgets leave the rest).
        val texts = listOf("46°41′10.7″ N, 7°51′47.5″ E", "2'632'479, 1'170'652", "46.6863, 7.8632", "kleine scheidegg")
        repeat(2_000) { for (t in texts) parseCoords(t) }
        val start = System.nanoTime()
        val rounds = 1_000
        repeat(rounds) { for (t in texts) parseCoords(t) }
        val perText = (System.nanoTime() - start) / 1e6 / (rounds * texts.size)
        assertTrue("parsing took $perText ms a text", perText < 1.0)
    }
}
