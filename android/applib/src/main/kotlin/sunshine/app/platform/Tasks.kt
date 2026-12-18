package sunshine.app.platform

import android.os.Handler
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ThreadFactory
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import sunshine.core.Cancel

/**
 * The app's work off the main thread (design D3, D5.1): calculations on the compute pool, storage,
 * decoding and parsing on the io pool, results back on the main thread. Every piece of work is
 * counted by [busy] from the moment it is handed over until its result has been delivered, so that
 * "idle" can be decided (STEPS 5.2).
 */
interface Tasks {
    /**
     * Runs [work] on the compute pool, then [done] on the main thread with its result or its
     * exception. A task cancelled before it starts never runs; a cancelled task's result is dropped,
     * but an exception that its work threw still reaches [done]: an error is never swallowed.
     */
    fun <T> compute(label: String, work: (Cancel) -> T, done: (Result<T>) -> Unit): Cancellable

    /** As [compute], on the io pool. */
    fun <T> io(label: String, work: () -> T, done: (Result<T>) -> Unit): Cancellable

    /**
     * Runs [block] on the calling pool thread while that thread waits for something that only a
     * later instant of S or a server can give, such as a tile: meanwhile the task does not count as
     * busy (design D5.3). [label] names what it waits for. On a thread that no task runs on, it
     * only runs [block].
     */
    fun <T> waiting(label: String, block: () -> T): T

    /** Runs [action] on the main thread, counted as busy until it has run. */
    fun post(label: String, action: () -> Unit)

    /**
     * Runs [action] on the main thread once [delayMs] of real time have passed, counted as busy
     * until it has run or is cancelled. Only for a limit that the platform keeps in real time,
     * such as the rate at which it takes a notification's updates; every wait of the app's own is
     * on `Clock` (S). By default at once, as [post].
     */
    fun postInRealTime(delayMs: Long, label: String, action: () -> Unit): Cancellable {
        val cancelled = AtomicBoolean(false)
        post(label) { if (!cancelled.get()) action() }
        return Cancellable { cancelled.set(true) }
    }

    /** The work in progress. */
    val busy: Busy
}

/**
 * The device's thread pools: `cores − 1` compute threads (at least one), so that the main thread
 * keeps a core, and one more that `Compute` uses only for the selected time beside a background job
 * on a single compute thread (OVL-7); and [IO_THREADS] io threads. Idle threads end after 30 s.
 */
class RealTasks(cores: Int, private val main: Handler, override val busy: Busy = Busy()) : Tasks {
    /** The number of compute threads. */
    val computeThreads: Int = (cores - 1).coerceAtLeast(1)

    /** One thread more than [computeThreads]: `Compute` starts the selected time's job beside a background one that holds its only thread (OVL-7). */
    private val computePool = pool("sunshine-compute", computeThreads + 1)
    private val ioPool = pool("sunshine-io", IO_THREADS)

    override fun <T> compute(label: String, work: (Cancel) -> T, done: (Result<T>) -> Unit): Cancellable =
        start(computePool, label, work, done)

    override fun <T> io(label: String, work: () -> T, done: (Result<T>) -> Unit): Cancellable = start(ioPool, label, { work() }, done)

    override fun <T> waiting(label: String, block: () -> T): T {
        val token = busy.current() ?: return block()
        token.pause(label)
        try {
            return block()
        } finally {
            token.resume()
        }
    }

    override fun post(label: String, action: () -> Unit) {
        val token = busy.begin(label)
        val posted =
            main.post {
                try {
                    action()
                } finally {
                    token.end()
                }
            }
        if (!posted) token.end()
    }

    /** Waits on an io thread, which a scenario run counts as busy, then posts [action] (not when cancelled or shut down). */
    override fun postInRealTime(delayMs: Long, label: String, action: () -> Unit): Cancellable =
        start(ioPool, label, { cancel -> sleepUnlessCancelled(delayMs, cancel) }) { result ->
            if (result.getOrDefault(false)) action()
        }

    /** Ends the pools' threads; work that has not started is dropped. For a harness that ends a scenario. */
    fun shutdown() {
        computePool.shutdownNow()
        ioPool.shutdownNow()
    }

    private fun <T> start(pool: ThreadPoolExecutor, label: String, work: (Cancel) -> T, done: (Result<T>) -> Unit): Cancellable {
        val job = Job(busy.begin(label), work, done, pool)
        try {
            pool.execute(job)
        } catch (e: RuntimeException) {
            job.token.end()
            throw e
        }
        return Cancellable { job.cancel() }
    }

    private inner class Job<T>(
        val token: Busy.Token,
        val work: (Cancel) -> T,
        val done: (Result<T>) -> Unit,
        val pool: ThreadPoolExecutor
    ) : Runnable {
        private val state = AtomicInteger(NEW)

        @Volatile private var cancelled = false

        fun cancel() {
            cancelled = true
            // Not started: it never runs, and its count ends here.
            if (state.compareAndSet(NEW, DROPPED)) {
                pool.remove(this)
                token.end()
            }
        }

        override fun run() {
            if (!state.compareAndSet(NEW, RUNNING)) return
            val result =
                try {
                    Result.success(busy.within(token) { work(Cancel { cancelled }) })
                } catch (t: Throwable) {
                    Result.failure(t)
                }
            val posted =
                main.post {
                    try {
                        if (!cancelled || result.isFailure) done(result)
                    } finally {
                        token.end()
                    }
                }
            if (!posted) token.end()
        }
    }

    private companion object {
        /** Sleeps [delayMs] in steps of at most 10 ms; false when cancelled or interrupted first. */
        fun sleepUnlessCancelled(delayMs: Long, cancel: Cancel): Boolean {
            val until = System.nanoTime() + delayMs.coerceAtLeast(0) * 1_000_000
            try {
                while (true) {
                    if (cancel.cancelled()) return false
                    val left = until - System.nanoTime()
                    if (left <= 0) return true
                    Thread.sleep((left / 1_000_000 + 1).coerceAtMost(10))
                }
            } catch (e: InterruptedException) {
                Thread.currentThread().interrupt()
                return false
            }
        }

        const val NEW = 0
        const val RUNNING = 1
        const val DROPPED = 2
        const val IO_THREADS = 4
        const val KEEP_ALIVE_S = 30L

        fun pool(name: String, threads: Int): ThreadPoolExecutor {
            val count = AtomicInteger()
            val factory =
                ThreadFactory { runnable ->
                    Thread(runnable, "$name-${count.incrementAndGet()}").apply { isDaemon = true }
                }
            return ThreadPoolExecutor(threads, threads, KEEP_ALIVE_S, TimeUnit.SECONDS, LinkedBlockingQueue(), factory).apply {
                allowCoreThreadTimeOut(true)
            }
        }
    }
}
