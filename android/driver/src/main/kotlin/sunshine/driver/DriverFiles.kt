package sunshine.driver

import android.content.Intent
import android.util.Log
import java.io.File
import sunshine.harness.device.Device
import sunshine.harness.run.StepFailed
import sunshine.harness.side.AppStore
import sunshine.harness.side.StoreOp
import sunshine.harness.steps.DataClearing

/**
 * The app's files and the storage's conditions from the driver (`Device.Files`; the in-process
 * run's `EmuFiles`):
 *
 * - **The app's files and its cache** (step 43): operations on the app's files ([StoreOp]), in the
 *   app's process while it runs, else in its process `:store` (O6).
 * - **Clearing the data** (step 42, while the app is closed): `pm clear`, the platform's own: it
 *   deletes the app's data folder, cancels its jobs and resets its runtime permissions. The
 *   in-process run cannot use it, since it would end the instrumented process; the driver's
 *   process is not the app's. The positions' part forgets what it granted (`EmuPositions.reset`).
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

    override fun clearCache() = store().run(StoreOp.ClearCache)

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

    override fun clearData() {
        device.store.end()
        val out = device.shell.run("pm", "clear", WorldProvider.APP)
        if (!out.out.contains(
                "Success"
            )
        ) {
            throw StepFailed(
                "the platform did not clear the app's data: `pm clear ${WorldProvider.APP}` answered `${out.toString().trim()}`"
            )
        }
        device.positions.reset()
    }

    /** The scenario has ended: the storage monitor follows the real storage again. */
    fun finish() {
        if (!forced) return
        forced = false
        device.shell.run("cmd", "devicestoragemonitor", "reset", "-f")
    }

    private companion object {
        const val TAG = "DriverFiles"

        /** How long step 38 waits for the storage monitor's broadcast to reach the app, in real ms (as `EmuFiles`). */
        const val BROADCAST_MS = 5_000L
    }
}
