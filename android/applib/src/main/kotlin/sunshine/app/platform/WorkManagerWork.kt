package sunshine.app.platform

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import androidx.work.Configuration
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.ListenableWorker
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequest
import androidx.work.WorkManager
import java.util.concurrent.CopyOnWriteArrayList

/**
 * WorkManager behind [BackgroundWork] (design D1, D5.2).
 *
 * WorkManager's start-up initialiser is removed from the manifest: this class starts WorkManager
 * when the process starts (`SunshineApplication` builds the platform at once), so that work the
 * platform resumes after a boot or a process end finds it; a harness starts WorkManager in its test
 * mode before it builds this class, which then leaves it as it is.
 *
 * The region downloads are one unique work ([WORK_NAME]) of the worker `work/DownloadWorker`, with
 * the constraints "network" (WorkManager's "connected": a network with validated internet access,
 * ANDROID-3) and "storage not low" (KEEP-3): the platform starts it when both hold, stops it when
 * one ends, and starts it again after the process ended or the device restarted (ANDROID-3). The
 * platform layer does not see the worker's class: WorkManager gets it by its name.
 */
class WorkManagerWork(private val context: Context) : BackgroundWork {
    /** Whether storage is low as the platform's broadcasts said last; null before the first. */
    @Volatile private var low: Boolean? = null

    /** Those listening to changes of [storageLow] ([onStorageChange]). */
    private val listeners = CopyOnWriteArrayList<() -> Unit>()

    /** Receives on the main thread (no handler is given), where it calls the listeners. */
    private val storage =
        object : BroadcastReceiver() {
            @Suppress("DEPRECATION")
            override fun onReceive(context: Context, intent: Intent) {
                val before = low
                when (intent.action) {
                    Intent.ACTION_DEVICE_STORAGE_LOW -> low = true
                    Intent.ACTION_DEVICE_STORAGE_OK -> low = false
                    else -> return
                }
                // The first broadcast counts as a change: before it the sticky one was read at each question.
                if (low != before) listeners.forEach { it() }
            }
        }

    init {
        if (!WorkManager.isInitialized()) {
            WorkManager.initialize(context, Configuration.Builder().build())
        }
        try {
            // The platform's own broadcasts (protected): no other app can send them.
            @Suppress("DEPRECATION")
            val filter = IntentFilter(Intent.ACTION_DEVICE_STORAGE_LOW)
            @Suppress("DEPRECATION")
            filter.addAction(Intent.ACTION_DEVICE_STORAGE_OK)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.registerReceiver(storage, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                context.registerReceiver(storage, filter)
            }
        } catch (_: RuntimeException) {
            // Without the broadcasts the sticky one is read at each question.
        }
    }

    /** Schedules the work unless it is scheduled or running already. */
    override fun ensureDownloadWork() {
        WorkManager.getInstance(context).enqueueUniqueWork(WORK_NAME, ExistingWorkPolicy.KEEP, request())
    }

    /** Schedules the work; where it runs now, once more after it ends (it may be ending). */
    override fun queueDownloadWork() {
        WorkManager.getInstance(context).enqueueUniqueWork(WORK_NAME, ExistingWorkPolicy.APPEND_OR_REPLACE, request())
    }

    override fun cancelDownloadWork() {
        WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
    }

    /**
     * Whether the device's storage is low as the job scheduler counts it (KEEP-3): the platform's
     * broadcasts `DEVICE_STORAGE_LOW` and `DEVICE_STORAGE_OK`, which WorkManager's own constraint
     * "storage not low" follows too. The last one received counts (the sticky one at the start,
     * then each change); before any, the sticky one.
     */
    override fun storageLow(): Boolean = low ?: stickyLow()

    override fun onStorageChange(listener: () -> Unit): Cancellable {
        listeners.add(listener)
        return Cancellable { listeners.remove(listener) }
    }

    @Suppress("DEPRECATION")
    private fun stickyLow(): Boolean {
        val sticky = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.registerReceiver(null, storageFilter(), Context.RECEIVER_NOT_EXPORTED)
            } else {
                context.registerReceiver(null, storageFilter())
            }
        } catch (_: RuntimeException) {
            null
        }
        return sticky?.action == Intent.ACTION_DEVICE_STORAGE_LOW
    }

    @Suppress("DEPRECATION")
    private fun storageFilter(): IntentFilter = IntentFilter(Intent.ACTION_DEVICE_STORAGE_LOW).apply {
        addAction(Intent.ACTION_DEVICE_STORAGE_OK)
    }

    private fun request(): OneTimeWorkRequest {
        val worker = Class.forName(WORKER).asSubclass(ListenableWorker::class.java)
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .setRequiresStorageNotLow(true)
            .build()
        return OneTimeWorkRequest.Builder(worker).setConstraints(constraints).addTag(WORK_NAME).build()
    }

    companion object {
        /** The unique work of the region downloads, also its tag. */
        const val WORK_NAME = "sunshine.region-downloads"

        /** The worker's class (`work/DownloadWorker`), which the platform layer does not import. */
        const val WORKER = "sunshine.app.work.DownloadWorker"
    }
}
