package sunshine.driver

import android.content.Intent
import android.util.Log
import java.io.File
import sunshine.emulator.device.jvmOnly
import sunshine.harness.device.Device
import sunshine.harness.run.StepFailed
import sunshine.harness.side.AppStore
import sunshine.harness.side.StoreOp
import sunshine.harness.steps.DataClearing

/**
 * The app's files and the storage's conditions from the driver (`Device.Files`):
 *
 * - **The app's files**: operations on the app's files ([StoreOp]), in the
 *   app's process while it runs, else in its process `:store` (O6).
 * - **Low storage** (step 38): the platform's device storage monitor is forced into its low state
 *   and out of it, from the driver's shell; the scenario's end resets it. While the app runs, the
 *   step waits until the app's process has heard the monitor's broadcast (at most
 *   [BROADCAST_MS]) and its scheduler, which reads the world's condition over the seam, has synced
 *   (`AgentJobs`); a process that starts later reads the condition at its start.
 * - **Full storage** (step 38): the world's condition, which the harness's `FaultyStorage` follows
 *   in the app's process; nothing here.
 */
class DriverFiles(private val device: DriverDevice, private val store: () -> AppStore) :
    Device.Files,
    DataClearing {
    /** The monitor was forced by step 38 and is reset at the scenario's end. */
    private var forced = false

    override fun appFiles(): List<File> = store().run(StoreOp.AppFiles).map(::File)

    override fun clearCache() = jvmOnly(43)

    override fun clearData() = jvmOnly(42)

    override fun fill() {
        // The world's condition is full: `FaultyStorage` writes nothing.
    }

    override fun low(on: Boolean) {
        @Suppress("DEPRECATION")
        val wanted = if (on) Intent.ACTION_DEVICE_STORAGE_LOW else Intent.ACTION_DEVICE_STORAGE_OK
        val running = device.process.running
        if (running) device.jobs.listenStorage(wanted)
        val out = device.shell.run("cmd", "devicestoragemonitor", if (on) "force-low" else "force-not-low", "-f")
        forced = true
        if (out.err.isNotBlank() || out.out.contains("Unknown", ignoreCase = true)) {
            throw StepFailed(
                "the platform's storage monitor did not take the ${if (on) "low" else "normal"} state: ${out.toString().trim()}"
            )
        }
        if (running && !device.jobs.storageHeard(BROADCAST_MS)) {
            Log.w(TAG, "the storage monitor's broadcast ${wanted.substringAfterLast('.')} did not reach the app within $BROADCAST_MS ms")
        }
    }

    /** The scenario has ended: the storage monitor follows the real storage again. */
    fun finish() {
        if (!forced) return
        forced = false
        device.shell.run("cmd", "devicestoragemonitor", "reset", "-f")
    }

    private companion object {
        const val TAG = "DriverFiles"

        /** How long step 38 waits for the storage monitor's broadcast to reach the app, in real ms. */
        const val BROADCAST_MS = 5_000L
    }
}
