package sunshine.app.platform

import android.os.Handler
import android.os.Looper
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

@RunWith(RobolectricTestRunner::class)
class RealTasksTest {
    private val made = mutableListOf<RealTasks>()

    private fun tasks(cores: Int = 4) = RealTasks(cores, Handler(Looper.getMainLooper())).also { made.add(it) }

    @After
    fun shutDown() {
        made.forEach { it.shutdown() }
    }

    @Test
    fun theComputePoolHasOneThreadLessThanTheCoresAndAtLeastOne() {
        assertEquals(3, tasks(4).computeThreads)
        assertEquals(1, tasks(2).computeThreads)
        assertEquals(1, tasks(1).computeThreads)
    }

    @Test
    fun withOneComputeThreadASecondComputeJobRunsBesideTheFirst() {
        // Compute starts the selected time's job beside a running background job (OVL-7).
        val tasks = tasks(2)
        val release = CountDownLatch(1)
        val second = CountDownLatch(1)
        tasks.compute("day", { release.await(10, TimeUnit.SECONDS) }) {}
        tasks.compute("selected", { second.countDown() }) {}
        try {
            assertTrue("the second job ran while the first held its thread", second.await(5, TimeUnit.SECONDS))
        } finally {
            release.countDown()
        }
    }

    @Test
    fun computeRunsOffTheMainThreadAndDeliversOnIt() {
        val tasks = tasks()
        val mainThread = Thread.currentThread()
        var workThread: Thread? = null
        var doneThread: Thread? = null
        var result: Result<Int>? = null
        tasks.compute("answer", {
            workThread = Thread.currentThread()
            42
        }) {
            doneThread = Thread.currentThread()
            result = it
        }
        runMainUntil { result != null }
        assertEquals(42, result!!.getOrThrow())
        assertNotEquals(mainThread, workThread)
        assertSame(mainThread, doneThread)
        assertEquals(0, tasks.busy.count())
    }

    @Test
    fun aTaskCountsAsBusyUntilItsResultHasBeenDelivered() {
        val tasks = tasks()
        val release = CountDownLatch(1)
        var delivered = false
        tasks.compute("slow", { release.await(10, TimeUnit.SECONDS) }) { delivered = true }
        assertEquals(listOf("slow"), tasks.busy.labels())
        release.countDown()
        // The work has ended on its thread; its result waits on the main thread's queue: still busy.
        val deadline = System.nanoTime() + 5_000_000_000
        while (shadowOf(Looper.getMainLooper()).isIdle && System.nanoTime() < deadline) Thread.sleep(1)
        assertFalse(delivered)
        assertEquals(listOf("slow"), tasks.busy.labels())
        runMainUntil { delivered }
        assertEquals(0, tasks.busy.count())
    }

    @Test
    fun anExceptionOfTheWorkReachesDone() {
        val tasks = tasks()
        var result: Result<Int>? = null
        tasks.io<Int>("broken", { throw IllegalStateException("broken file") }) { result = it }
        runMainUntil { result != null }
        val error = result!!.exceptionOrNull()
        assertTrue(error is IllegalStateException)
        assertEquals("broken file", error!!.message)
        assertEquals(0, tasks.busy.count())
    }

    @Test
    fun aTaskCancelledBeforeItStartsNeverRunsAndStopsCounting() {
        val tasks = tasks(cores = 2)
        // Every thread of the pool held: the compute threads and the one more for the selected time (OVL-7).
        val first = (0..tasks.computeThreads).map { "first $it" }
        val release = CountDownLatch(1)
        val started = CountDownLatch(first.size)
        var firstDone = 0
        for (label in first) {
            tasks.compute(label, {
                started.countDown()
                release.await(10, TimeUnit.SECONDS)
            }) { firstDone++ }
        }
        assertTrue(started.await(5, TimeUnit.SECONDS))
        val ran = AtomicBoolean(false)
        var secondDone = false
        val second = tasks.compute("second", { ran.set(true) }) { secondDone = true }
        assertEquals(first + "second", tasks.busy.labels())
        second.cancel()
        assertEquals(first, tasks.busy.labels())
        release.countDown()
        runMainUntil { firstDone == first.size }
        runMainFor(100)
        assertFalse(ran.get())
        assertFalse(secondDone)
        assertEquals(0, tasks.busy.count())
    }

    @Test
    fun aCancelledTasksResultIsDroppedButItsErrorIsNot() {
        val tasks = tasks()
        val release = CountDownLatch(1)
        val started = CountDownLatch(2)
        var sawCancel = false
        var resultDone = false
        var errorResult: Result<Int>? = null
        val value =
            tasks.compute("value", { cancel ->
                started.countDown()
                release.await(10, TimeUnit.SECONDS)
                sawCancel = cancel.cancelled()
                7
            }) { resultDone = true }
        val error =
            tasks.compute<Int>("error", {
                started.countDown()
                release.await(10, TimeUnit.SECONDS)
                throw IllegalArgumentException("bug")
            }) { errorResult = it }
        assertTrue(started.await(5, TimeUnit.SECONDS))
        value.cancel()
        error.cancel()
        release.countDown()
        runMainUntil { errorResult != null && tasks.busy.count() == 0 }
        assertTrue(sawCancel)
        assertFalse(resultDone)
        assertTrue(errorResult!!.exceptionOrNull() is IllegalArgumentException)
    }

    @Test
    fun aThreadThatWaitsIsNotBusy() {
        val tasks = tasks()
        val waiting = CountDownLatch(1)
        val answer = CountDownLatch(1)
        var done = false
        tasks.compute("horizon", {
            tasks.waiting("tile 12/2137/1445") {
                waiting.countDown()
                answer.await(10, TimeUnit.SECONDS)
            }
        }) { done = true }
        assertTrue(waiting.await(5, TimeUnit.SECONDS))
        val snapshot = tasks.busy.snapshot()
        assertEquals(0, snapshot.count)
        assertEquals(listOf("horizon: waiting for tile 12/2137/1445"), snapshot.waiting)
        answer.countDown()
        runMainUntil { done }
        assertEquals(0, tasks.busy.count())
        assertEquals(emptyList<String>(), tasks.busy.snapshot().waiting)
    }

    @Test
    fun waitingOutsideATaskOnlyRunsTheBlock() {
        val tasks = tasks()
        assertNull(tasks.busy.current())
        assertEquals(5, tasks.waiting("nothing") { 5 })
    }

    @Test
    fun postRunsOnTheMainThreadAndCountsUntilItHasRun() {
        val tasks = tasks()
        val count = AtomicInteger()
        tasks.post("one") { count.incrementAndGet() }
        tasks.post("two") { count.incrementAndGet() }
        assertEquals(listOf("one", "two"), tasks.busy.labels())
        assertEquals(0, count.get())
        runMainUntil { count.get() == 2 }
        assertEquals(0, tasks.busy.count())
    }

    @Test
    fun anExceptionOfDoneIsNotSwallowed() {
        val tasks = tasks()
        tasks.post("throws") { throw IllegalStateException("on the main thread") }
        var thrown: Throwable? = null
        try {
            runMainUntil { false }
        } catch (t: Throwable) {
            thrown = t
        }
        assertTrue("the main thread's exception reaches the caller: $thrown", thrown is IllegalStateException)
        assertEquals(0, tasks.busy.count())
    }
}
