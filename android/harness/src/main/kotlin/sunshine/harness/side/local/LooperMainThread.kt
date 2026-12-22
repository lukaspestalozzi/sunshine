package sunshine.harness.side.local

import android.os.Handler
import android.os.Looper
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import sunshine.harness.run.StepFailed

/**
 * The main thread on a device (design D5.3): it runs by itself, and the harness posts to it, in
 * the in-process emulator run and in the agent (step 3b.2). T, the toolkit's clock, is Compose's
 * test clock or the agent's; the platform's own clock is real time, so [pass] does nothing.
 */
class LooperMainThread : LocalDevice.MainThread {
    private val looper: Looper = Looper.getMainLooper()
    private val handler = Handler(looper)

    override fun <T> run(block: () -> T): T {
        if (Looper.myLooper() == looper) return block()
        val result = CompletableFuture<T>()
        handler.post {
            try {
                result.complete(block())
            } catch (e: Throwable) {
                result.completeExceptionally(e)
            }
        }
        try {
            return result.get(RUN_MS, TimeUnit.MILLISECONDS)
        } catch (e: ExecutionException) {
            throw e.cause ?: e
        } catch (e: TimeoutException) {
            throw StepFailed(
                "the main thread did not run the harness's call within ${RUN_MS / 1000} s of real time: the app blocks it (as for an ANR)"
            )
        }
    }

    /** Waits, at most [DRAIN_MS], until the main looper holds no message that is due; the wait for idle calls it again. */
    override fun drain() {
        if (Looper.myLooper() == looper) return
        val until = System.nanoTime() + DRAIN_MS * 1_000_000
        while (!idle() && System.nanoTime() - until < 0) Thread.sleep(1)
    }

    override fun idle(): Boolean = looper.queue.isIdle

    override fun pass(ms: Long) = Unit

    companion object {
        /** The longest a call on the main thread may wait (the longest step limit, STEPS.md 5.5). */
        const val RUN_MS = 300_000L

        const val DRAIN_MS = 2_000L
    }
}
