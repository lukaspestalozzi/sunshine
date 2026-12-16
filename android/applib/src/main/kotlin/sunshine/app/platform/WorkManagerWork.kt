package sunshine.app.platform

import android.content.Context
import androidx.work.Configuration
import androidx.work.WorkManager

/**
 * WorkManager behind [BackgroundWork] (design D1, D5.2).
 *
 * WorkManager's start-up initialiser is removed from the manifest: this class starts WorkManager
 * when the process starts (`SunshineApplication` builds the platform at once), so that work the
 * platform resumes after a boot or a process end finds it; a harness starts WorkManager in its test
 * mode before it builds this class, which then leaves it as it is.
 *
 * Package 30 fills the rest of the body. Until then nothing is scheduled.
 */
class WorkManagerWork(private val context: Context) : BackgroundWork {
    init {
        if (!WorkManager.isInitialized()) {
            WorkManager.initialize(context, Configuration.Builder().build())
        }
    }

    override fun ensureDownloadWork() {}

    override fun cancelDownloadWork() {}

    override fun storageLow(): Boolean = false
}
