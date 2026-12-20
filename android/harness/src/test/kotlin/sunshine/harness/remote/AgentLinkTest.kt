package sunshine.harness.remote

import android.os.Bundle
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.harness.run.AppEnded
import sunshine.harness.run.StepFailed

/** The driver's guard of its calls (design-stages-2-3.md R2, R10, step 3b.4): the watchdog and the process's end. */
@RunWith(RobolectricTestRunner::class)
class AgentLinkTest {
    private fun link(
        endpoint: Rpc.Endpoint?,
        deadlineNanos: Long = System.nanoTime() + 60_000_000_000L,
        kill: () -> Unit = {},
        ended: () -> Throwable? = { null },
        stacks: () -> String? = { "the main thread is BLOCKED" }
    ) = AgentLink({ endpoint }, { deadlineNanos }, stacks, kill, ended, graceMs = 50)

    @Test
    fun aCallThatAnswersReturnsItsAnswer() {
        val answer = link(Rpc.Endpoint { _, args -> Bundle().apply { putString("v", args.getString("v") + "!") } })
            .call("echo", Bundle().apply { putString("v", "a") })
        assertEquals("a!", answer.getString("v"))
    }

    @Test
    fun aCallBeyondTheStepsLimitEndsTheProcessAndFailsTheStepWithTheStack() {
        val freed = CountDownLatch(1)
        var killed = false
        val hanging = Rpc.Endpoint { method, _ ->
            // The blocked call returns only when the process ends, as a Binder call does.
            freed.await(10, TimeUnit.SECONDS)
            throw Rpc.Ended(method, IllegalStateException("dead"))
        }
        val guarded = link(hanging, deadlineNanos = System.nanoTime(), kill = {
            killed = true
            freed.countDown()
        })
        try {
            guarded.call("time.settle", Bundle())
            fail("expected StepFailed")
        } catch (e: StepFailed) {
            assertTrue(killed)
            assertTrue(e.message!!, e.message!!.contains("did not answer `time.settle` within the step's limit"))
            assertTrue(e.message!!, e.message!!.contains("the main thread is BLOCKED"))
        }
    }

    @Test
    fun aProcessThatEndedAfterTheAppThrewFailsWithTheAppsException() {
        val threw = AppEnded("main", "java.lang.IllegalStateException", "the app's bug", RuntimeException())
        val dead = Rpc.Endpoint { method, _ -> throw Rpc.Ended(method, IllegalStateException("dead")) }
        try {
            link(dead, ended = { threw }).call("ui.perform", Bundle())
            fail("expected AppEnded")
        } catch (e: AppEnded) {
            assertEquals(threw, e)
        }
    }

    @Test
    fun aProcessThatEndedSilentlyIsAnUnexpectedEnd() {
        val dead = Rpc.Endpoint { method, _ -> throw Rpc.Ended(method, IllegalStateException("dead")) }
        try {
            link(dead).call("ui.perform", Bundle())
            fail("expected AppEnded")
        } catch (e: AppEnded) {
            assertEquals("the app ended unexpectedly: its process ended while the harness called `ui.perform`", e.message)
        }
    }

    @Test
    fun withoutAProcessACallFailsTheStep() {
        try {
            link(null).call("time.read", Bundle())
            fail("expected StepFailed")
        } catch (e: StepFailed) {
            assertEquals("the app is not running, so the harness cannot read it", e.message)
        }
    }
}
