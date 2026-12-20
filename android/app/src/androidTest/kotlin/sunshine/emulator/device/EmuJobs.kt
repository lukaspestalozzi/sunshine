package sunshine.emulator.device

import sunshine.emulator.EmuApplication
import sunshine.emulator.OnDevice
import sunshine.harness.device.Device
import sunshine.harness.run.StepFailed
import sunshine.harness.side.local.AppJobs
import sunshine.harness.world.StorageCondition
import sunshine.harness.world.World

/**
 * The job scheduler on the emulator (design D5.2, D6.2; STEPS.md 4.8): WorkManager in its test
 * mode (`HarnessPlatform` initialises it), whose `TestDriver` [AppJobs] drives as the platform's
 * scheduler would, as the JVM's `JvmJobs` does; the world's conditions are this device's world's.
 *
 * - **Constraints.** A work's network constraint holds while the world's network is online; its
 *   storage-not-low constraint while the world's storage is not low. The emulator's network is the
 *   harness's `SimulatedConnectivity` (D9 gap 2), so [EmuRadio] and [EmuFiles] call [sync] after
 *   each change; the platform's broadcasts `DEVICE_STORAGE_LOW` and `DEVICE_STORAGE_OK` and every
 *   change of the app's work do too. When a constraint stops holding, a running work is stopped
 *   with the constraint's reason and runs again once the constraints hold.
 * - **The end of the process** (steps 58 to 61, 60, 209): the work that runs is stopped, also
 *   where it runs in the foreground, and the scheduler starts it again where its constraints
 *   hold; a force stop (step 254) holds the app's work until its next launch.
 * - **A refused foreground job** (step 213, risk R6): by default R6's fall-back, documented as a
 *   model: [EmuApplication] fails the app's `startForegroundService` with
 *   `ForegroundServiceStartNotAllowedException`, as Android 12 and newer fail it for an app in the
 *   background and Android 15 once the app's daily time for data-sync jobs is used up, so that
 *   the start fails as the platform fails it (STEPS.md row 213). The platform's own switch,
 *   `appops set com.sunshine.app START_FOREGROUND ignore` (undone at the scenario's end), is
 *   kept for the instrumentation's argument `sunshine.foregroundRefusal=appops`: rounds 8 to 10
 *   showed that it is no failed start. The platform ignored `startForeground` silently
 *   (`Service.startForeground() not allowed due to app op`), WorkManager's `setForeground`
 *   succeeded, and 0.2 s later the platform listed the ignored job's notification (self-test
 *   213 "no notification of it is shown").
 *
 * WorkManager lives as long as the instrumented process: it outlives a modelled process end, as the
 * platform's scheduler does. Every member runs on the main thread.
 */
class EmuJobs(private val device: EmuDevice) : Device.Jobs {
    private val jobs = AppJobs(device.main, { device.process.app }) {
        val world: World = device.world ?: return@AppJobs true to true
        (world.network == World.Network.ONLINE) to (world.storage.condition != StorageCondition.LOW)
    }

    /** The app op was changed by step 213 and is restored at the scenario's end. */
    private var appOpChanged = false

    private val packageName: String get() = device.process.app.packageName

    override fun constraints(network: Boolean, storageNotLow: Boolean) = jobs.constraints(network, storageNotLow)

    override fun refuseForeground() {
        when (val way = OnDevice.arg("foregroundRefusal") ?: INJECTED) {
            APPOPS -> {
                val out = device.shell.run("appops", "set", packageName, "START_FOREGROUND", "ignore")
                appOpChanged = true
                val mode = device.shell.run("appops", "get", packageName, "START_FOREGROUND").out
                if (!mode.contains("ignore")) {
                    throw StepFailed(
                        "the platform did not take the refusal of the app's foreground jobs: `appops set $packageName " +
                            "START_FOREGROUND ignore` answered `${out.toString().trim()}`, and the op reads `${mode.trim()}`"
                    )
                }
            }

            INJECTED -> EmuApplication.refuseForeground = true

            else -> throw StepFailed("sunshine.foregroundRefusal is `$way`: it is $INJECTED (the default) or $APPOPS")
        }
    }

    override fun running(): List<String> = jobs.running()

    /** The app is launched: the scheduler is attached, and work that a force stop held may start. */
    fun launched() = jobs.launched()

    /** The process has ended: by the platform, or by a force stop when [forced]. */
    fun processEnded(forced: Boolean) = jobs.processEnded(forced)

    /** The scenario has ended: the observers go and the app op is restored. */
    fun finish() {
        try {
            jobs.finish()
        } finally {
            EmuApplication.refuseForeground = false
            if (appOpChanged) {
                appOpChanged = false
                device.shell.run("appops", "set", packageName, "START_FOREGROUND", "default")
            }
        }
    }

    /** Gives each work the scheduler's verdict now (from any thread). */
    fun sync() = jobs.sync()

    companion object {
        /** The ways of step 213 (`sunshine.foregroundRefusal`). */
        const val APPOPS = "appops"
        const val INJECTED = "injected"
    }
}
