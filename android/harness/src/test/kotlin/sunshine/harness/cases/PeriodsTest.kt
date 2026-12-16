package sunshine.harness.cases

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** The matching of sun periods of README 3.4, with its boundary tolerance and its sliver allowance (LIGHT-3). */
class PeriodsTest {
    private val minute = 60_000L

    /** Periods written in minutes of the day. */
    private fun p(vararg m: Int) = m.toList().chunked(2).map { (a, b) -> Period(a * minute, b * minute) }

    @Test
    fun theSameNumberOfPeriodsEachBoundaryWithinTheTolerance() {
        val boundary = 2.0 * minute
        assertTrue(Periods.match(p(360, 1260), p(362, 1258), boundary, null))
        assertFalse(Periods.match(p(360, 1260), p(363, 1260), boundary, null))
        assertFalse(Periods.match(p(360, 1260), p(360, 1262).map { Period(it.startMs, it.endMs + 1) }, boundary, null))
        assertFalse(Periods.match(p(360, 700, 720, 1260), p(360, 1260), boundary, null))
        assertTrue(Periods.match(emptyList(), emptyList(), 0.0, null))
        assertTrue(Periods.strict(p(600, 660), p(600, 660), 0.0))
        assertFalse(Periods.strict(p(600, 660), listOf(Period(600 * minute + 1, 660 * minute)), 0.0))
    }

    @Test
    fun aSliverMayBeRemovedInEitherList() {
        val boundary = 2.0 * minute
        val sliver = 3.0 * minute
        // A period of 2 min in the computed list.
        assertTrue(Periods.match(p(360, 700, 800, 802, 900, 1260), p(360, 700, 900, 1260), boundary, sliver))
        // ... or in the expected one.
        assertTrue(Periods.match(p(360, 700, 900, 1260), p(360, 700, 800, 802, 900, 1260), boundary, sliver))
        // A period of 3 min is no sliver.
        assertFalse(Periods.match(p(360, 700, 800, 803, 900, 1260), p(360, 700, 900, 1260), boundary, sliver))
        // Without the allowance nothing is removed.
        assertFalse(Periods.match(p(360, 700, 800, 802, 900, 1260), p(360, 700, 900, 1260), boundary, null))
    }

    @Test
    fun twoPeriodsWithAShortGapMayBeJoined() {
        val boundary = 2.0 * minute
        val sliver = 3.0 * minute
        assertTrue(Periods.match(p(360, 700, 702, 1260), p(360, 1260), boundary, sliver))
        assertTrue(Periods.match(p(360, 1260), p(360, 700, 702, 1260), boundary, sliver))
        assertFalse(Periods.match(p(360, 700, 703, 1260), p(360, 1260), boundary, sliver))
        // Joining and removing combine, in any order.
        assertTrue(Periods.match(p(360, 700, 702, 1000, 1100, 1101), p(360, 1000), boundary, sliver))
    }

    @Test
    fun theVariantsAreEveryListTheTwoStepsReach() {
        val variants = Periods.variants(p(0, 1, 2, 10), 3.0 * minute)
        // Itself; without the first; joined; and the joined one has no sliver left.
        assertEquals(setOf(p(0, 1, 2, 10), p(2, 10), p(0, 10)), variants)
    }

    @Test
    fun aListWithMoreVariantsThanAnyCaseWritesStopsTheMatch() {
        val slivers = (0 until 40).flatMap { listOf(it * 10, it * 10 + 1) }.toIntArray()
        assertThrows(IllegalStateException::class.java) { Periods.variants(p(*slivers), 3.0 * minute) }
    }
}
