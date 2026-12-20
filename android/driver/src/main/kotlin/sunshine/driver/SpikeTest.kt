package sunshine.driver

import android.os.Bundle
import android.os.IBinder
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import sunshine.harness.remote.HorizonsWire
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.SeamMethods
import sunshine.harness.remote.StartState
import sunshine.harness.world.Horizons

/**
 * The driver's spike (change emulator-driver). Step 3b.1: while no run is in progress a started
 * app ends within 1 s and is not started again. Stage 1's and 3b.1's reading of the start state,
 * T and the tree became [DriverScenario] in step 3b.2. Step 3b.4: the one-way reports and their
 * barrier (R3.4), and the death of the app's process as a call and a notice see it (R2).
 */
@RunWith(AndroidJUnit4::class)
class SpikeTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()

    private fun shell(command: String): String {
        val fd = instrumentation.uiAutomation.executeShellCommand(command)
        return ParcelFileDescriptor.AutoCloseInputStream(fd).use { it.readBytes().decodeToString() }.also { Log.i(TAG, "\$ $command\n$it") }
    }

    private fun launch(wait: Boolean) = shell(
        "am start ${if (wait) "-W " else ""}-a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n ${WorldProvider.APP}/sunshine.app.ui.MainActivity"
    )

    private fun running(): Boolean = shell("pidof ${WorldProvider.APP}").isNotBlank()

    @After
    fun end() {
        WorldProvider.end()
        shell("am force-stop ${WorldProvider.APP}")
    }

    @Test
    fun anAppStartedWhileNoRunIsInProgressEndsWithin1s() {
        shell("am force-stop ${WorldProvider.APP}")
        WorldProvider.end()
        launch(wait = false)
        val answered = WorldProvider.awaitNoRun(ATTACH_MS)
        assertNotNull("the app did not ask to attach within $ATTACH_MS ms", answered)
        var gone = SystemClock.elapsedRealtime()
        while (running()) {
            gone = SystemClock.elapsedRealtime()
            assertTrue("the app still runs ${gone - answered!!} ms after \"no run\"", gone - answered <= ENDS_MS)
            SystemClock.sleep(20)
        }
        Log.i(TAG, "the app's process ended ${gone - answered!!} ms or less after \"no run\"")
        // Its task went with it, so the platform does not start it again for the task's activity.
        val again = WorldProvider.awaitNoRun(3_000)
        assertNull("the platform started the app again ${again?.minus(answered)} ms after \"no run\"", again)
        assertFalse("the app runs again 3 s after it ended", running())
    }

    /**
     * A world that answers what the app's start asks (S, the zone, the horizons) and records the
     * proof's reports by thread, in the order received; every other call has an empty answer.
     */
    private class ProofWorld {
        val received = AtomicInteger()
        val outOfOrder = AtomicInteger()
        private val next = ConcurrentHashMap<Int, Int>()

        val server =
            Rpc.Server { method, args ->
                val out = Bundle()
                when (method) {
                    SeamMethods.ATTACH -> out.putLong(SeamMethods.S, S)

                    // Stage 4, L2: the proof takes each process at once.
                    SeamMethods.ARRIVED -> Unit

                    SeamMethods.ZONE, SeamMethods.REFRESH_ZONE -> out.putString(SeamMethods.VALUE, "Europe/Zurich")

                    SeamMethods.HORIZONS -> HorizonsWire.write(out, Horizons())

                    SeamMethods.REPORTS_REACHED -> {
                        val count = args.getLong(SeamMethods.VALUE)
                        while (received.get() < count) SystemClock.sleep(1)
                    }

                    // Every report counts for the barrier, the app's own among them (one on API 37 in CI run 50588041288).
                    SeamMethods.REPORT -> {
                        if (args.getString(SeamMethods.KIND) == SeamMethods.PROOF) {
                            val thread = args.getInt(SeamMethods.THREAD)
                            val i = args.getInt(SeamMethods.ID)
                            if (next.getOrDefault(thread, 0) != i) outOfOrder.incrementAndGet()
                            next[thread] = i + 1
                        }
                        received.incrementAndGet()
                    }
                }
                out
            }
    }

    /** Starts the app under [world] and answers its agent's Binder. */
    private fun attachUnder(world: ProofWorld): IBinder {
        shell("am force-stop ${WorldProvider.APP}")
        WorldProvider.begin { _, number ->
            StartState.Answer.Run(world.server, StartState(S, number, online = false, metered = false, stage = null))
        }
        launch(wait = false)
        val agent = checkNotNull(WorldProvider.awaitAgent(ATTACH_MS)) { "the app did not attach within $ATTACH_MS ms" }
        // The attach answers before the agent's core exists: wait until it answers.
        val until = SystemClock.elapsedRealtime() + ATTACH_MS
        while (true) {
            try {
                Rpc.call(agent, SeamMethods.STACKS)
                return agent
            } catch (e: Rpc.HarnessFailed) {
                if (SystemClock.elapsedRealtime() > until) throw e
                SystemClock.sleep(20)
            }
        }
    }

    @Test
    fun reportsFromFourThreadsArriveInTheirOrderBeforeTheBarrier() {
        val world = ProofWorld()
        val agent = attachUnder(world)
        val started = SystemClock.elapsedRealtime()
        val answer = Rpc.call(
            agent,
            SeamMethods.PROOF_REPORTS,
            Bundle().apply {
                putInt(SeamMethods.THREADS, THREADS)
                putInt(SeamMethods.EACH, EACH)
            }
        )
        val sent = answer.getLong(SeamMethods.VALUE)
        val retries = answer.getLong(SeamMethods.EACH)
        val returned = SystemClock.elapsedRealtime()
        // The barrier as the driver's idle waits for it (R3.4): the count of those sent, received.
        while (world.received.get() < sent && SystemClock.elapsedRealtime() - returned < 5_000) SystemClock.sleep(1)
        val reached = SystemClock.elapsedRealtime()
        Log.i(
            TAG,
            "proof: ${world.received.get()} of $sent reports received; sent in ${returned - started} ms, " +
                "the barrier reached ${reached - returned} ms after the answer; out of order: ${world.outOfOrder.get()}; " +
                "sent again while the world's buffer was full: $retries"
        )
        assertTrue("the agent counted $sent reports, fewer than the ${THREADS * EACH} it sent", sent >= THREADS * EACH)
        assertEquals("the reports received when the barrier was reached", sent, world.received.get().toLong())
        assertEquals("reports of one thread out of their order", 0, world.outOfOrder.get())
        assertEquals("reports sent again because the world's buffer was full (the window failed)", 0L, retries)
    }

    @Test
    fun theEndOfTheAppsProcessIsSeenByTheDeathNoticeAndByTheNextCall() {
        val agent = attachUnder(ProofWorld())
        val died = CountDownLatch(1)
        agent.linkToDeath({ died.countDown() }, 0)
        // As the platform's kill: no exception of the app's code.
        shell("am force-stop ${WorldProvider.APP}")
        assertTrue("no death notice within 5 s of the process's end", died.await(5, TimeUnit.SECONDS))
        try {
            Rpc.call(agent, SeamMethods.STACKS)
            throw AssertionError("a call of the ended process answered")
        } catch (e: Rpc.Ended) {
            Log.i(TAG, "proof: the call after the end: $e")
        }
    }

    companion object {
        private const val TAG = "SunshineDriver"
        private const val S = 1_784_563_200_000L
        private const val THREADS = 4
        private const val EACH = 2_500
        private const val ATTACH_MS = 20_000L
        private const val ENDS_MS = 1_000L
    }
}
