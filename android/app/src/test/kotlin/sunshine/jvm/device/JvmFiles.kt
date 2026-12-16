package sunshine.jvm.device

import android.app.Application
import android.content.Intent
import androidx.test.core.app.ApplicationProvider
import androidx.work.WorkManager
import java.io.File
import sunshine.harness.device.Device
import sunshine.harness.steps.DataClearing

/**
 * The app's files and the storage's conditions on the JVM (design D5.2; STEPS.md 4.5, 4.8): the
 * files of Robolectric's environment, which the app reaches through the real `AndroidStorage`
 * (wrapped by `FaultyStorage`), and models of what the platform does with them:
 *
 * - **Clearing the cache** (step 43; KEEP-1): the platform deletes what the app's `cacheDir` and
 *   `code_cache` hold, and nothing else.
 * - **Clearing the data** (step 42): the platform deletes everything in the app's data folder
 *   (files, `no_backup`, databases, preferences, cache), cancels its background work and resets
 *   its runtime permissions to not decided, as `pm clear` and the settings' `Clear storage` do: a
 *   fresh install.
 * - **Low storage** (step 38): the platform's sticky broadcast `ACTION_DEVICE_STORAGE_LOW`, and
 *   `ACTION_DEVICE_STORAGE_OK` when it ends; the job scheduler's constraint follows the world's
 *   condition (`JvmJobs`, package 08).
 * - **Full storage** (step 38): the world's condition, which `FaultyStorage` follows; nothing here.
 */
class JvmFiles(private val device: JvmDevice) :
    Device.Files,
    DataClearing {
    private val app: Application get() = ApplicationProvider.getApplicationContext()

    override fun appFiles(): List<File> = app.dataDir.walkTopDown().filter { it.isFile }.toList()

    override fun clearCache() {
        for (folder in listOf(app.cacheDir, app.codeCacheDir)) folder.listFiles()?.forEach { it.deleteRecursively() }
    }

    override fun fill() {
        // The world's condition is full: `FaultyStorage` writes nothing.
    }

    @Suppress("DEPRECATION")
    override fun low(on: Boolean) {
        if (on) {
            app.removeStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_OK))
            app.sendStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_LOW))
        } else {
            app.removeStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_LOW))
            app.sendStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_OK))
        }
    }

    override fun clearData() {
        // WorkManager's work goes with its database; it is initialised only once the app has run.
        try {
            val work = WorkManager.getInstance(app)
            work.cancelAllWork().result.get()
            work.pruneWork().result.get()
        } catch (e: IllegalStateException) {
            // Not initialised: the app has not run, so it has no work.
        }
        val prefs = File(app.dataDir, "shared_prefs")
        prefs.listFiles()?.forEach { app.deleteSharedPreferences(it.name.removeSuffix(".xml")) }
        for (name in app.databaseList()) app.deleteDatabase(name)
        app.dataDir.listFiles()?.forEach { it.deleteRecursively() }
        // The folders that the platform creates for every app exist again, empty.
        app.filesDir.mkdirs()
        app.cacheDir.mkdirs()
        app.noBackupFilesDir.mkdirs()
        device.positions.reset()
    }

    /** The device this part belongs to. */
    val owner: JvmDevice get() = device
}
