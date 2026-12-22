package sunshine.harness.remote

import android.os.Bundle
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.harness.run.AppEnded
import sunshine.harness.run.StepFailed

/** `Rpc` v2 in its loopback (design-stages-2-3.md R2, step 3a.1): answers, the three kinds of failure, a large payload. */
@RunWith(RobolectricTestRunner::class)
class RpcTest {
    private val endpoint =
        Rpc.loopback { method, args ->
            when (method) {
                "echo" -> Bundle().apply { putString("text", args.getString("text") + "!") }
                "app" -> Rpc.appCode { throw IllegalArgumentException("the app's own failure") }
                "step" -> throw StepFailed("the window 1 is gone")
                "harness" -> throw IllegalStateException("a bug of the harness")
                "bytes" -> Bundle().apply { Rpc.putBytes(this, "out", Rpc.getBytes(args, "in")!!.reversedArray()) }
                else -> throw IllegalArgumentException("no method $method")
            }
        }

    @Test
    fun answersTheHandlersBundleThroughAParcel() {
        val answer = endpoint.call("echo", Bundle().apply { putString("text", "hello") })
        assertEquals("hello!", answer.getString("text"))
    }

    @Test
    fun theAppsExceptionEndsTheAppWithItsOwnClassAndThread() {
        try {
            endpoint.call("app", Bundle())
            fail("expected AppEnded")
        } catch (e: AppEnded) {
            assertEquals(Thread.currentThread().name, e.thread)
            assertEquals(
                "the app ended unexpectedly: an uncaught java.lang.IllegalArgumentException on the thread ${e.thread}: the app's own failure",
                e.message
            )
            assertTrue(e.cause?.message!!.contains("IllegalArgumentException"))
        }
    }

    @Test
    fun aFailedStepFailsTheStepWithItsSentence() {
        try {
            endpoint.call("step", Bundle())
            fail("expected StepFailed")
        } catch (e: StepFailed) {
            assertEquals("the window 1 is gone", e.message)
        }
    }

    @Test
    fun anythingElseIsTheHarnessFailingWithTheRemoteStack() {
        try {
            endpoint.call("harness", Bundle())
            fail("expected HarnessFailed")
        } catch (e: Rpc.HarnessFailed) {
            assertTrue(e.message!!.startsWith("harness failed on the other side: java.lang.IllegalStateException: a bug of the harness"))
            assertTrue(e.message!!.contains("RpcTest"))
        }
    }

    @Test
    fun smallPayloadsTravelInlineAndLargeOnesInSharedMemory() {
        for (size in listOf(10, Rpc.INLINE_MAX, 3 * 1024 * 1024 + 7)) {
            val bytes = ByteArray(size) { (it * 31 + 7).toByte() }
            val args = Bundle().apply { Rpc.putBytes(this, "in", bytes) }
            val answer = endpoint.call("bytes", args)
            assertArrayEquals("size $size", bytes.reversedArray(), Rpc.getBytes(answer, "out"))
        }
    }
}
