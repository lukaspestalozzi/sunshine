package sunshine.emulator.device

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.util.Log
import androidx.work.WorkManager
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import sunshine.harness.device.Device
import sunshine.harness.run.StepFailed
import sunshine.harness.steps.DataClearing

/**
 * The app's files and the storage's conditions on the emulator (design D5.2, D6.2; STEPS.md 4.5,
 * 4.8): the same calls as on the JVM (`JvmFiles`), in the app's process, on the device's real
 * files, and the platform's own low-storage condition:
 *
 * - **Clearing the cache** (step 43; KEEP-1): what the app's `cacheDir` and `code_cache` hold is
 *   deleted, and nothing else, as the platform's "Clear cache" does.
 * - **Clearing the data** (step 42): everything in the app's data folder is deleted, its
 *   background work cancelled and its runtime permissions reset ([EmuPositions.reset]), as
 *   `pm clear` does; `pm clear` itself would end the instrumented process.
 * - **Low storage** (step 38): the platform's device storage monitor is forced into its low state
 *   (`cmd devicestoragemonitor force-low -f`, which sends `ACTION_DEVICE_STORAGE_LOW`), and out of
 *   it (`force-not-low -f`); the scenario's end resets the monitor. The job scheduler's constraint
 *   follows the world's condition ([EmuJobs]), once the monitor's broadcast has reached the app's
 *   process (at most [BROADCAST_MS]): the platform's job scheduler and the app hear the same
 *   change, and the work is not stopped before the app can know why (emulator round 7).
 * - **Full storage** (step 38): the world's condition, which the harness's `FaultyStorage` follows;
 *   nothing here.
 */
class EmuFiles(private val device: EmuDevice) :
    Device.Files,
    DataClearing {
    private val app: Context get() = device.process.app

    /** The monitor was forced by step 38 and is reset at the scenario's end. */
    private var forced = false

    override fun appFiles(): List<File> = app.dataDir.walkTopDown().filter { it.isFile }.toList()

    override fun clearCache() {
        for (folder in listOf(app.cacheDir, app.codeCacheDir)) folder.listFiles()?.forEach { it.deleteRecursively() }
    }

    override fun fill() {
        // The world's condition is full: `FaultyStorage` writes nothing.
    }

    override fun low(on: Boolean) {
        @Suppress("DEPRECATION")
        val wanted = if (on) Intent.ACTION_DEVICE_STORAGE_LOW else Intent.ACTION_DEVICE_STORAGE_OK
        val heard = CountDownLatch(1)
        // Registered after the app's own receiver, on the main thread too: when it hears the
        // change, the app's receiver has heard it before.
        val receiver =
            object : BroadcastReceiver() {
                override fun onReceive(context: Context, intent: Intent) {
                    if (intent.action == wanted) heard.countDown()
                }
            }

        @Suppress("DEPRECATION")
        val filter = IntentFilter(Intent.ACTION_DEVICE_STORAGE_LOW).apply { addAction(Intent.ACTION_DEVICE_STORAGE_OK) }
        app.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        try {
            val out = device.shell.run("cmd", "devicestoragemonitor", if (on) "force-low" else "force-not-low", "-f")
            forced = true
            if (out.err.isNotBlank() || out.out.contains("Unknown", ignoreCase = true)) {
                throw StepFailed(
                    "the platform's storage monitor did not take the ${if (on) "low" else "normal"} state: ${out.toString().trim()}"
                )
            }
            if (!heard.await(BROADCAST_MS, TimeUnit.MILLISECONDS)) {
                Log.w(TAG, "the storage monitor's broadcast ${wanted.substringAfterLast('.')} did not come within $BROADCAST_MS ms")
            }
        } finally {
            app.unregisterReceiver(receiver)
        }
        device.main.run { }
        device.jobs.sync()
    }

    override fun clearData() {
        device.main.run {
            try {
                val work = WorkManager.getInstance(app)
                work.cancelAllWork()
                work.pruneWork()
            } catch (e: IllegalStateException) {
                // Not initialised: the app has not run, so it has no work.
            }
        }
        val prefs = File(app.dataDir, "shared_prefs")
        prefs.listFiles()?.forEach { app.deleteSharedPreferences(it.name.removeSuffix(".xml")) }
        for (name in app.databaseList()) {
            // WorkManager's own database stays open in the instrumented process; its work is cancelled above.
            if (!name.startsWith("androidx.work")) app.deleteDatabase(name)
        }
        app.dataDir.listFiles()?.forEach { if (it.name != "databases") it.deleteRecursively() }
        app.filesDir.mkdirs()
        app.cacheDir.mkdirs()
        app.noBackupFilesDir.mkdirs()
        device.positions.reset()
    }

    /** Why a real end cannot carry the storage's state (change `emulator-real-ends`), or null. */
    fun carryProblem(): String? = if (forced) "a forced storage condition" else null

    /** The scenario has ended: the storage monitor follows the real storage again. */
    fun finish() {
        if (!forced) return
        forced = false
        device.shell.run("cmd", "devicestoragemonitor", "reset", "-f")
    }

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device

    private companion object {
        const val TAG = "EmuFiles"

        /** How long step 38 waits for the storage monitor's broadcast, in real ms. */
        const val BROADCAST_MS = 5_000L
    }
}
