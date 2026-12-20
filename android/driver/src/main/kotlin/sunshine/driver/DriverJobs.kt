package sunshine.driver

import android.os.Bundle
import sunshine.emulator.OnDevice
import sunshine.harness.device.Device
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.SideMethods
import sunshine.harness.run.StepFailed

/**
 * The job scheduler from the driver (`Device.Jobs`): the app's WorkManager runs in its test mode in
 * the app's process, where the agent's `AgentJobs` drives it as the in-process run's `EmuJobs`
 * does; the driver asks the agent. Step 213 has the in-process run's two ways: the injected refusal
 * (the default) in the agent, or `appops set com.sunshine.app START_FOREGROUND ignore` in the
 * driver's shell (`sunshine.foregroundRefusal=appops`), restored at the scenario's end.
 */
class DriverJobs(private val device: DriverDevice) : Device.Jobs {
    /** The app op was changed by step 213 and is restored at the scenario's end. */
    private var appOpChanged = false

    private fun call(method: String, args: Bundle = Bundle()): Bundle {
        val agent = device.process.agent?.takeIf { device.process.running }
            ?: throw StepFailed("the app's scheduler is reached from the driver only while the app runs ($method)")
        return Rpc.call(agent, method, args)
    }

    override fun constraints(network: Boolean, storageNotLow: Boolean) {
        call(SideMethods.JOBS_CONSTRAINTS, Bundle().apply { putBooleanArray(SideMethods.VALUE, booleanArrayOf(network, storageNotLow)) })
    }

    override fun refuseForeground() {
        when (val way = OnDevice.arg("foregroundRefusal") ?: INJECTED) {
            APPOPS -> {
                val out = device.shell.run("appops", "set", WorldProvider.APP, "START_FOREGROUND", "ignore")
                appOpChanged = true
                val mode = device.shell.run("appops", "get", WorldProvider.APP, "START_FOREGROUND").out
                if (!mode.contains("ignore")) {
                    throw StepFailed(
                        "the platform did not take the refusal of the app's foreground jobs: `appops set ${WorldProvider.APP} " +
                            "START_FOREGROUND ignore` answered `${out.toString().trim()}`, and the op reads `${mode.trim()}`"
                    )
                }
            }

            INJECTED -> call(SideMethods.JOBS_REFUSE_FOREGROUND)

            else -> throw StepFailed("sunshine.foregroundRefusal is `$way`: it is $INJECTED (the default) or $APPOPS")
        }
    }

    override fun running(): List<String> = call(SideMethods.JOBS_RUNNING).getStringArrayList(SideMethods.VALUE)!!

    /** Step 38 (`DriverFiles.low`): the app's process listens for the storage monitor's broadcast [action]. */
    fun listenStorage(action: String) {
        call(SideMethods.JOBS_STORAGE_LISTEN, Bundle().apply { putString(SideMethods.ACTION, action) })
    }

    /** Waits up to [ms] real ms until the app's process has heard it; then its scheduler has synced. Whether it came. */
    fun storageHeard(ms: Long): Boolean =
        call(SideMethods.JOBS_STORAGE_HEARD, Bundle().apply { putLong(SideMethods.VALUE, ms) }).getBoolean(SideMethods.VALUE)

    /** The scenario has ended: the app op is restored. */
    fun finish() {
        if (!appOpChanged) return
        appOpChanged = false
        device.shell.run("appops", "set", WorldProvider.APP, "START_FOREGROUND", "default")
    }

    private companion object {
        const val APPOPS = "appops"
        const val INJECTED = "injected"
    }
}
