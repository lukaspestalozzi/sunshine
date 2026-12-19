package sunshine.driver

import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import sunshine.harness.remote.Rpc

/**
 * Stage 1 of change emulator-driver: the driver starts the agent build as the launcher does, the
 * agent attaches before the app's graph exists, T stands still until the driver moves it, and the
 * driver reads the app's semantics tree through the agent.
 */
@RunWith(AndroidJUnit4::class)
class SpikeTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()

    private fun shell(command: String): String {
        val fd = instrumentation.uiAutomation.executeShellCommand(command)
        return ParcelFileDescriptor.AutoCloseInputStream(fd).use { it.readBytes().decodeToString() }.also { Log.i(TAG, "\$ $command\n$it") }
    }

    @Test
    fun launchAttachAndRead() {
        shell("settings put global hidden_api_policy 1")
        shell("am force-stop ${WorldProvider.APP}")
        WorldProvider.reset()
        shell(
            "am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n ${WorldProvider.APP}/sunshine.app.ui.MainActivity"
        )
        val agent = WorldProvider.awaitAgent(ATTACH_MS)
        assertNotNull("the agent build did not attach within $ATTACH_MS ms", agent)
        agent!!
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
        shell("am force-stop ${WorldProvider.APP}")
    }

    companion object {
        private const val TAG = "SunshineDriver"
        private const val ATTACH_MS = 20_000L
    }
}
