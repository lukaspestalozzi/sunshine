package sunshine.harness.remote

import android.os.Bundle
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import sunshine.harness.run.AppEnded
import sunshine.harness.run.ProcessGone
import sunshine.harness.run.StepFailed

/**
 * The driver's calls of the agent across processes (change emulator-driver, R2, R10): the death
 * of the app's process and the step's limit as the scenario's rules have them.
 *
 * - **The watchdog:** each call is guarded by the step's deadline ([deadlineNanos], STEPS.md 5.5)
 *   and [graceMs] after it, so that the wait for idle names its own reason first. When a call is
 *   still out then, the watchdog asks the agent for its main thread's stack on another of its
 *   Binder threads ([stacks]), ends the app's process ([kill]), which frees the blocked call, and
 *   the call fails the step with what the app was doing.
 * - **The death:** a call that finds the process ended throws what the app threw before it ended
 *   ([ended], the exception that the agent's handler sent to the world); else, where a step asked
 *   for the end ([endExpected]), [ProcessGone]; else [AppEnded.silently]: the app ended
 *   unexpectedly (4.7).
 */
class AgentLink(
    /** The agent of the app's process that runs now; null while none runs. */
    private val agent: () -> Rpc.Endpoint?,
    private val deadlineNanos: () -> Long,
    /** The main thread's stack and what is in progress, as the agent answers on a Binder thread; null when it cannot. */
    private val stacks: () -> String?,
    private val kill: () -> Unit,
    /** The exception of the app that ended its process, when the world received one. */
    private val ended: () -> Throwable?,
    /** Whether a step asked for the end of the process that ran last (stage 4, L3): a call that finds it gone is no failure. */
    private val endExpected: () -> Boolean = { false },
    private val graceMs: Long = GRACE_MS,
    private val watchdog: ScheduledExecutorService = shared
) : Rpc.Endpoint {
    override fun call(method: String, args: Bundle): Bundle {
        val endpoint = agent() ?: throw StepFailed("the app is not running, so the harness cannot read it")
        val hung = AtomicReference<String?>(null)
        val delayMs = (deadlineNanos() - System.nanoTime()).coerceAtLeast(0) / 1_000_000 + graceMs
        val guard =
            watchdog.schedule({
                hung.set(
                    try {
                        stacks() ?: "the agent gave no stack"
                    } catch (e: Throwable) {
                        "the agent gave no stack: $e"
                    }
                )
                kill()
            }, delayMs, TimeUnit.MILLISECONDS)
        try {
            return endpoint.call(method, args)
        } catch (e: Rpc.Ended) {
            guard.cancel(false)
            hung.get()?.let { throw hang(method, it) }
            ended()?.let { throw it }
            if (endExpected()) throw ProcessGone(method)
            throw AppEnded.silently("its process ended while the harness called `$method`")
        } finally {
            guard.cancel(false)
        }
    }

    private fun hang(method: String, stacks: String) = StepFailed(
        "the app did not answer `$method` within the step's limit of real time (STEPS.md 5.5), so its process was ended: $stacks"
    )

    companion object {
        /** After the step's deadline: the wait for idle fails the step itself first. */
        const val GRACE_MS = 5_000L

        private val shared: ScheduledExecutorService =
            Executors.newSingleThreadScheduledExecutor { r -> Thread(r, "agent-watchdog").apply { isDaemon = true } }
    }
}
