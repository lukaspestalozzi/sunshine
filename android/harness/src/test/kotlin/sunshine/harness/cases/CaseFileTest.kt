package sunshine.harness.cases

import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.core.LatLon
import sunshine.core.TileKey

/** `case.toml` read strictly (design D6.1): every approved case reads, and anything unknown fails naming its field. */
class CaseFileTest {
    private val ref1 = """
        ref = "REF-1"
        description = "Sun position at Interlaken at noon on 21 December"
        rules = ["SKY-1", "SKY-2"]
        kind = "sun-position"
        dem = []

        [input]
        lat = 46.6863
        lon = 7.8632
        date = "2025-12-21"
        time = "12:00 UTC+1"
        zone = "Europe/Zurich"

        [expected]
        azimuth_deg = 173.5
        elevation_deg = 19.7

        [tolerance]
        azimuth_deg = 0.2
        elevation_deg = 0.1
    """.trimIndent()

    private fun malformed(text: String): String = assertThrows(Malformed::class.java) { CaseFile.parse("test", text) }.message!!

    private fun assertNames(message: String, vararg words: String) {
        for (w in words) assertTrue("\"$message\" does not name $w", message.contains(w))
    }

    @Test
    fun everyApprovedCaseReads() {
        val names = TestRoot.approved
        assertEquals(96, names.size)
        val kinds = HashSet<Kind>()
        for (name in names) {
            val case = try {
                CaseFile.read(java.io.File(TestRoot.dir, "spec/cases/$name"))
            } catch (e: Malformed) {
                throw AssertionError("$name: ${e.message}", e)
            }
            assertEquals(name, case.name)
            assertTrue(name, case.expected.isNotEmpty())
            assertEquals(name, case.expected.keys, case.written.keys)
            kinds += case.kind
        }
        assertEquals(Kind.entries.toSet(), kinds)
    }

    @Test
    fun aSunPositionCaseReadsAsWritten() {
        val case = CaseFile.parse("ref-1", ref1)
        assertEquals("REF-1", case.ref)
        assertEquals(listOf("SKY-1", "SKY-2"), case.rules)
        assertEquals(Kind.SUN_POSITION, case.kind)
        assertEquals(emptyList<String>(), case.dem)
        assertNull(case.platforms)
        val zurich = ZoneId.of("Europe/Zurich")
        val noon = ZonedDateTime.of(2025, 12, 21, 12, 0, 0, 0, zurich).toInstant().toEpochMilli()
        assertEquals(SunPositionInput(LatLon(46.6863, 7.8632), LocalDate.of(2025, 12, 21), zurich, noon), case.input)
        assertEquals(mapOf("azimuth_deg" to 173.5, "elevation_deg" to 19.7), case.expected)
        assertEquals(mapOf("azimuth_deg" to 0.2, "elevation_deg" to 0.1), case.tolerance)
        assertNull(case.items)
    }

    @Test
    fun samplesGiveOneHeightPerSample() {
        val case = CaseFile.read(java.io.File(TestRoot.dir, "spec/cases/ref-42-interlaken"))
        assertEquals(Kind.ELEVATION, case.kind)
        val input = case.input as ElevationInput
        assertTrue(input.samples != null)
        val heights = case.expected["sample_heights_m"] as List<*>
        assertEquals(input.samples!!.size, heights.size)
    }

    @Test
    fun anUnknownTopLevelFieldFails() {
        assertNames(malformed(ref1.replace("dem = []", "dem = []\nowner = \"Q\"")), "owner")
    }

    @Test
    fun anUnknownKindFails() {
        assertNames(malformed(ref1.replace("kind = \"sun-position\"", "kind = \"moon-position\"")), "moon-position", "unknown")
    }

    @Test
    fun anUnknownInputFieldFails() {
        assertNames(malformed(ref1.replace("zone = \"Europe/Zurich\"", "zone = \"Europe/Zurich\"\naltitude_m = 560")), "altitude_m")
    }

    @Test
    fun anUnknownExpectedFieldFails() {
        assertNames(malformed(ref1.replace("elevation_deg = 19.7", "elevation_deg = 19.7\nzenith_deg = 70.3")), "zenith_deg")
    }

    @Test
    fun anUnknownToleranceFails() {
        assertNames(malformed(ref1.replace("elevation_deg = 0.1", "elevation_deg = 0.1\nzenith_deg = 0.1")), "zenith_deg")
        assertNames(malformed(ref1.replace("elevation_deg = 0.1", "elevation_deg = 0.1\nevent_minutes = 2")), "event_minutes")
    }

    @Test
    fun aToleranceInTwoFormsOrBelowZeroFails() {
        assertNames(malformed(ref1.replace("elevation_deg = 0.1", "elevation_deg = 0.1\nelevation_deg_percent = 1")), "two forms")
        assertNames(malformed(ref1.replace("elevation_deg = 0.1", "elevation_deg_above = 0.1\nelevation_deg_percent = 1")), "two forms")
        assertNames(malformed(ref1.replace("elevation_deg = 0.1", "elevation_deg = -0.1")), "negative")
        // The two sides of an asymmetric tolerance are one form.
        val asymmetric = CaseFile.parse("test", ref1.replace("elevation_deg = 0.1", "elevation_deg_below = 0.1\nelevation_deg_above = 0.3"))
        assertEquals(Tolerance.Asymmetric(0.1, 0.3), Compare.tolerance("elevation_deg", asymmetric.tolerance))
    }

    @Test
    fun aValueOfTheWrongTypeFailsNamingItsField() {
        assertNames(malformed(ref1.replace("lat = 46.6863", "lat = \"46.6863\"")), "lat")
        assertNames(malformed(ref1.replace("azimuth_deg = 173.5", "azimuth_deg = \"173.5\"")), "azimuth_deg")
        assertNames(malformed(ref1.replace("rules = [\"SKY-1\", \"SKY-2\"]", "rules = \"SKY-1\"")), "rules")
        assertNames(malformed(ref1.replace("lat = 46.6863", "lat = 96.6863")), "lat")
    }

    @Test
    fun aMissingFieldFails() {
        assertNames(malformed(ref1.replace("dem = []\n", "")), "dem")
        assertNames(malformed(ref1.replace("time = \"12:00 UTC+1\"\n", "")), "time")
        assertNames(malformed(ref1.substringBefore("[expected]") + "[expected]\n[tolerance]\n"), "[expected]")
    }

    @Test
    fun aTimeThatTheZoneDoesNotShowFails() {
        assertNames(malformed(ref1.replace("12:00 UTC+1", "12:00 UTC+2")), "12:00 UTC+2")
    }

    @Test
    fun anUnknownTileSetOrPlatformFails() {
        assertNames(malformed(ref1.replace("dem = []", "dem = [\"Interlaken\"]")), "Interlaken")
        assertNames(malformed(ref1.replace("dem = []", "dem = []\nplatforms = [\"windows\"]")), "windows")
        val android = CaseFile.parse("test", ref1.replace("dem = []", "dem = []\nplatforms = [\"android\", \"web\"]"))
        assertEquals(listOf("android", "web"), android.platforms)
    }

    @Test
    fun aTextThatIsNoTomlFails() {
        assertNames(malformed("ref = \"REF-1\"\nkind = "), "TOML")
        assertNames(malformed(ref1.replace("dem = []", "dem = []\nkind = \"sun-position\"")), "TOML")
    }

    @Test
    fun aKindsOwnRulesHold() {
        val periods = """
            ref = ""
            description = "d"
            rules = ["LIGHT-3"]
            kind = "sun-periods"
            dem = []

            [input]
            lat = 46.6863
            lon = 7.8632
            date = "2025-06-21"
            zone = "Europe/Zurich"
            horizon_deg = 5.0

            [expected]
            periods = [["06:00", "21:00"]]

            [tolerance]
            boundary_minutes = 2
            sliver_minutes = 3
        """.trimIndent()
        val case = CaseFile.parse("test", periods)
        assertEquals(1, (case.expected["periods"] as List<*>).size)
        assertNames(malformed(periods.replace("dem = []", "dem = [\"T-INT\"]")), "dem")
        assertNames(malformed(periods.replace("horizon_deg = 5.0\n", "")), "horizon_deg")
        assertNames(malformed(periods.replace("sliver_minutes = 3", "boundary_seconds = 30")), "boundary_minutes", "boundary_seconds")
        assertNames(malformed(periods.replace("[[\"06:00\", \"21:00\"]]", "[[\"06:00\"]]")), "[start, end]")
    }

    @Test
    fun tileKeysAndColoursAreChecked() {
        val text = TestRoot.text("ref-42-interlaken")
        val case = CaseFile.parse("ref-42-interlaken", text)
        val sample = (case.input as ElevationInput).samples!!.first()
        assertTrue(sample.tile.z in 0..24)
        val key = "${sample.tile.z}/${sample.tile.x}/${sample.tile.y}"
        assertNames(malformed(text.replaceFirst("\"$key\"", "\"${sample.tile.z}/-1/${sample.tile.y}\"")), "tile")
        assertEquals(TileKey(sample.tile.z, sample.tile.x, sample.tile.y), sample.tile)
    }
}
