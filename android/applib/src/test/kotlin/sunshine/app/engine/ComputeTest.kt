package sunshine.app.engine

import java.util.concurrent.CancellationException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import sunshine.app.data.FakeClock
import sunshine.app.testhook.Computation
import sunshine.app.testhook.ComputationKind
import sunshine.core.Cancel

/**
 * The compute jobs (design D4.8, D5.3): the threads and OVL-7's share, the selected time first,
 * cancellation, results and errors, the hook's starts and ends, and nothing after `close()`. The
 * pool is [ManualTasks]: a job runs when the test runs it, on the test's thread.
 */
class ComputeTest {
    private val clock = FakeClock()
    private val hook = EngineHook()

    private fun compute(cores: Int): Pair<Compute, ManualTasks> {
        val tasks = ManualTasks()
        return Compute(EnginePlatform(tasks, cores = cores, clock = clock, hook = hook)) to tasks
    }

    @Test
    fun threadsAreOneFewerThanTheCoresAndTheBackgroundHalfOfThem() {
        val cases = listOf(1 to (1 to 1), 2 to (1 to 1), 3 to (2 to 1), 4 to (3 to 1), 5 to (4 to 2), 8 to (7 to 3), 9 to (8 to 4))
        for ((cores, expected) in cases) {
            val (c, _) = compute(cores)
            assertEquals("threads with $cores cores", expected.first, c.threads)
            assertEquals("background threads with $cores cores", expected.second, c.backgroundThreads)
        }
    }

    @Test
    fun aJobStartsAtOnceWhileAThreadIsFreeAndItsResultReachesDone() {
        val (c, tasks) = compute(4)
        var got: Int? = null
        c.run("one", Priority.SELECTED, { 41 + 1 }) { got = it }
        assertEquals(listOf("one"), tasks.labels())
        assertEquals(null, got)
        tasks.job("one").run()
        assertEquals(42, got)
    }

    @Test
    fun theSelectedTimeMayUseEveryThreadAndTheBackgroundHalf() {
        val (c, tasks) = compute(8)
        repeat(5) { i -> c.run("day $i", Priority.BACKGROUND, { i }) {} }
        assertEquals("3 of the 7 threads for the day", listOf("day 0", "day 1", "day 2"), tasks.labels())
        repeat(5) { i -> c.run("selected $i", Priority.SELECTED, { i }) {} }
        assertEquals(
            "the selected time takes the 4 threads left; its fifth waits",
            listOf("day 0", "day 1", "day 2", "selected 0", "selected 1", "selected 2", "selected 3"),
            tasks.labels()
        )
        assertEquals(listOf("selected 4", "day 3", "day 4"), c.waiting())
        tasks.job("day 0").run()
        assertEquals("a freed day thread goes to the waiting selected job first", "selected 4", tasks.labels().last())
        tasks.job("selected 0").run()
        assertEquals("with nothing selected waiting, the day takes its third thread", "day 3", tasks.labels().last())
        tasks.job("selected 1").run()
        assertEquals("the day keeps at most 3 threads", 9, tasks.handed.size)
        tasks.job("day 1").run()
        assertEquals("day 4", tasks.labels().last())
    }

    @Test
    fun withOneThreadTheSelectedTimeGoesBeforeTheWaitingDay() {
        val (c, tasks) = compute(2)
        c.run("selected A", Priority.SELECTED, { "A" }) {}
        c.run("day 1", Priority.BACKGROUND, { "1" }) {}
        c.run("day 2", Priority.BACKGROUND, { "2" }) {}
        c.run("selected B", Priority.SELECTED, { "B" }) {}
        assertEquals(listOf("selected A"), tasks.labels())
        tasks.job("selected A").run()
        tasks.job("selected B").run()
        tasks.job("day 1").run()
        tasks.job("day 2").run()
        assertEquals(listOf("selected A", "selected B", "day 1", "day 2"), tasks.labels())
    }

    @Test
    fun withOneThreadTheSelectedTimeStartsBesideARunningDayJob() {
        // Two cores: one compute thread, which the day may hold (OVL-7: the day never slows the selected time).
        val (c, tasks) = compute(2)
        c.run("day 1", Priority.BACKGROUND, { "1" }) {}
        c.run("selected A", Priority.SELECTED, { "A" }) {}
        c.run("selected B", Priority.SELECTED, { "B" }) {}
        c.run("day 2", Priority.BACKGROUND, { "2" }) {}
        assertEquals("the selected time does not wait for the day's job", listOf("day 1", "selected A"), tasks.labels())
        assertEquals(listOf("selected B", "day 2"), c.waiting())
        tasks.job("day 1").run()
        assertEquals("the selected time's second job waits for its first", listOf("day 1", "selected A"), tasks.labels())
        tasks.job("selected A").run()
        tasks.job("selected B").run()
        tasks.job("day 2").run()
        assertEquals(listOf("day 1", "selected A", "selected B", "day 2"), tasks.labels())
    }

    @Test
    fun aCancelledJobThatWaitsNeverRuns() {
        val (c, tasks) = compute(2)
        c.run("first", Priority.SELECTED, { 1 }) {}
        var ran = false
        var delivered = false
        val handle = c.run("second", Priority.SELECTED, { ran = true }) { delivered = true }
        c.run("third", Priority.SELECTED, { 3 }) {}
        handle.cancel()
        assertEquals(listOf("third"), c.waiting())
        tasks.job("first").run()
        tasks.job("third").run()
        assertEquals(listOf("first", "third"), tasks.labels())
        assertFalse(ran)
        assertFalse(delivered)
    }

    @Test
    fun aRunningJobSeesItsCancelAndItsResultIsDropped() {
        val (c, tasks) = compute(2)
        var seen: Boolean? = null
        var delivered = false
        lateinit var handle: sunshine.app.platform.Cancellable
        handle = c.run("long", Priority.SELECTED, { cancel ->
            assertFalse(cancel.cancelled())
            handle.cancel()
            seen = cancel.cancelled()
            7
        }) { delivered = true }
        c.run("next", Priority.SELECTED, { 8 }) {}
        tasks.job("long").run()
        assertEquals(true, seen)
        assertFalse("a cancelled job's result is dropped", delivered)
        assertEquals("its thread is free for the next", listOf("long", "next"), tasks.labels())
    }

    @Test
    fun aJobCancelledBeforeItsWorkBeginsDoesNotRunIt() {
        val (c, tasks) = compute(4)
        var ran = false
        val handle = c.run("soon", Priority.SELECTED, { ran = true }) {}
        handle.cancel()
        tasks.job("soon").run()
        assertFalse(ran)
    }

    @Test
    fun theCancellationExceptionOfACancelledJobIsDropped() {
        val (c, tasks) = compute(4)
        var failed: Throwable? = null
        lateinit var handle: sunshine.app.platform.Cancellable
        handle = c.run("horizon", Priority.SELECTED, JobOptions(failed = { failed = it }), { cancel ->
            handle.cancel()
            if (cancel.cancelled()) throw CancellationException("horizon cancelled")
        }) { fail("no result after a cancel") }
        tasks.job("horizon").run()
        assertEquals(null, failed)
    }

    @Test
    fun anErrorOfARunningJobReachesFailedOrIsThrownOnTheMainThread() {
        val (c, tasks) = compute(4)
        val error = IllegalStateException("broken")
        var failed: Throwable? = null
        c.run("with failed", Priority.SELECTED, JobOptions<Int>(failed = { failed = it }), { throw error }) { fail("no result") }
        tasks.job("with failed").run()
        assertSame(error, failed)

        c.run("without failed", Priority.SELECTED, { throw error }) { fail("no result") }
        try {
            tasks.job("without failed").run()
            fail("the error was swallowed")
        } catch (e: IllegalStateException) {
            assertSame(error, e)
        }
        c.run("after", Priority.SELECTED, { 1 }) {}
        assertEquals("the thread of a failed job is free", "after", tasks.labels().last())
    }

    @Test
    fun anErrorOtherThanCancellationIsThrownAlsoWhenCancelled() {
        val (c, tasks) = compute(4)
        lateinit var handle: sunshine.app.platform.Cancellable
        handle = c.run("bad", Priority.SELECTED, JobOptions<Unit>(failed = { fail("a cancelled job's failure is not delivered") }), {
            handle.cancel()
            throw IllegalArgumentException("a defect")
        }) {}
        try {
            tasks.job("bad").run()
            fail("the defect was swallowed")
        } catch (e: IllegalArgumentException) {
            assertEquals("a defect", e.message)
        }
    }

    @Test
    fun theHookHearsTheStartAndTheEndOfAComputation() {
        val (c, tasks) = compute(4)
        val step = Computation(ComputationKind.SUN_AND_SHADE, day = "d", stepMs = 1000)
        c.run("step", Priority.BACKGROUND, JobOptions(step, ended = { unknown: Boolean -> step.copy(unknownCells = unknown) }), {
            clock.now += 5
            true
        }) {}
        assertTrue("not started while it waits for its thread", hook.events.isEmpty())
        val before = clock.now
        tasks.job("step").run()
        assertEquals(
            listOf(
                EngineHook.Event(step, before, true, null, Thread.currentThread().name),
                EngineHook.Event(step.copy(unknownCells = true), before + 5, false, true, Thread.currentThread().name)
            ),
            hook.events
        )
    }

    @Test
    fun theHookHearsAnAbandonedComputationAndNothingOfOneThatNeverBegan() {
        val (c, tasks) = compute(2)
        val horizon = Computation(ComputationKind.HORIZON)
        lateinit var first: sunshine.app.platform.Cancellable
        first = c.run("horizon 1", Priority.SELECTED, JobOptions(horizon), { first.cancel() }) {}
        val second = c.run("horizon 2", Priority.SELECTED, JobOptions(horizon), {}) {}
        val third = c.run("horizon 3", Priority.SELECTED, JobOptions(horizon), {}) {}
        third.cancel()
        tasks.job("horizon 1").run()
        second.cancel()
        tasks.job("horizon 2").run()
        assertEquals(listOf(true to null, false to false), hook.events.map { it.started to it.finished })
        assertEquals(listOf("horizon 1", "horizon 2"), tasks.labels())
    }

    @Test
    fun noWorkStartsAndNoResultArrivesAfterClose() {
        val (c, tasks) = compute(2)
        var delivered = 0
        var ran = 0
        c.run("running", Priority.SELECTED, { cancel ->
            ran++
            cancel.cancelled()
        }) { delivered++ }
        c.run("waiting", Priority.SELECTED, { ran++ }) { delivered++ }
        c.close()
        assertEquals(emptyList<String>(), c.waiting())
        val late = c.run("late", Priority.SELECTED, { ran++ }) { delivered++ }
        late.cancel()
        tasks.job("running").run()
        assertEquals(listOf("running"), tasks.labels())
        assertEquals("the running job's work saw its cancel and nothing ran after", 0, ran)
        assertEquals(0, delivered)
    }

    @Test
    fun aJobsCancelIsSeenByItsWorkWhileTheGraphCloses() {
        val (c, tasks) = compute(4)
        var seen: Cancel? = null
        c.run("watch", Priority.SELECTED, { cancel -> seen = cancel }) {}
        tasks.job("watch").run()
        assertFalse(seen!!.cancelled())
        c.close()
        assertTrue("the work's cancel says so once the graph closes", seen!!.cancelled())
    }

    @Test
    fun theNextJobIsHandedOverBeforeTheEndedOneStopsCounting() {
        val (c, tasks) = compute(2)
        var labelsAtDone: List<String>? = null
        c.run("first", Priority.SELECTED, { 1 }) { labelsAtDone = tasks.busy.labels() }
        c.run("second", Priority.SELECTED, { 2 }) {}
        assertEquals("a job that waits for a thread does not count", listOf("first"), tasks.busy.labels())
        tasks.job("first").run()
        assertEquals(listOf("first", "second"), labelsAtDone)
        assertEquals(listOf("second"), tasks.busy.labels())
    }
}
