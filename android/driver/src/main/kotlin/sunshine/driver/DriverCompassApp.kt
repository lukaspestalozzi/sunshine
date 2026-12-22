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
 * lends. The sensor service's injection mode names [modePackage], which both the app's package
 * (`com.sunshine.app`) and the driver's (`sunshine.driver`) contain: the service lets a connection
 * take part whose package contains the mode's (`SensorService::isAllowListedPackage`, a substring
 * match). The app's listeners are not the driver's to read; the sensor service's record lists one
 * connection per listener (`dumpsys sensorservice`, its active connections with their package),
 * so a listener is its place among the app's connections there.
 */
class DriverCompassApp(private val device: DriverDevice) : CompassApp {
    override val modePackage: String = "sunshine"

    override val instrumentation: Instrumentation get() = InstrumentationRegistry.getInstrumentation()

    override val sensors: SensorManager get() = instrumentation.context.getSystemService(SensorManager::class.java)

    override fun listeners(): Set<Any> {
        if (!device.process.running) return emptySet()
        return appConnections(device.shell.run("dumpsys", "sensorservice").out, WorldProvider.APP)
    }

    override fun awaitReleased() {
        if (device.process.running) return
        val until = System.nanoTime() + RELEASE_MS * 1_000_000
        while (true) {
            val held = appConnections(device.shell.run("dumpsys", "sensorservice").out, WorldProvider.APP)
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
         * The app's active connections in the sensor service's record: after `N active connections`
         * (since Android 16 `N open event connections`), each `Connection Number: i` block names its
         * package in a line `<package> | WakeLockRefCount …`. Returns `<package>#k` for the k-th of
         * the app's connections.
         */
        fun appConnections(dump: String, pkg: String): Set<Any> {
            val start = Regex("(?m)^\\d+ (active|open event) connections").find(dump)
                ?: throw StepFailed("the sensor service's record lists no connections: ${dump.take(200).ifBlank { "it is empty" }}")
            val line = Regex("(?m)^\\s+" + Regex.escape(pkg) + " \\| WakeLockRefCount")
            return line.findAll(dump, start.range.last).mapIndexed { k, _ -> "$pkg#$k" }.toSet()
        }
    }
}
