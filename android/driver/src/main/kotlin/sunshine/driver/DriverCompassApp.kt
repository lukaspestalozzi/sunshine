package sunshine.driver

import android.app.Instrumentation
import android.hardware.SensorManager
import android.util.Log
import androidx.test.platform.app.InstrumentationRegistry
import sunshine.emulator.device.CompassApp
import sunshine.harness.run.StepFailed

/**
 * The app's process as the driver's compass reaches it (`EmuCompass`, step 203). The driver
 * injects through its own sensor manager, with the shell's permission that its own `UiAutomation`
 * lends. The sensor service's injection mode names [modePackage]: the service lets a connection
 * take part whose name contains the mode's (`SensorService::isAllowListedPackage`, a substring
 * match), and a connection's name is its listener's class, all of them below `sunshine`. The app's
 * listeners are not the driver's to read; the sensor service's record lists one connection per
 * listener (`dumpsys sensorservice`) with the uid of its process, so a listener is its place among
 * the connections of the app's uid there.
 */
class DriverCompassApp(private val device: DriverDevice) : CompassApp {
    override val modePackage: String = "sunshine"

    override val instrumentation: Instrumentation get() = InstrumentationRegistry.getInstrumentation()

    override val sensors: SensorManager get() = instrumentation.context.getSystemService(SensorManager::class.java)

    override fun listeners(): Set<Any> {
        if (!device.process.running) return emptySet()
        return held()
    }

    private fun held(): Set<Any> = connections(
        device.shell.run("dumpsys", "sensorservice").out,
        instrumentation.context.packageManager.getPackageUid(WorldProvider.APP, 0)
    )

    override fun awaitReleased() {
        if (device.process.running) return
        val until = System.nanoTime() + RELEASE_MS * 1_000_000
        while (true) {
            val held = held()
            if (held.isEmpty()) return
            if (System.nanoTime() - until >= 0) {
                throw StepFailed("the sensor service still holds listeners of the app's ended process after ${RELEASE_MS / 1000} s: $held")
            }
            Log.i(TAG, "the sensor service still holds ${held.size} listener(s) of the app's ended process")
        }
    }

    companion object {
        private const val TAG = "DriverCompassApp"

        /** How long the sensor service may take to let go of an ended process's listeners, in real ms (a bound, not measured). */
        private const val RELEASE_MS = 5_000L

        /**
         * The open connections of the uid [uid] in the sensor service's record: after `N active connections`
         * (since Android 16 `N open event connections`), each `Connection Number: i` block has a line
         * `<listener's class> | WakeLockRefCount n | uid u | …`. Returns `<listener's class>#k` for the
         * k-th of them.
         */
        fun connections(dump: String, uid: Int): Set<Any> {
            val start = Regex("(?m)^\\d+ (active|open event) connections").find(dump)
                ?: throw StepFailed("the sensor service's record lists no connections: ${dump.take(200).ifBlank { "it is empty" }}")
            val line = Regex("(?m)^\\s+(\\S+) \\| WakeLockRefCount \\d+ \\| uid $uid \\|")
            return line.findAll(dump, start.range.last).mapIndexed { k, m -> "${m.groupValues[1]}#$k" }.toSet()
        }
    }
}
