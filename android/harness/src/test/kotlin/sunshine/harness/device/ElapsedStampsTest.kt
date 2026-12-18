package sunshine.harness.device

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The elapsed times of the emulator's test positions (round 7: never in the future; round 6: they move with S). */
class ElapsedStampsTest {
    private val ms = 1_000_000L
    private val s0 = 1_766_314_800_000L

    @Test
    fun aFirstPositionLiesBeforeTheDevicesElapsedTime() {
        val stamps = ElapsedStamps()
        val real = 300_000 * ms
        val first = stamps.position(s0 + 1_000, real)
        assertEquals(real - ElapsedStamps.BACK_NS, first.elapsedNs)
        assertEquals(0L, first.waitNs)
    }

    @Test
    fun positionsOneSecondOfSApartInAFewMsOfRealTimeAreOneSecondApartAndNotInTheFuture() {
        // Round 7: the stamp of the second position, 0.5 s of S after the first in 10 ms of real time, lay in the future.
        val stamps = ElapsedStamps()
        var real = 300_000 * ms
        val a = stamps.position(s0 + 1_000, real)
        real += 10 * ms
        val b = stamps.position(s0 + 1_500, real)
        real += 8 * ms
        val c = stamps.position(s0 + 1_900, real)
        real += 12 * ms
        val d = stamps.position(s0 + 3_900, real)
        assertEquals(500 * ms, b.elapsedNs - a.elapsedNs)
        assertEquals(900 * ms, c.elapsedNs - a.elapsedNs)
        assertEquals(2_000 * ms, d.elapsedNs - c.elapsedNs)
        for (stamp in listOf(a, b, c, d)) {
            assertTrue(stamp.elapsedNs <= real)
            assertEquals(0L, stamp.waitNs)
        }
    }

    @Test
    fun aLongGapOfSIsStampedAsTheCapWhichTheRequestsIntervalLiesWellWithin() {
        val stamps = ElapsedStamps()
        val real = 300_000 * ms
        val a = stamps.position(s0, real)
        val b = stamps.position(s0 + 3 * 3_600_000, real + ms)
        assertEquals(ElapsedStamps.CAP_NS, b.elapsedNs - a.elapsedNs)
        assertTrue(ElapsedStamps.CAP_NS >= 2 * 1_000 * ms)
        assertTrue(b.elapsedNs <= real + ms)
    }

    @Test
    fun aStampThatWouldLieInTheFutureAsksForARealWait() {
        // A device booted 2 s ago: the first position is stamped at the earliest, the second 5 s later.
        val stamps = ElapsedStamps()
        val real = 2_000 * ms
        val a = stamps.position(s0, real)
        assertEquals(ElapsedStamps.MIN_NS, a.elapsedNs)
        val b = stamps.position(s0 + 60_000, real + 20 * ms)
        assertEquals(ElapsedStamps.MIN_NS + ElapsedStamps.CAP_NS, b.elapsedNs)
        assertEquals(b.elapsedNs - (real + 20 * ms), b.waitNs)
        assertTrue(b.waitNs in 1..ElapsedStamps.CAP_NS)
    }

    @Test
    fun sStandingStillOrGoingBackGivesTheSameStamp() {
        val stamps = ElapsedStamps()
        val real = 300_000 * ms
        val a = stamps.position(s0 + 5_000, real)
        val b = stamps.position(s0 + 5_000, real + ms)
        val c = stamps.position(s0 + 4_000, real + 2 * ms)
        assertEquals(a.elapsedNs, b.elapsedNs)
        assertEquals(a.elapsedNs, c.elapsedNs)
    }

    @Test
    fun aLastKnownPositionLiesItsAgeBeforeAndDoesNotCountAsAPosition() {
        val stamps = ElapsedStamps()
        val real = 600_000 * ms
        val known = stamps.lastKnown(s0, 5 * 60_000, real)
        assertEquals(real - ElapsedStamps.BACK_NS - 5 * 60_000 * ms, known)
        // The first position after it is a first one: stamped BACK before the device's time.
        val first = stamps.position(s0 + 1_000, real + 50 * ms)
        assertEquals(real + 50 * ms - ElapsedStamps.BACK_NS, first.elapsedNs)
        assertTrue(known < first.elapsedNs)
        // An age longer than the device has run gives the earliest stamp.
        assertEquals(ElapsedStamps.MIN_NS, stamps.lastKnown(s0 + 1_000, 3_600_000, real + 60 * ms))
    }

    @Test
    fun aLastKnownPositionAfterPositionsIsNeverInTheFuture() {
        val stamps = ElapsedStamps()
        val real = 1_000 * ms
        stamps.position(s0, real)
        // The next position would be stamped 5 s on, after the device's time: the last known stays before it.
        val known = stamps.lastKnown(s0 + 60_000, 0, real + ms)
        assertTrue(known <= real + ms)
    }

    @Test
    fun aResetMakesTheNextPositionAFirstOne() {
        val stamps = ElapsedStamps()
        stamps.position(s0, 300_000 * ms)
        stamps.reset()
        val again = stamps.position(s0 + 10 * 60_000, 400_000 * ms)
        assertEquals(400_000 * ms - ElapsedStamps.BACK_NS, again.elapsedNs)
    }
}
