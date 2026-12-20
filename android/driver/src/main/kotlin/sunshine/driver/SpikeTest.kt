package sunshine.driver

import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The driver's spike (change emulator-driver). Step 3b.1: while no run is in progress a started
 * app ends within 1 s and is not started again. Stage 1's and 3b.1's reading of the start state,
 * T and the tree became [DriverScenario] in step 3b.2.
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

    companion object {
        private const val TAG = "SunshineDriver"
        private const val ATTACH_MS = 20_000L
        private const val ENDS_MS = 1_000L
    }
}
