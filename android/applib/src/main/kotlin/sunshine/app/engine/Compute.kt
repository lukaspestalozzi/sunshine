package sunshine.app.engine

import java.util.concurrent.CancellationException
import sunshine.app.data.AppService
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.app.testhook.Computation
import sunshine.core.Cancel

/** Which work comes first on the compute pool (OVL-7). */
enum class Priority {
    /** The selected time: its horizon, its overlay; it may use every compute thread. */
    SELECTED,

    /** The background day (OVL-7) and the agreement check: at most half the compute threads, at least one. */
    BACKGROUND
}

/**
 * The order in which the calculations' elevation tiles are requested (`ElevationStore.loader`, higher
 * first within the elevation server's limit, NETW-4): the altitude, the state in the sun's direction,
 * the whole horizon, the overlay of the selected time, then the background day (the website's
 * decision 17).
 */
object ElevationPriority {
    const val ALTITUDE = 40
    const val SUN_DIRECTION = 30
    const val HORIZON = 20
    const val OVERLAY = 10
    const val BACKGROUND = 0
}

/**
 * How a job of [Compute] is reported and what happens when its work fails.
 *
 * - [computation]: a computation of STEPS 3.3 (a `Sun & shade` step, the crosshair's horizon),
 *   reported to the hook when its work begins on a compute thread and when it ends (STEPS 4.6 item
 *   11, steps 241 and 242); null: not reported.
 * - [ended]: the computation as it ended, from the result (for example with `unknownCells`, which
 *   only the end knows); [computation] by default.
 * - [failed]: runs on the main thread with the exception that the work threw, unless the job was
 *   cancelled. Null: the exception is thrown again on the main thread, so that an error is never
 *   swallowed.
 */
class JobOptions<T>(
    val computation: Computation? = null,
    val ended: (T) -> Computation? = { computation },
    val failed: ((Throwable) -> Unit)? = null
)

/**
 * The app's calculations on the compute pool (design D4.8, D5.1, D5.3).
 *
 * - **Threads.** As many jobs run at once as `Tasks` has compute threads: one fewer than the
 *   platform's cores, at least one ([threads]). A [Priority.SELECTED] job may use all of them; the
 *   [Priority.BACKGROUND] jobs (the background day, OVL-7) at most [backgroundThreads]: half of
 *   them, at least one, so that the day slows neither the selected time nor the map. With one
 *   thread, which a day's job may hold, a selected job starts beside it (`Tasks` has a compute
 *   thread more than [threads] for it).
 * - **Order.** The jobs that wait for a thread are kept here, not in the pool: the selected time's
 *   before the background's, each in the order of [run]. A job is handed to `Tasks.compute` only
 *   when it can start, and counts for "idle" from then on (STEPS 5.2). A job kept here waits for a
 *   thread that a running job holds; while every such job is parked through `Tasks.waiting` (for a
 *   tile that only a server can give, `ElevationStore`), nothing can go on, which is idle. When a
 *   job ends, the next one is handed over on the main thread before the ended one stops counting,
 *   so that "idle" never shows between them.
 * - **Cancellation.** A cancelled job that waits never runs. A running one sees its [Cancel] say so
 *   and stops within one row of its work (each calculation of `core` asks it, and a load of tiles
 *   ends within 10 ms); its result, or the [CancellationException] that it throws, is dropped.
 *   After [close] no work starts and no result is delivered.
 * - **Results** reach `done` on the main thread.
 * - **The hook** hears each start and end of a job that names a [JobOptions.computation].
 *
 * Thread-safe; [run] is meant for the main thread.
 */
class Compute(private val platform: Platform) : AppService {
    /** The jobs that may run at once: the compute threads of `Tasks` (`RealTasks`: cores − 1, at least 1). */
    val threads: Int = (platform.cores - 1).coerceAtLeast(1)

    /** The jobs of [Priority.BACKGROUND] that may run at once: half the threads, at least one (OVL-7). */
    val backgroundThreads: Int = (threads / 2).coerceAtLeast(1)

    private val lock = Any()
    private val selectedQueue = ArrayDeque<Job<*>>()
    private val backgroundQueue = ArrayDeque<Job<*>>()
    private val started = LinkedHashSet<Job<*>>()
    private var runningBackground = 0

    @Volatile private var closed = false

    /** Runs [work] on the compute pool and [done] with its result on the main thread, unless cancelled. */
    fun <T> run(label: String, priority: Priority, work: (Cancel) -> T, done: (T) -> Unit): Cancellable =
        run(label, priority, JobOptions(), work, done)

    /** As [run], reported and failing as [options] say. */
    fun <T> run(label: String, priority: Priority, options: JobOptions<T>, work: (Cancel) -> T, done: (T) -> Unit): Cancellable {
        val job = Job(label, priority, options, work, done)
        synchronized(lock) {
            if (closed) return Cancellable {}
            queueOf(priority).addLast(job)
        }
        dispatch()
        return Cancellable { job.cancel() }
    }

    /** The labels of the jobs that run now, in the order they started (diagnostics). */
    fun running(): List<String> = synchronized(lock) { started.map { it.label } }

    /** The labels of the jobs that wait for a thread, in their order (diagnostics). */
    fun waiting(): List<String> = synchronized(lock) { (selectedQueue + backgroundQueue).map { it.label } }

    /** Stops: the waiting jobs are dropped, the running ones cancelled, and no work starts any more. */
    override fun close() {
        val all = synchronized(lock) {
            closed = true
            val jobs = selectedQueue + backgroundQueue + started
            selectedQueue.clear()
            backgroundQueue.clear()
            jobs
        }
        for (job in all) job.cancel()
    }

    // --- the queue ---------------------------------------------------------------------------------------------

    private fun queueOf(priority: Priority): ArrayDeque<Job<*>> = if (priority == Priority.SELECTED) selectedQueue else backgroundQueue

    /** Hands over every job that may start now, the selected time's first. */
    private fun dispatch() {
        while (true) {
            val job = synchronized(lock) { next() } ?: return
            job.start()
        }
    }

    /**
     * Under [lock]: the next job that may start, taken from its queue and counted as running; null if
     * none. A selected job also starts when only background jobs hold the threads (one thread: the
     * day never makes the selected time wait, OVL-7).
     */
    private fun next(): Job<*>? {
        if (closed) return null
        val free = started.size < threads
        val job = (if (free || started.size == runningBackground) selectedQueue.removeFirstOrNull() else null)
            ?: (if (free && runningBackground < backgroundThreads) backgroundQueue.removeFirstOrNull() else null)
            ?: return null
        started.add(job)
        if (job.priority == Priority.BACKGROUND) runningBackground++
        return job
    }

    /** On the main thread, as a job's end arrives: its thread is free, and the next job starts before this one stops counting. */
    private fun freed(job: Job<*>) {
        synchronized(lock) {
            if (started.remove(job) && job.priority == Priority.BACKGROUND) runningBackground--
        }
        dispatch()
    }

    /** One job: its work, its result's way to the main thread, and its own cancellation. */
    private inner class Job<T>(
        val label: String,
        val priority: Priority,
        val options: JobOptions<T>,
        val work: (Cancel) -> T,
        val done: (T) -> Unit
    ) {
        @Volatile private var cancelled = false

        @Volatile private var began = false

        private val cancel = Cancel { cancelled || closed }

        /** Cancels the job; one that waits for a thread leaves its queue at once. */
        fun cancel() {
            cancelled = true
            synchronized(lock) { queueOf(priority).remove(this) }
        }

        /**
         * Hands the job to the compute pool. Only its own [cancel] stops it: the pool's handle is never
         * used, so that its end always arrives on the main thread and frees its thread here.
         */
        fun start() {
            platform.tasks.compute(label, { _ -> begin() }) { result -> finish(result) }
        }

        /** On a compute thread: the work, unless the job was cancelled before it began. */
        private fun begin(): Outcome<T> {
            if (cancel.cancelled()) return Outcome.Skipped()
            began = true
            options.computation?.let { platform.hook?.computationStarted(it, platform.clock.nowMs()) }
            return Outcome.Value(work(cancel))
        }

        /** On the main thread: frees the thread, reports the end, then delivers the result or the error. */
        private fun finish(result: Result<Outcome<T>>) {
            val stopped = cancel.cancelled()
            val value = if (stopped) null else result.getOrNull() as? Outcome.Value<T>
            freed(this)
            if (began) {
                val ending = if (value != null) options.ended(value.value) else options.computation
                ending?.let { platform.hook?.computationEnded(it, platform.clock.nowMs(), finished = value != null) }
            }
            if (value != null) {
                done(value.value)
                return
            }
            val error = result.exceptionOrNull() ?: return
            // A cancelled job stops by its CancellationException; any other error still counts.
            if (stopped && error is CancellationException) return
            val failed = options.failed
            if (failed != null && !stopped) failed(error) else throw error
        }
    }

    /** What a job's work gave: its value, or nothing because it was cancelled before it began. */
    private sealed interface Outcome<T> {
        class Value<T>(val value: T) : Outcome<T>

        class Skipped<T> : Outcome<T>
    }
}
