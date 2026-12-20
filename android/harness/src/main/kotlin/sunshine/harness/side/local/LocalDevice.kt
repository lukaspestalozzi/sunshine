package sunshine.harness.side.local

import android.view.KeyEvent
import androidx.activity.ComponentActivity
import androidx.test.platform.app.InstrumentationRegistry
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.RealTasks
import sunshine.harness.app.HarnessApplication
import sunshine.harness.device.Device

/**
 * What the harness holds of a device inside the app's own process (change emulator-driver, S2-D6,
 * step 3b.2): the main thread, the application, the activity and the activity that a launch
 * starts. The JVM's and the in-process emulator's devices are a [Device] as well; the agent build
 * has only this, since the driver's device drives the platform from outside. Only
 * [LocalAppSide] and its parts use it; the runner, the steps and the world see [Device].
 */
interface LocalDevice {
    /** Which run's platform this is: the agent's is the emulator's. */
    val kind: Device.Kind

    /** The main thread and its looper. */
    val main: MainThread

    /** The app's process as it is seen from inside it. */
    val process: Process

    /**
     * The connectivity that the app's platform reads (design D5.2), as [Device.radio] sets it: on
     * the JVM the app's real `AndroidConnectivity` over Robolectric's `ConnectivityManager`; on the
     * emulator the harness's `SimulatedConnectivity` (D9 gap 2). Called once when the launch
     * builds the platform.
     */
    fun connectivity(app: HarnessApplication, tasks: RealTasks): ConnectivitySource

    /**
     * The main thread. On the JVM the test runs on it and must run its looper; on the emulator the
     * main thread runs by itself and the harness posts to it.
     */
    interface MainThread {
        /** Runs [block] on the main thread and returns its result. */
        fun <T> run(block: () -> T): T

        /** Runs every message of the main looper that is due now (JVM); waits until it has none (emulator). */
        fun drain()

        /** True when the main looper holds no message that is due now. */
        fun idle(): Boolean

        /**
         * Lets the platform's own clock run [ms] together with T (design D5.3), running the main
         * looper's messages as they fall due: on the JVM Robolectric's uptime clock, which the
         * framework's delayed messages and frames run on; on the emulator nothing, real time runs.
         * The app never reads this clock (it reads S).
         */
        fun pass(ms: Long)
    }

    /**
     * Platform's motion that the harness waits out (`Device.platformMotion`): the on-screen
     * keyboard's, or a sensor's next injection; null when nothing moves.
     */
    fun platformMotion(): String?

    /**
     * A key event as the platform's input delivers it (emulator only): to the window that has the
     * input focus, through the IME and the view root's own handling. In the app's own process the
     * instrumentation injects it; the agent has no instrumentation, so its device asks the driver,
     * which injects it as the shell (R7).
     */
    fun platformKey(event: KeyEvent) {
        InstrumentationRegistry.getInstrumentation().sendKeySync(event)
    }

    /** The back key, down and up, as the platform's input delivers it (emulator only; see [platformKey]). */
    fun platformBack() {
        InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(KeyEvent.KEYCODE_BACK)
    }

    /** The app's process as it is seen from inside it. */
    interface Process {
        /** True while the app's process runs (`Device.AppProcess.running`). */
        val running: Boolean

        /** True while the app's activity is in the foreground (`Device.AppProcess.inFront`). */
        val inFront: Boolean

        /** Waits for the platform's moves of the activity after a key or back (`Device.AppProcess.awaitMoves`). */
        fun awaitMoves(leaving: Boolean)

        /** The activity that a launch starts: the app's `MainActivity`, or the self-test's stub. */
        var activityClass: Class<out ComponentActivity>

        /** The app's application, the harness's `HarnessApplication`. */
        val app: HarnessApplication

        /** The activity, while it exists (created and not destroyed). */
        val activity: ComponentActivity?
    }
}
