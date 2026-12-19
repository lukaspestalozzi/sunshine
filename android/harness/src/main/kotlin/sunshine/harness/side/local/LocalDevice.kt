package sunshine.harness.side.local

import androidx.activity.ComponentActivity
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.RealTasks
import sunshine.harness.app.HarnessApplication
import sunshine.harness.device.Device

/**
 * A device whose app runs in the harness's own process (change emulator-driver, S2-D6): the JVM's
 * and today's emulator's. It adds to [Device] what only code in the app's process can hold: the
 * main thread, the application, the activity and the activity that a launch starts. Only
 * [LocalAppSide] and its parts use it; the runner, the steps and the world see [Device].
 */
interface LocalDevice : Device {
    /** The main thread and its looper. */
    val main: MainThread

    override val process: Process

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

    /** The app's process as it is seen from inside it. */
    interface Process : Device.AppProcess {
        /** The activity that a launch starts: the app's `MainActivity`, or the self-test's stub. */
        var activityClass: Class<out ComponentActivity>

        /** The app's application, the harness's `HarnessApplication`. */
        val app: HarnessApplication

        /** The activity, while it exists (created and not destroyed). */
        val activity: ComponentActivity?
    }
}
