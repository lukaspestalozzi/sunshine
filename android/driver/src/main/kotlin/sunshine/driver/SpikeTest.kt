package sunshine.driver

import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.StartState

/**
 * The driver's spike (change emulator-driver). Stage 1: the driver starts the agent build as the
 * launcher does, the agent attaches before the app's graph exists, T stands still until the
 * driver moves it, and the driver reads the app's semantics tree through the agent. Step 3b.1:
 * the attach carries the start state, which the platform is built from; while no run is in
 * progress a started app ends within 1 s; the windows are found without hidden APIs (O9).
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
    fun launchAttachAndRead() {
        // No hidden API is opened: the agent finds the windows through WindowInspector (O9).
        shell("settings delete global hidden_api_policy")
        shell("am force-stop ${WorldProvider.APP}")
        WorldProvider.begin { _, number -> StartState.Answer.Run(WorldProvider.world, START.copy(attach = number)) }
        launch(wait = true)
        val agent = WorldProvider.awaitAgent(ATTACH_MS)
        assertNotNull("the agent build did not attach within $ATTACH_MS ms", agent)
        agent!!
        val start = Rpc.call(agent, "start")
        Log.i(
            TAG,
            "start state as applied: s=${start.getLong("s")} platformS=${start.getLong("platformS")} attach=${start.getInt("attach")} " +
                "stage=${start.getString("stage")} online=${start.getBoolean("online")} metered=${start.getBoolean("metered")} " +
                "beforePlatform=${start.getBoolean("beforePlatform")}"
        )
        assertTrue("the platform was built before the start state was there", start.getBoolean("beforePlatform"))
        assertEquals("S of the start state", START.s, start.getLong("s"))
        assertEquals("the platform's clock is not at S of the start state", START.s, start.getLong("platformS"))
        assertEquals("the attach's number", 1, start.getInt("attach"))
        assertEquals("the self-test's stage", START.stage, start.getString("stage"))
        assertEquals("the platform's network: online", START.online, start.getBoolean("online"))
        assertEquals("the platform's network: metered", START.metered, start.getBoolean("metered"))
        val before = Rpc.call(agent, "clock")
        Log.i(
            TAG,
            "clock at the start: t=${before.getLong("t")} windows=${before.getInt("windows")} pending=${before.getBoolean("pending")}"
        )
        assertTrue("no window took the agent's recomposer", before.getInt("windows") > 0)
        val after = Rpc.call(agent, "advance", Bundle().apply { putLong("ms", 2_000) })
        Log.i(TAG, "clock after 2 s of T: t=${after.getLong("t")}")
        assertTrue("T did not move", after.getLong("t") >= before.getLong("t") + 2_000)
        val json = Rpc.call(agent, "snapshot").getString("json")!!
        Log.i(TAG, "snapshot: ${json.take(4000)}")
        val roots = JSONArray(json)
        assertTrue("no Compose root", roots.length() > 0)
        assertTrue("no #location-button in the tree", json.contains("\"location-button\""))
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

    companion object {
        private const val TAG = "SunshineDriver"
        private const val ATTACH_MS = 20_000L
        private const val ENDS_MS = 1_000L

        /** A start state whose every part differs from the platform's defaults. */
        private val START = StartState(s = 1_784_563_200_000L, attach = 1, online = false, metered = true, stage = "spike")
    }
}
