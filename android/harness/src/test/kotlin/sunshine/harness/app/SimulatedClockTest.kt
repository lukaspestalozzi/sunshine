package sunshine.harness.app

import java.time.ZoneId
import java.time.ZonedDateTime
import kotlin.concurrent.thread
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import sunshine.app.platform.Cancellable

/** Each sentence of design D5.3's first bullet, and the rest of the clock's contract. */
class SimulatedClockTest {
    private val start = 1_000_000L

    /** Advances to [target] as the harness does: call, (wait for idle,) call again until S is there. */
    private fun SimulatedClock.advanceFully(target: Long): Int {
        var calls = 0
        while (nowMs() < target || hasDue()) {
            advanceTo(target)
            calls++
        }
        return calls
    }

    @Test
    fun theDefaultStartIsNoonOfTheWinterSolsticeInZurich() {
        val noon = ZonedDateTime.of(2025, 12, 21, 12, 0, 0, 0, ZoneId.of("Europe/Zurich"))
        assertEquals(noon.toInstant().toEpochMilli(), SimulatedClock.DEFAULT_START_MS)
        assertEquals(SimulatedClock.DEFAULT_START_MS, SimulatedClock(SimulatedClock.DEFAULT_START_MS).nowMs())
    }

    // "SimulatedClock holds S and a queue of timers ordered by due instant, then by the order of scheduling."
    @Test
    fun timersAreOrderedByDueInstantThenByTheOrderOfScheduling() {
        val clock = SimulatedClock(start)
        val fired = mutableListOf<String>()
        clock.schedule(300, "c") { fired.add("c") }
        clock.schedule(100, "a1") { fired.add("a1") }
        clock.schedule(200, "b") { fired.add("b") }
        clock.schedule(100, "a2") { fired.add("a2") }
        assertEquals(listOf("a1", "a2", "b", "c"), clock.pending().map { it.label })
        assertEquals(start, clock.nowMs())
        clock.advanceFully(start + 1_000)
        assertEquals(listOf("a1", "a2", "b", "c"), fired)
    }

    // "Nothing fires by itself."
    @Test
    fun nothingFiresByItself() {
        val clock = SimulatedClock(start)
        var fired = 0
        clock.schedule(0, "now") { fired++ }
        clock.schedule(1, "soon") { fired++ }
        Thread.sleep(30)
        assertEquals(0, fired)
        assertEquals(start, clock.nowMs())
        assertTrue(clock.hasDue())
        assertEquals(2, clock.pending().size)
    }

    // "advanceTo(target, stopAt) moves S to the next due instant in (S, target], fires what is due
    // there in order, and returns to the harness, which waits for idle before it calls again."
    @Test
    fun anAdvanceStopsAtEachDueInstantAndReturns() {
        val clock = SimulatedClock(start)
        val fired = mutableListOf<String>()
        clock.schedule(100, "a") { fired.add("a@${clock.nowMs() - start}") }
        clock.schedule(100, "b") { fired.add("b@${clock.nowMs() - start}") }
        clock.schedule(250, "c") { fired.add("c@${clock.nowMs() - start}") }
        clock.schedule(5_000, "beyond") { fired.add("beyond") }

        assertEquals(start + 100, clock.advanceTo(start + 1_000))
        assertEquals(listOf("a@100", "b@100"), fired)
        assertEquals(start + 250, clock.advanceTo(start + 1_000))
        assertEquals(listOf("a@100", "b@100", "c@250"), fired)
        assertEquals(start + 1_000, clock.advanceTo(start + 1_000))
        assertEquals(3, fired.size)
        assertEquals(listOf("beyond"), clock.pending().map { it.label })
    }

    @Test
    fun anAdvanceAlsoStopsAtTheWorldsInstant() {
        val clock = SimulatedClock(start)
        var fired = false
        clock.schedule(500, "timer") { fired = true }
        assertEquals(start + 200, clock.advanceTo(start + 1_000, stopAtMs = start + 200))
        assertFalse(fired)
        // A stop beyond the target, or at S, is no stop.
        assertEquals(start + 500, clock.advanceTo(start + 1_000, stopAtMs = start + 2_000))
        assertTrue(fired)
        assertEquals(start + 1_000, clock.advanceTo(start + 1_000, stopAtMs = start + 500))
    }

    @Test
    fun aTimerDueAtTheTargetFiresWhenSReachesIt() {
        val clock = SimulatedClock(start)
        var fired = false
        clock.schedule(1_000, "at the end") { fired = true }
        assertEquals(start + 1_000, clock.advanceTo(start + 1_000))
        assertTrue(fired)
    }

    // "A timer due at or before S fires while the harness waits for idle."
    @Test
    fun aTimerDueAtSFiresWhileTheHarnessWaitsForIdle() {
        val clock = SimulatedClock(start)
        val fired = mutableListOf<String>()
        clock.schedule(100, "first") {
            fired.add("first")
            clock.schedule(0, "yield") { fired.add("yield@${clock.nowMs() - start}") }
        }
        clock.schedule(100, "second") { fired.add("second") }
        clock.advanceTo(start + 1_000)
        // The timer that "first" scheduled for S fires after "second", which was scheduled before it.
        assertEquals(listOf("first", "second"), fired)
        assertTrue(clock.hasDue())
        assertEquals(1, clock.fireDue())
        assertEquals(listOf("first", "second", "yield@100"), fired)
        assertFalse(clock.hasDue())
        assertEquals(0, clock.fireDue())
    }

    @Test
    fun anAdvanceNeverPassesATimerThatIsDue() {
        val clock = SimulatedClock(start)
        val fired = mutableListOf<String>()
        clock.schedule(100, "first") { clock.schedule(0, "yield") { fired.add("yield@${clock.nowMs() - start}") } }
        clock.advanceTo(start + 1_000)
        // Called again without fireDue: the due timer fires first, at the same S.
        assertEquals(start + 100, clock.advanceTo(start + 1_000))
        assertEquals(listOf("yield@100"), fired)
        assertEquals(start + 1_000, clock.advanceTo(start + 1_000))
    }

    // "More than 100 000 due instants in one advance fail."
    @Test
    fun anAdvanceThatPassesMoreThan100000DueInstantsFails() {
        val clock = SimulatedClock(start)
        fun tick() {
            clock.schedule(1, "runaway") { tick() }
        }
        tick()
        try {
            clock.advanceFully(start + 200_000)
            fail("a runaway timer must fail the advance")
        } catch (e: SimulatedClock.RunawayTimers) {
            assertTrue(e.message!!, e.message!!.contains("more than 100000 due instants"))
            assertTrue(e.message!!, e.message!!.contains("runaway"))
        }
        assertEquals(start + 100_000, clock.nowMs())
    }

    @Test
    fun exactly100000DueInstantsInOneAdvanceAreAllowed() {
        val clock = SimulatedClock(start)
        var ticks = 0
        fun tick() {
            clock.schedule(1, "tick") {
                ticks++
                if (ticks < 100_000) tick()
            }
        }
        tick()
        clock.advanceFully(start + 200_000)
        assertEquals(100_000, ticks)
        assertEquals(start + 200_000, clock.nowMs())
        // A new advance counts again from zero.
        tick()
        clock.advanceFully(start + 200_010)
        assertEquals(100_001, ticks)
    }

    @Test
    fun aCancelledTimerNeverFires() {
        val clock = SimulatedClock(start)
        val fired = mutableListOf<String>()
        var second: Cancellable? = null
        // Scheduled first, fires first: it cancels the other one, which is due at the same instant.
        clock.schedule(100, "canceller") { second?.cancel() }
        second = clock.schedule(100, "second") { fired.add("second") }
        val first = clock.schedule(50, "cancelled") { fired.add("cancelled") }
        first.cancel()
        first.cancel()
        clock.advanceFully(start + 1_000)
        assertEquals(emptyList<String>(), fired)
    }

    @Test
    fun aNegativeDelayIsDueAtS() {
        val clock = SimulatedClock(start)
        clock.schedule(-50, "late") {}
        assertEquals(start, clock.nextDueMs())
        assertTrue(clock.hasDue())
    }

    @Test
    fun sCannotGoBackNorBeSetWhileATimerWaits() {
        val clock = SimulatedClock(start)
        clock.set(start + 10)
        assertEquals(start + 10, clock.nowMs())
        try {
            clock.advanceTo(start)
            fail("S cannot go back")
        } catch (_: IllegalArgumentException) {
        }
        clock.schedule(5, "waiting") {}
        try {
            clock.set(start + 20)
            fail("S cannot be set while a timer waits")
        } catch (_: IllegalStateException) {
        }
    }

    @Test
    fun aTimerThatThrowsLeavesTheOthersQueued() {
        val clock = SimulatedClock(start)
        val fired = mutableListOf<String>()
        clock.schedule(100, "broken") { error("the app's timer failed") }
        clock.schedule(100, "after") { fired.add("after") }
        try {
            clock.advanceTo(start + 1_000)
            fail("the exception reaches the harness")
        } catch (e: IllegalStateException) {
            assertEquals("the app's timer failed", e.message)
        }
        assertEquals(listOf("after"), clock.pending().map { it.label })
        clock.fireDue()
        assertEquals(listOf("after"), fired)
    }

    @Test
    fun timersMayBeScheduledFromAnyThread() {
        val clock = SimulatedClock(start)
        val threads = (1..8).map { n -> thread { repeat(500) { clock.schedule(n.toLong(), "t$n") {} } } }
        threads.forEach { it.join() }
        assertEquals(4_000, clock.pending().size)
        assertEquals(4_000, clock.pending().map { it.sequence }.toSet().size)
    }

    @Test
    fun theZoneIsKeptUntilItIsRefreshed() {
        var device = ZoneId.of("Europe/Zurich")
        val clock = SimulatedClock(start) { device }
        device = ZoneId.of("America/New_York")
        assertEquals(ZoneId.of("Europe/Zurich"), clock.zone())
        clock.refreshZone()
        assertEquals(ZoneId.of("America/New_York"), clock.zone())
    }

    @Test
    fun theStopwatchIsRealTimeAndMovesNoS() {
        val clock = SimulatedClock(start)
        val watch = clock.stopwatch()
        Thread.sleep(15)
        assertTrue(watch.elapsedMs() >= 14.0)
        assertEquals(start, clock.nowMs())
        assertNull(clock.nextDueMs())
    }
}
