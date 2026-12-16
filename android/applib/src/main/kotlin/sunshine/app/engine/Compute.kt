package sunshine.app.engine

import sunshine.app.data.AppService
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.Cancel

/** Which work comes first on the compute pool (OVL-7). */
enum class Priority {
    /** The selected time: its horizon, its overlay; it may use every compute thread. */
    SELECTED,

    /** The background day (OVL-7) and the agreement check: at most half the compute threads, at least one. */
    BACKGROUND
}

/**
 * The app's calculations on the compute pool (design D4.8): priorities, cancellation honoured within
 * one row of work, a job that waits for a tile parked through `Tasks.waiting`, results on the main
 * thread, every start and end reported to the hook. Package 20 writes the body; until then each job
 * goes straight to `Tasks.compute`.
 */
class Compute(private val platform: Platform) : AppService {
    /** Runs [work] on the compute pool and [done] with its result on the main thread, unless cancelled. */
    fun <T> run(label: String, priority: Priority, work: (Cancel) -> T, done: (T) -> Unit): Cancellable =
        platform.tasks.compute(label, work) { result -> done(result.getOrThrow()) }
}
