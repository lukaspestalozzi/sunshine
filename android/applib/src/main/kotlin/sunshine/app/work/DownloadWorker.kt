package sunshine.app.work

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

/**
 * The background work of region downloads (ANDROID-3, REG-5, design D1): unique work with the
 * constraints "network" and "storage not low", a data-sync foreground job with the notification of
 * design D8 8, going on without it where the platform refuses the job or the permission. It takes
 * the downloader from `AppGraph`, whether the app is in front or the platform started the process
 * for it. Package 30 writes it; until then it ends at once.
 */
class DownloadWorker(context: Context, parameters: WorkerParameters) : Worker(context, parameters) {
    override fun doWork(): Result = Result.success()
}
