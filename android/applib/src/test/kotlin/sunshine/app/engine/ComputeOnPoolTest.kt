package sunshine.app.engine

import android.os.Handler
import android.os.Looper
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.FakeClock
import sunshine.app.platform.RealTasks
import sunshine.app.platform.runMainFor
import sunshine.app.platform.runMainUntil

/**
 * Compute on the device's real pools (`RealTasks` over the main looper): work off the main thread,
 * results on it; a job parked in `Tasks.waiting` and the jobs that wait behind it do not count as
 * busy ("idle", STEPS 5.2, design D5.3); a cancelled job leaves its wait and frees its thread.
 */
@RunWith(RobolectricTestRunner::class)
class ComputeOnPoolTest {
    private val tasks = RealTasks(2, Handler(Looper.getMainLooper()))
    private val compute = Compute(EnginePlatform(tasks, cores = 2, clock = FakeClock()))

    @After
    fun shutDown() {
        compute.close()
        tasks.shutdown()
    }

    @Test
    fun theWorkRunsOnAComputeThreadAndTheResultArrivesOnTheMainThread() {
        val main = Thread.currentThread()
        var workThread: Thread? = null
        var doneThread: Thread? = null
        var result: Int? = null
        compute.run("answer", Priority.SELECTED, {
            workThread = Thread.currentThread()
            42
        }) {
            doneThread = Thread.currentThread()
            result = it
        }
        runMainUntil { result != null }
        assertEquals(42, result)
        assertNotEquals(main, workThread)
        assertSame(main, doneThread)
        assertEquals(0, tasks.busy.count())
    }

    @Test
    fun aJobParkedForATileAndTheJobsBehindItAreNotBusy() {
        val tile = CountDownLatch(1)
        val parked = CountDownLatch(1)
        val order = ArrayList<String>()
        compute.run("horizon", Priority.SELECTED, {
            tasks.waiting("elevation tiles") {
                parked.countDown()
                tile.await(10, TimeUnit.SECONDS)
            }
            "horizon"
        }) { order.add(it) }
        compute.run("altitude", Priority.SELECTED, { "altitude" }) { order.add(it) }
        compute.run("day", Priority.BACKGROUND, { "day" }) { order.add(it) }
        assertTrue(parked.await(10, TimeUnit.SECONDS))
        runMainFor(50)
        assertEquals("parked, with two jobs behind it: idle", 0, tasks.busy.count())
        assertEquals(listOf("horizon: waiting for elevation tiles"), tasks.busy.snapshot().waiting)
        assertEquals(listOf("altitude", "day"), compute.waiting())

        tile.countDown()
        runMainUntil { order.size == 3 }
        assertEquals(listOf("horizon", "altitude", "day"), order)
        assertEquals(0, tasks.busy.count())
    }

    @Test
    fun aCancelledJobLeavesItsWaitAndFreesItsThread() {
        val polls = AtomicInteger()
        var delivered = false
        val handle = compute.run("waits", Priority.SELECTED, { cancel ->
            tasks.waiting("a tile that never comes") {
                while (!cancel.cancelled()) {
                    polls.incrementAndGet()
                    Thread.sleep(1)
                }
            }
            "late"
        }) { delivered = true }
        var next: String? = null
        compute.run("next", Priority.SELECTED, { "next" }) { next = it }
        runMainUntil { polls.get() > 0 }
        handle.cancel()
        runMainUntil { next != null }
        assertEquals("next", next)
        assertEquals(false, delivered)
        assertEquals(0, tasks.busy.count())
    }
}
