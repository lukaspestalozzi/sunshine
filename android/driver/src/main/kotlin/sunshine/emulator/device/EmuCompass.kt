package sunshine.emulator.device

import android.app.Instrumentation
import android.os.Build
import android.util.Log

/**
 * The device's compass on the emulator (change `emulator-compass`): at rest it reports no heading.
 *
 * The emulator's sensors report all the time, so a device at rest would report a heading, which
 * STEPS.md 4.1 says it does not. At the scenario's start the sensor service is put in
 * an injection mode for the app's package, as the shell: the HAL bypass
 * (`dumpsys sensorservice hal_bypass_replay_data_injection`, API 34 and later), else data injection
 * (`data_injection`; probe of 2026-12-18). The hardware's events stop, and listeners get only what
 * is injected, which is nothing. The scenario's end sets the service back to normal
 * (`dumpsys sensorservice enable`). Step 203, a heading, runs on the JVM alone ([jvmOnly]).
 *
 * What it needs of the app's process is [CompassApp]'s.
 */
class EmuCompass(private val app: CompassApp, private val shell: EmuShell) {
    /** The scenario begins: the hardware's sensor events stop. */
    fun start() {
        app.awaitReleased()
        val pkg = app.modePackage
        // The HAL bypass (API 34, debug builds) keeps the HAL in its normal mode, so listeners can
        // activate their sensors; the HAL's own events are not read, only injected ones. In the
        // older data injection mode the emulator's HAL refuses to activate a sensor (CI try 1 of
        // change `emulator-compass`: "Error activating sensor 3 (Invalid argument)").
        val tries = if (Build.VERSION.SDK_INT >= 34) {
            listOf("HAL_BYPASS_REPLAY_DATA_INJECTION" to "hal_bypass_replay_data_injection", "DATA_INJECTION" to "data_injection")
        } else {
            listOf("DATA_INJECTION" to "data_injection")
        }
        normal("start")
        for ((word, arg) in tries) {
            try {
                shell.run("dumpsys", "sensorservice", arg, pkg)
                val line = modeLine()
                // The mode counts only with the app's package: a mode left without one (a reset that
                // the HAL refused) lets the hardware's events through.
                if (line == "Mode : $word : $pkg") {
                    Log.i(TAG, "the sensor service is in mode $arg: $line")
                    return
                }
                Log.w(TAG, "the sensor service did not take the mode $arg: $line")
                normal("after $arg")
            } catch (e: Throwable) {
                Log.w(TAG, "the sensor service's mode $arg could not be set: $e")
            }
        }
    }

    /**
     * Sets the sensor service back to its normal mode. The goldfish HAL refuses the switch while
     * any sensor is active in it (`MultihalSensors::setOperationMode`), and in an injection mode
     * the sensor service lets every client activate sensors, the system's own among them (AOSP
     * `SensorService::enable` restricts only the RESTRICTED mode). A refused switch leaves the
     * service in its injection mode without a package, while `SensorDevice` has already left the
     * HAL bypass, so injected events go to the HAL, which drops them (`emulator-compass` try 3; PR
     * runs 50775973904 and 50782475679: 27 to 30 requests over 3 s, all refused). AOSP clears the
     * HAL before the same switch out of the replay mode (`dev.disableAllSensors()`), not out of the
     * HAL bypass. So after [NORMAL_TRIES] quick requests the platform's "sensors off" (the
     * all-sensor privacy, as the shell) clears the HAL, the requests go on for up to
     * [NORMAL_LIMIT_MS], and the sensors are turned on again.
     */
    private fun normal(why: String) {
        var line = modeLine()
        var n = 0
        while (line != NORMAL_LINE && n < NORMAL_TRIES) {
            shell.run("dumpsys", "sensorservice", "enable")
            n++
            line = modeLine()
        }
        if (line != NORMAL_LINE) {
            Log.w(TAG, "the sensor service refused the normal mode ($why) $n time(s): $line; ${activeSensors()}")
            line = sensorsOff {
                val until = System.nanoTime() + NORMAL_LIMIT_MS * 1_000_000
                var l = modeLine()
                while (l != NORMAL_LINE && System.nanoTime() - until < 0) {
                    shell.run("dumpsys", "sensorservice", "enable")
                    n++
                    l = modeLine()
                    if (l != NORMAL_LINE) Thread.sleep(NORMAL_PAUSE_MS)
                }
                l
            }
        }
        Log.i(TAG, "normal mode ($why): $line after $n request(s)")
    }

    /**
     * Runs [block] with the platform's sensors off (the all-sensor privacy, `setAllSensorPrivacy`,
     * before API 31 `setSensorPrivacy`), and turns them on again; without that switch, just [block].
     */
    private fun <T> sensorsOff(block: () -> T): T {
        val privacy = app.instrumentation.context.getSystemService(SENSOR_PRIVACY_SERVICE)
        val set = privacy?.javaClass?.methods?.firstOrNull {
            (it.name == "setAllSensorPrivacy" || it.name == "setSensorPrivacy") &&
                it.parameterTypes.contentEquals(arrayOf(Boolean::class.javaPrimitiveType))
        }
        if (set == null) {
            Log.w(TAG, "the platform has no switch for all sensors")
            return block()
        }
        val automation = app.instrumentation.uiAutomation
        automation.adoptShellPermissionIdentity(MANAGE_SENSOR_PRIVACY)
        try {
            set.invoke(privacy, true)
            try {
                return block()
            } finally {
                set.invoke(privacy, false)
            }
        } catch (e: java.lang.reflect.InvocationTargetException) {
            throw e.cause ?: e
        } finally {
            automation.dropShellPermissionIdentity()
        }
    }

    /** The sensor service's active sensors, for the log: which client keeps the HAL busy. */
    private fun activeSensors(): String {
        val dump = shell.run("dumpsys", "sensorservice").out
        val from = dump.indexOf("Active sensors:")
        if (from < 0) return "no active sensors' list"
        val to = dump.indexOf("Socket Buffer size", from).let { if (it < 0) dump.length else it }
        return dump.substring(from, to).trim().lineSequence().joinToString(" | ") { it.trim() }
    }

    /**
     * The scenario has ended: the hardware's events come back. Before that the sensor service lets
     * go of the ended app's listeners ([CompassApp.awaitReleased]): the normal mode activates every
     * client's sensors again.
     */
    fun finish() {
        app.awaitReleased()
        normal("finish")
    }

    /** The sensor service's `Mode :` line, for the log. */
    private fun modeLine(): String = shell.run("dumpsys", "sensorservice").out.lineSequence()
        .firstOrNull { it.trimStart().startsWith("Mode :") }?.trim() ?: "no Mode line"

    companion object {
        private const val TAG = "EmuCompass"
        private const val NORMAL_TRIES = 5
        private const val NORMAL_LINE = "Mode : NORMAL"

        /** How long the sensor service is asked for the normal mode with the sensors off, at most, and the pause between two requests. */
        private const val NORMAL_LIMIT_MS = 3_000L
        private const val NORMAL_PAUSE_MS = 100L
        private const val MANAGE_SENSOR_PRIVACY = "android.permission.MANAGE_SENSOR_PRIVACY"

        /** Context.SENSOR_PRIVACY_SERVICE (hidden). */
        private const val SENSOR_PRIVACY_SERVICE = "sensor_privacy"
    }
}

/**
 * The app's process as [EmuCompass] reads it: its listeners are read
 * from the sensor service's record (`DriverCompassApp`).
 */
interface CompassApp {
    /**
     * The name that the sensor service's injection mode is given. The service lets a connection
     * whose name, its listener's class, contains it (`SensorService::isAllowListedPackage`: a
     * substring match) take part.
     */
    val modePackage: String

    /** The instrumentation whose `UiAutomation` lends the shell's permissions. */
    val instrumentation: Instrumentation

    /**
     * Once the app's process has ended: waits until the sensor service has let go of its listeners;
     * while it runs, returns at once. A mode switch before that can freeze the platform: for a sensor
     * whose only client is idle, `SensorDevice::enableAllSensors` asks the HAL for the period
     * `INT64_MAX`; the goldfish HAL adds it to the event's time, which overflows, so its thread
     * posts events without end and never gives its lock back (design-stages-4-5.md 5o.15 of the
     * change emulator-driver).
     */
    fun awaitReleased()
}
