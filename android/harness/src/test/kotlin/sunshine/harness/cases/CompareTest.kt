package sunshine.harness.cases

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** README 2.7's comparisons at their edges: exactly on the tolerance passes, just beyond it fails (QA-4). */
class CompareTest {
    /** A step clearly beyond the 10⁻⁹ that README 2.7 allows for floating point, and below any tolerance of a case. */
    private val beyond = 1e-6

    @Test
    fun anAbsoluteToleranceHoldsExactlyAtItsEdgeAndNotBeyond() {
        val t = Tolerance.Absolute(0.2)
        assertTrue(Compare.number(173.7, 173.5, t))
        assertTrue(Compare.number(173.3, 173.5, t))
        assertFalse(Compare.number(173.7 + beyond, 173.5, t))
        assertFalse(Compare.number(173.3 - beyond, 173.5, t))
    }

    @Test
    fun exactMeansEqualWithinTheFloatingPointSlackOnly() {
        val exact = Tolerance.Absolute(0.0)
        assertTrue(Compare.number(0.1 + 0.2, 0.3, exact))
        assertTrue(Compare.number(2.0 + 0.9e-9, 2.0, exact))
        assertFalse(Compare.number(2.0 + 1.1e-9, 2.0, exact))
        assertFalse(Compare.number(2.0 + beyond, 2.0, exact))
    }

    @Test
    fun anAsymmetricToleranceHoldsEachSideOnItsOwn() {
        // elevation_m_below = 1, elevation_m_above = 30: from expected − 1 to expected + 30.
        val t = Tolerance.Asymmetric(below = 1.0, above = 30.0)
        assertTrue(Compare.number(99.0, 100.0, t))
        assertTrue(Compare.number(130.0, 100.0, t))
        assertFalse(Compare.number(99.0 - beyond, 100.0, t))
        assertFalse(Compare.number(130.0 + beyond, 100.0, t))
        // A side the case does not give is exact.
        val onlyAbove = Tolerance.Asymmetric(below = 0.0, above = 5.0)
        assertTrue(Compare.number(105.0, 100.0, onlyAbove))
        assertFalse(Compare.number(100.0 - beyond, 100.0, onlyAbove))
    }

    @Test
    fun aPercentToleranceIsAShareOfTheExpectedValue() {
        val t = Tolerance.Percent(1.0)
        assertTrue(Compare.number(202.0, 200.0, t))
        assertTrue(Compare.number(198.0, 200.0, t))
        assertFalse(Compare.number(202.0 + beyond, 200.0, t))
        // Of the magnitude for a negative expected value.
        assertTrue(Compare.number(-198.0, -200.0, t))
        assertFalse(Compare.number(-197.9, -200.0, t))
    }

    @Test
    fun azimuthsAreComparedAroundTheCircle() {
        val t = Tolerance.Absolute(0.2)
        assertTrue(Compare.number(359.9, 0.1, t, circular = true))
        assertTrue(Compare.number(0.1, 359.9, t, circular = true))
        assertFalse(Compare.number(359.9 - beyond, 0.1, t, circular = true))
        assertFalse(Compare.number(359.9, 0.1, t))
        assertEquals(-0.2, Compare.aroundTheCircle(359.9, 0.1), 1e-9)
        assertEquals(180.0, Compare.aroundTheCircle(0.0, 180.0), 0.0)
        assertEquals(180.0, Compare.aroundTheCircle(180.0, 0.0), 0.0)
        assertEquals(10.0, Compare.aroundTheCircle(-350.0, 0.0), 1e-9)
    }

    @Test
    fun anUnknownValueNeverPasses() {
        assertFalse(Compare.number(Double.NaN, 1.0, Tolerance.Absolute(1e9)))
        assertFalse(Compare.number(Double.NaN, 1.0, Tolerance.Percent(100.0)))
        assertFalse(Compare.number(Double.POSITIVE_INFINITY, 1.0, Tolerance.Absolute(1e9)))
    }

    @Test
    fun instantsAreComparedInTheToleranceUnit() {
        val minute = 60_000L
        assertTrue(Compare.instant(2 * minute, 0, 2.0, minute))
        assertFalse(Compare.instant(2 * minute + 1, 0, 2.0, minute))
        assertTrue(Compare.instant(-2 * minute, 0, 2.0, minute))
        assertTrue(Compare.instant(0, 0, 0.0, minute))
        assertFalse(Compare.instant(1, 0, 0.0, minute))
        assertTrue(Compare.instant(30_000, 0, 30.0, 1_000))
    }

    @Test
    fun aShownMinuteRoundsAnExactHalfUp() {
        val minute = 60_000L
        assertEquals(0L, Compare.toMinute(29_999))
        assertEquals(minute, Compare.toMinute(30_000))
        assertEquals(minute, Compare.toMinute(89_999))
        assertEquals(0L, Compare.toMinute(-30_000))
        assertEquals(-minute, Compare.toMinute(-30_001))
    }

    @Test
    fun theToleranceOfAFieldIsTheFormTheCaseGives() {
        assertEquals(Tolerance.Absolute(0.2), Compare.tolerance("azimuth_deg", mapOf("azimuth_deg" to 0.2)))
        assertEquals(Tolerance.Percent(1.0), Compare.tolerance("m_per_pt", mapOf("m_per_pt_percent" to 1.0)))
        assertEquals(Tolerance.Asymmetric(0.0, 30.0), Compare.tolerance("elevation_m", mapOf("elevation_m_above" to 30.0)))
        assertEquals(
            Tolerance.Asymmetric(1.0, 30.0),
            Compare.tolerance(
                "elevation_m",
                mapOf(
                    "elevation_m_below" to 1.0,
                    "elevation_m_above" to 30.0
                )
            )
        )
        assertEquals(Tolerance.Absolute(0.0), Compare.tolerance("elevation_deg", mapOf("azimuth_deg" to 0.2)))
    }

    @Test
    fun theReportNamesTheToleranceAsTheCaseWritesIt() {
        assertEquals(0.2, Compare.written("azimuth_deg", mapOf("azimuth_deg" to 0.2)))
        assertEquals("exact", Compare.written("elevation_deg", mapOf("azimuth_deg" to 0.2)))
        assertEquals(
            mapOf("elevation_m_below" to 1.0, "elevation_m_above" to 30.0),
            Compare.written("elevation_m", mapOf("elevation_m_below" to 1.0, "elevation_m_above" to 30.0))
        )
        assertEquals(mapOf("m_per_pt_percent" to 1.0), Compare.written("m_per_pt", mapOf("m_per_pt_percent" to 1.0)))
    }

    @Test
    fun aFailedValueNamesItsFieldExpectedAndActualValueAndTolerance() {
        val failure = ValueFailure("azimuth_deg", 173.5, 174.01, 0.2)
        assertEquals("azimuth_deg: expected 173.5, actual 174.01, tolerance 0.2", failure.toString())
        assertEquals(mapOf("field" to "azimuth_deg", "expected" to 173.5, "actual" to 174.01, "tolerance" to 0.2), failure.entry())
        assertEquals(
            "states[1]: expected \"sun\", actual \"shade\", tolerance \"exact\"",
            ValueFailure("states[1]", "sun", "shade", "exact").toString()
        )
    }
}
