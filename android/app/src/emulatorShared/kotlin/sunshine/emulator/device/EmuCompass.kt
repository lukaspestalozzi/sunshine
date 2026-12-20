package sunshine.emulator.device

import android.app.Instrumentation
import android.hardware.Sensor
import android.hardware.SensorManager
import android.os.Build
import android.os.SystemClock
import android.util.Log
import sunshine.harness.run.StepFailed

/**
 * The device's compass on the emulator (step 203; change `emulator-compass`): the platform's own
 * sensor service, in an injection mode.
 *
 * The emulator's sensors report all the time, so a device at rest would report a heading before
 * step 203, which STEPS.md says it does not. At the scenario's start the sensor service is put in
 * an injection mode for the app's package, as the shell: the HAL bypass
 * (`dumpsys sensorservice hal_bypass_replay_data_injection`, API 34 and later), else data injection
 * (`data_injection`; probe of 2026-12-18). The hardware's events stop, and listeners get only what
 * is injected. Step 203 then injects, through the platform (`SensorManager.injectSensorData`, a
 * system API, with the shell's permission to inject), the events of a device lying flat with its top towards the
 * heading, as the JVM's model gives them: the heading sensor where the device has one, the
 * orientation sensor, the accelerometer and the magnetometer, every [PERIOD_MS] until the
 * scenario's end, so that a listener registered later gets it too. The scenario's end stops the
 * injection and sets the service back to normal (`dumpsys sensorservice enable`).
 *
 * The same code in both runners (change emulator-driver, step 3b): what it needs of the app's
 * process is [CompassApp]'s.
 */
@Suppress("DEPRECATION") // TYPE_ORIENTATION: the emulator's compass sensor, as the stub reads it.
class EmuCompass(private val app: CompassApp, private val shell: EmuShell) {
    private val sensors: SensorManager get() = app.sensors

    @Volatile
    private var headingDeg: Double? = null
    private var injector: Thread? = null
    private var injecting = false

    /** The sensor service's mode for this scenario: [HAL_BYPASS] where the platform has it, else [DATA_INJECTION]. */
    private var mode = DATA_INJECTION

    /** The scenario begins: the hardware's sensor events stop. */
    fun start() {
        headingDeg = null
        injecting = false
        val pkg = app.modePackage
        // The HAL bypass (API 34, debug builds) keeps the HAL in its normal mode, so listeners can
        // activate their sensors; the HAL's own events are not read, only injected ones. In the
        // older data injection mode the emulator's HAL refuses to activate a sensor (CI try 1 of
        // change `emulator-compass`: "Error activating sensor 3 (Invalid argument)").
        val tries = if (Build.VERSION.SDK_INT >= 34) {
            listOf(HAL_BYPASS to "hal_bypass_replay_data_injection", DATA_INJECTION to "data_injection")
        } else {
            listOf(DATA_INJECTION to "data_injection")
        }
        normal("start", START_NORMAL_MS)
        for ((m, arg) in tries) {
            try {
                shell.run("dumpsys", "sensorservice", arg, pkg)
                val line = modeLine()
                val word = if (m == HAL_BYPASS) "HAL_BYPASS_REPLAY_DATA_INJECTION" else "DATA_INJECTION"
                // The mode counts only with the app's package: a mode left without one (a reset that
                // the HAL refused) takes no injected events.
                if (line == "Mode : $word : $pkg") {
                    mode = m
                    injecting = true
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
     * Sets the sensor service back to its normal mode. The emulator's HAL refuses that now and then
     * (`setOperationMode failed for SubHal`; CI try 3 of change `emulator-compass`), which leaves
     * the service in its injection mode without a package, so it is asked again. The goldfish HAL
     * refuses while any sensor is active, so at the start, while the last scenario's process and
     * its listeners may still be going, it is asked again for up to [START_NORMAL_MS] (PR 53's CI:
     * five quick requests all failed, and the scenario ran without injection).
     */
    private fun normal(why: String, limitMs: Long = 0) {
        val until = System.nanoTime() + limitMs * 1_000_000
        var line = modeLine()
        var n = 0
        while (line != "Mode : NORMAL" && (n < NORMAL_TRIES || System.nanoTime() - until < 0)) {
            if (n >= NORMAL_TRIES) Thread.sleep(NORMAL_PAUSE_MS)
            shell.run("dumpsys", "sensorservice", "enable")
            n++
            line = modeLine()
        }
        Log.i(TAG, "normal mode ($why): $line after $n request(s)")
    }

    /** The scenario has ended: no more injected events, and the hardware's come back. */
    fun finish() {
        headingDeg = null
        injector?.let {
            it.interrupt()
            it.join(JOIN_MS)
        }
        injector = null
        try {
            initInjection(false)
        } catch (e: Throwable) {
            Log.w(TAG, "the injection could not be closed: $e")
        }
        normal("finish")
        injecting = false
    }

    /** When the harness first saw each sensor listener of the app's process (`System.nanoTime`), while a heading is reported. */
    private val seen = HashMap<Any, Long>()

    /**
     * The compass's next reading on its way to a listener that registered while a heading is
     * reported, named, or null (STEPS.md 5.2, [EmuDevice.platformMotion]): a new listener gets the
     * reading of the next injection, at most [PERIOD_MS] later, on real time; a step waits for it.
     * Bounded: [PERIOD_MS] and [DELIVERY_MS] after the harness first saw the listener.
     */
    fun motion(): String? {
        if (headingDeg == null) return null
        val now = System.nanoTime()
        val listeners = listeners()
        synchronized(seen) {
            seen.keys.retainAll(listeners)
            for (l in listeners) {
                if (seen.putIfAbsent(l, now) == null) Log.i(TAG, "a reading is on its way to the new listener $l")
            }
            val waiting = seen.values.any { now - it < (PERIOD_MS + DELIVERY_MS) * 1_000_000 }
            return if (waiting) "the compass's reading is on its way to a new listener" else null
        }
    }

    /**
     * The sensor listeners of the app's process. Each context has a sensor manager of its own: the
     * application's, the instrumentation's target context (which the self-test's stub uses; PR 53's
     * CI: its listener was not seen through the application's), and the current activity's.
     */
    private fun listeners(): Set<Any> = app.listeners()

    /** Step 203: the device reports [degrees] from now on. */
    fun heading(degrees: Double) {
        if (!injecting) throw StepFailed("the emulator's sensor service is not in data injection mode, so the heading cannot be reported")
        val error = initInjection(true)
        if (error != null) throw StepFailed("the emulator's sensor service takes no injected events: $error")
        val targets = listOf(Sensor.TYPE_HEADING, Sensor.TYPE_ORIENTATION, Sensor.TYPE_ACCELEROMETER, Sensor.TYPE_MAGNETIC_FIELD)
            .mapNotNull { type -> sensors.getSensorList(type).firstOrNull { mode == HAL_BYPASS || SUPPORTED.invoke(it) as Boolean } }
        if (targets.none { it.type == Sensor.TYPE_HEADING || it.type == Sensor.TYPE_ORIENTATION }) {
            throw StepFailed("the emulator has no heading or orientation sensor that takes injected events")
        }
        headingDeg = degrees
        inject(targets, degrees)
        if (injector == null) {
            injector = Thread({
                try {
                    while (!Thread.currentThread().isInterrupted) {
                        Thread.sleep(PERIOD_MS)
                        headingDeg?.let { inject(targets, it) }
                    }
                } catch (_: InterruptedException) {
                    // The scenario has ended.
                }
            }, "EmuCompass").apply {
                isDaemon = true
                start()
            }
        }
    }

    private fun inject(targets: List<Sensor>, heading: Double) {
        val now = SystemClock.elapsedRealtimeNanos()
        asShell {
            for (sensor in targets) {
                val ok = INJECT.invoke(
                    sensors,
                    sensor,
                    values(sensor.type, heading),
                    SensorManager.SENSOR_STATUS_ACCURACY_HIGH,
                    now
                ) as Boolean
                if (!ok) Log.w(TAG, "the sensor service refused an event of ${sensor.name}")
            }
        }
    }

    /** The sensor service's `Mode :` line, for the log. */
    private fun modeLine(): String = shell.run("dumpsys", "sensorservice").out.lineSequence()
        .firstOrNull { it.trimStart().startsWith("Mode :") }?.trim() ?: "no Mode line"

    /** Starts or ends this process's injection; returns null, or why it could not start. */
    private fun initInjection(enable: Boolean): String? = asShell {
        val ok = if (Build.VERSION.SDK_INT >=
            34
        ) {
            INIT_MODE.invoke(sensors, enable, mode) as Boolean
        } else {
            INIT.invoke(sensors, enable) as Boolean
        }
        if (ok || !enable) null else "SensorManager.initDataInjection(true, $mode) returned false"
    }

    private fun <T> asShell(block: () -> T): T {
        val automation = app.instrumentation.uiAutomation
        automation.adoptShellPermissionIdentity(LOCATION_HARDWARE)
        try {
            return block()
        } catch (e: java.lang.reflect.InvocationTargetException) {
            throw e.cause ?: e
        } finally {
            automation.dropShellPermissionIdentity()
        }
    }

    companion object {
        private const val TAG = "EmuCompass"
        private const val PERIOD_MS = 50L

        /** The time an injected reading takes to reach a listener's thread, at most (a bound, not measured). */
        private const val DELIVERY_MS = 50L
        private const val JOIN_MS = 1_000L
        private const val NORMAL_TRIES = 5

        /** How long the start asks for the normal mode at most, and the pause between two requests after the first [NORMAL_TRIES]. */
        private const val START_NORMAL_MS = 3_000L
        private const val NORMAL_PAUSE_MS = 100L
        private const val LOCATION_HARDWARE = "android.permission.LOCATION_HARDWARE"

        /** The heading sensor's accuracy in degrees, as the JVM's model reports it. */
        private const val HEADING_ACCURACY_DEG = 10f

        private val SUPPORTED = Sensor::class.java.getMethod("isDataInjectionSupported")

        /** SensorManager.DATA_INJECTION and HAL_BYPASS_REPLAY_DATA_INJECTION (system API). */
        private const val DATA_INJECTION = 1
        private const val HAL_BYPASS = 4

        private val INIT = SensorManager::class.java.getMethod("initDataInjection", Boolean::class.javaPrimitiveType)
        private val INIT_MODE by lazy {
            SensorManager::class.java.getMethod("initDataInjection", Boolean::class.javaPrimitiveType, Int::class.javaPrimitiveType)
        }
        private val INJECT = SensorManager::class.java.getMethod(
            "injectSensorData",
            Sensor::class.java,
            FloatArray::class.java,
            Int::class.javaPrimitiveType,
            Long::class.javaPrimitiveType
        )

        /** The values of a device lying flat, its top towards [heading] degrees from north (as the JVM's model). */
        fun values(type: Int, heading: Double): FloatArray {
            val a = Math.toRadians(heading)
            return when (type) {
                Sensor.TYPE_HEADING -> floatArrayOf(heading.toFloat(), HEADING_ACCURACY_DEG)

                Sensor.TYPE_ORIENTATION -> floatArrayOf(heading.toFloat(), 0f, 0f)

                Sensor.TYPE_ACCELEROMETER -> floatArrayOf(0f, 0f, SensorManager.GRAVITY_EARTH)

                // The field of the Alps: 21.5 µT horizontal towards north, 42 µT down.
                Sensor.TYPE_MAGNETIC_FIELD -> floatArrayOf((-Math.sin(a) * 21.5).toFloat(), (Math.cos(a) * 21.5).toFloat(), -42f)

                else -> throw IllegalArgumentException("no values for sensor type $type")
            }
        }
    }
}

/**
 * The app's process as [EmuCompass] reads it: in the in-process run the app is the harness's own
 * process (`EmuCompassApp`); from the driver the injection is the driver's and the app's
 * listeners are read from the sensor service's record (`DriverCompassApp`).
 */
interface CompassApp {
    /**
     * The package that the sensor service's injection mode names. The service lets a connection
     * whose package contains it ( `SensorService::isAllowListedPackage`: a substring match) take
     * part: the app's listeners and the injecting process.
     */
    val modePackage: String

    /** The sensor manager of the process that injects. */
    val sensors: SensorManager

    /** The instrumentation whose `UiAutomation` lends the shell's permission to inject. */
    val instrumentation: Instrumentation

    /** The app's sensor listeners now, each by an identity that stays while it stays registered. */
    fun listeners(): Set<Any>
}
