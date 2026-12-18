package sunshine.jvm.device

import android.app.Notification
import android.content.Context
import android.os.Looper
import androidx.work.Configuration
import androidx.work.Constraints
import androidx.work.ForegroundInfo
import androidx.work.ListenableWorker
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.testing.WorkManagerTestInitHelper
import com.google.common.util.concurrent.ListenableFuture
import java.util.concurrent.CancellationException
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executor
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import sunshine.harness.app.HarnessApplication

/**
 * The job scheduler's model of package 08 (STEPS.md 4.8): constraints that hold or stop holding,
 * the end of the process, which the scheduler's work survives, and a force stop, which holds the
 * work until the next launch.
 */
@RunWith(RobolectricTestRunner::class)
@Config(application = HarnessApplication::class)
class JvmJobsTest {
    private lateinit var jobs: JvmJobs
    private val context: Context get() = RuntimeEnvironment.getApplication()

    @Before
    fun setUp() {
        // Threads of their own, as the scenario run's HarnessExecutor gives WorkManager.
        pool = Executors.newFixedThreadPool(2)
        val configuration = Configuration.Builder().setExecutor(pool).setTaskExecutor(pool).build()
        WorkManagerTestInitHelper.initializeTestWorkManager(context, configuration)
        HeldWorker.starts.set(0)
        HeldWorker.stops.clear()
        HeldWorker.foreground = false
        HeldWorker.foregrounds.clear()
        jobs = JvmDevice().jobs
        jobs.launched()
    }

    @After
    fun tearDown() {
        jobs.finish()
        pool.shutdownNow()
    }

    private lateinit var pool: ExecutorService

    /** Runs the main looper until [condition] holds, for at most 5 s of real time. */
    private fun until(what: String, condition: () -> Boolean) {
        val end = System.nanoTime() + 5_000_000_000L
        while (true) {
            shadowOf(Looper.getMainLooper()).idle()
            if (condition()) return
            if (System.nanoTime() > end) fail("$what: never held; ${describe()}")
            Thread.sleep(5)
        }
    }

    /** Runs the main looper for 200 ms of real time, to see that nothing more happens. */
    private fun settle() {
        val end = System.nanoTime() + 200_000_000L
        while (System.nanoTime() < end) {
            shadowOf(Looper.getMainLooper()).idle()
            Thread.sleep(5)
        }
    }

    private fun describe(): String {
        val infos = WorkManager.getInstance(context).getWorkInfosByTag("held").get()
        return "starts ${HeldWorker.starts.get()}, stops ${HeldWorker.stops}, works " +
            infos.joinToString { "${it.state} attempts=${it.runAttemptCount} stop=${it.stopReason}" }
    }

    private fun enqueue(network: Boolean, storage: Boolean) {
        val constraints =
            Constraints
                .Builder()
                .setRequiredNetworkType(if (network) NetworkType.CONNECTED else NetworkType.NOT_REQUIRED)
                .setRequiresStorageNotLow(storage)
                .build()
        WorkManager.getInstance(context).enqueue(OneTimeWorkRequestBuilder<HeldWorker>().addTag("held").setConstraints(constraints).build())
        until("the work is enqueued") { WorkManager.getInstance(context).getWorkInfosByTag("held").get().isNotEmpty() }
    }

    @Test
    fun aConstrainedWorkRunsWhileItsConstraintsHoldAndIsStoppedWhenTheyStop() {
        jobs.constraints(network = false, storageNotLow = true)
        enqueue(network = true, storage = false)
        settle()
        assertEquals(describe(), 0, HeldWorker.starts.get())
        assertEquals(emptyList<String>(), jobs.running())

        jobs.constraints(network = true, storageNotLow = true)
        until("the work runs") { "held" in jobs.running() }
        assertEquals(describe(), 1, HeldWorker.starts.get())

        jobs.constraints(network = false, storageNotLow = true)
        until("the work is stopped") { HeldWorker.stops.isNotEmpty() && jobs.running().isEmpty() }
        settle()
        assertEquals(listOf(WorkInfo.STOP_REASON_CONSTRAINT_CONNECTIVITY), HeldWorker.stops)
        assertEquals(describe(), 1, HeldWorker.starts.get())

        jobs.constraints(network = true, storageNotLow = true)
        until("the work runs again") { HeldWorker.starts.get() == 2 && "held" in jobs.running() }
    }

    @Test
    fun lowStorageStopsAWorkThatNeedsStorageUntilItIsNoLongerLow() {
        jobs.constraints(network = true, storageNotLow = true)
        enqueue(network = false, storage = true)
        until("the work runs") { "held" in jobs.running() }
        jobs.constraints(network = true, storageNotLow = false)
        until("the work is stopped") { HeldWorker.stops.isNotEmpty() && jobs.running().isEmpty() }
        settle()
        assertEquals(listOf(WorkInfo.STOP_REASON_CONSTRAINT_STORAGE_NOT_LOW), HeldWorker.stops)
        assertEquals(describe(), 1, HeldWorker.starts.get())
        // Without a network: the work needs none.
        jobs.constraints(network = false, storageNotLow = true)
        until("the work runs again") { HeldWorker.starts.get() == 2 && "held" in jobs.running() }
    }

    @Test
    fun theWorkGoesOnAfterTheProcessEnds() {
        jobs.constraints(network = true, storageNotLow = true)
        enqueue(network = true, storage = false)
        until("the work runs") { "held" in jobs.running() }
        jobs.processEnded(forced = false)
        until("the work runs again") { HeldWorker.starts.get() == 2 && "held" in jobs.running() }
        assertEquals(listOf(WorkInfo.STOP_REASON_UNKNOWN), HeldWorker.stops)
    }

    @Test
    fun aWorkInTheForegroundGoesOnAfterTheProcessEndsAndStopsWhenItsConstraintsStopHolding() {
        HeldWorker.foreground = true
        jobs.constraints(network = true, storageNotLow = true)
        enqueue(network = true, storage = false)
        until("the work runs in the foreground") { "held" in jobs.running() && HeldWorker.inForeground(1) }
        jobs.processEnded(forced = false)
        until("the work runs again") { HeldWorker.starts.get() == 2 && "held" in jobs.running() && HeldWorker.inForeground(2) }
        assertEquals(listOf(WorkInfo.STOP_REASON_UNKNOWN), HeldWorker.stops)

        jobs.constraints(network = false, storageNotLow = true)
        until("the work is stopped") { HeldWorker.stops.size == 2 && jobs.running().isEmpty() }
        settle()
        assertEquals(listOf(WorkInfo.STOP_REASON_UNKNOWN, WorkInfo.STOP_REASON_CONSTRAINT_CONNECTIVITY), HeldWorker.stops)
        assertEquals(describe(), 2, HeldWorker.starts.get())
    }

    @Test
    fun aForceStopHoldsTheWorkUntilTheNextLaunch() {
        jobs.constraints(network = true, storageNotLow = true)
        enqueue(network = true, storage = false)
        until("the work runs") { "held" in jobs.running() }
        jobs.processEnded(forced = true)
        until("the work is stopped") { HeldWorker.stops.isNotEmpty() && jobs.running().isEmpty() }
        settle()
        assertEquals(listOf(WorkInfo.STOP_REASON_USER), HeldWorker.stops)
        assertEquals(describe(), 1, HeldWorker.starts.get())
        assertTrue(jobs.holding)

        jobs.launched()
        assertFalse(jobs.holding)
        until("the work runs again") { HeldWorker.starts.get() == 2 && "held" in jobs.running() }
    }

    /** A work that runs until it is stopped; in the foreground where [foreground] says so. */
    class HeldWorker(context: Context, params: WorkerParameters) : ListenableWorker(context, params) {
        override fun startWork(): ListenableFuture<Result> {
            starts.incrementAndGet()
            if (foreground) {
                val notification =
                    Notification
                        .Builder(applicationContext, "held")
                        .setSmallIcon(android.R.drawable.stat_sys_download)
                        .build()
                foregrounds.add(setForegroundAsync(ForegroundInfo(1, notification)))
            }
            return Pending()
        }

        override fun onStopped() {
            stops.add(stopReason)
        }

        companion object {
            val starts = AtomicInteger()
            val stops = CopyOnWriteArrayList<Int>()

            @Volatile var foreground = false
            val foregrounds = CopyOnWriteArrayList<ListenableFuture<Void>>()

            /** Whether the work has run in the foreground [n] times. */
            fun inForeground(n: Int): Boolean = foregrounds.size == n && foregrounds.all { it.isDone && !it.isCancelled }
        }
    }

    /** A future that never completes unless it is cancelled. */
    private class Pending : ListenableFuture<ListenableWorker.Result> {
        @Volatile private var cancelled = false
        private val listeners = ArrayList<Pair<Runnable, Executor>>()

        override fun addListener(listener: Runnable, executor: Executor) {
            val now = synchronized(this) { if (cancelled) true else listeners.add(listener to executor).let { false } }
            if (now) executor.execute(listener)
        }

        override fun cancel(mayInterruptIfRunning: Boolean): Boolean {
            val waiting =
                synchronized(this) {
                    if (cancelled) return false
                    cancelled = true
                    listeners.toList().also { listeners.clear() }
                }
            waiting.forEach { (r, e) -> e.execute(r) }
            return true
        }

        override fun isCancelled(): Boolean = cancelled

        override fun isDone(): Boolean = cancelled

        override fun get(): ListenableWorker.Result =
            if (cancelled) throw CancellationException() else throw IllegalStateException("pending")

        override fun get(timeout: Long, unit: TimeUnit): ListenableWorker.Result = get()
    }
}
