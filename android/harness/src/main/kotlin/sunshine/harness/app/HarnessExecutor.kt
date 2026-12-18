package sunshine.harness.app

import java.util.concurrent.Executor
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ThreadFactory
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import sunshine.app.platform.Busy

/**
 * WorkManager's executor in a scenario run (design D5.2, D5.3): the app's background work runs on
 * the harness's threads, each piece counted by [busy] from its hand-over to its end, as the app's
 * own pools count theirs. So "idle" (STEPS.md 5.2) waits for region downloads and the other
 * background work, and a worker that waits for S or a server through `Tasks.waiting` does not
 * count while it waits (its token is the thread's current one). An exception that escapes a piece
 * of work is the app's: it is reported to [onUncaught] and fails the scenario (4.7).
 */
class HarnessExecutor(private val busy: Busy, private val onUncaught: (Thread, Throwable) -> Unit, threads: Int = 2) : Executor {
    private val count = AtomicInteger()
    private val pool =
        ThreadPoolExecutor(
            threads,
            threads,
            30,
            TimeUnit.SECONDS,
            LinkedBlockingQueue(),
            ThreadFactory { runnable -> Thread(runnable, "harness-work-${count.incrementAndGet()}").apply { isDaemon = true } }
        )

    override fun execute(command: Runnable) {
        val token = busy.begin("background work")
        try {
            pool.execute {
                try {
                    busy.within(token) { command.run() }
                } catch (t: Throwable) {
                    onUncaught(Thread.currentThread(), t)
                } finally {
                    token.end()
                }
            }
        } catch (e: RuntimeException) {
            token.end()
            throw e
        }
    }

    /** Ends the threads at the end of a scenario. */
    fun shutdown() {
        pool.shutdownNow()
    }
}
