package com.sunshine.app

import android.app.Notification
import android.content.Context
import android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
import androidx.concurrent.futures.CallbackToFutureAdapter
import androidx.work.ForegroundInfo
import androidx.work.ListenableWorker
import androidx.work.WorkerParameters
import com.google.common.util.concurrent.ListenableFuture
import java.util.concurrent.ExecutionException

/** The job of a download up to Android 13: a foreground job of the data-sync kind (ANDROID-3). */
class DownloadWork(context: Context, parameters: WorkerParameters) : ListenableWorker(context, parameters) {
    private var run: Background.Run? = null

    override fun startWork(): ListenableFuture<Result> =
        CallbackToFutureAdapter.getFuture { result ->
            fun end(isAgain: Boolean) {
                result.set(if (isAgain) Result.retry() else Result.success())
            }
            run = Sunshine.of(applicationContext).background.Run(::show, ::end)
        }

    /** While the app isn't visible, Android 12 and 13 may refuse it. The job then goes on without. */
    private fun show(run: Background.Run, notification: Notification) {
        val asked = setForegroundAsync(ForegroundInfo(DownloadNotice.ID, notification, FOREGROUND_SERVICE_TYPE_DATA_SYNC))
        asked.addListener(
            {
                try {
                    asked.get()
                    run.isShown = true
                } catch (_: ExecutionException) {
                    // It is refused.
                }
            },
            applicationContext.mainExecutor,
        )
    }

    /** The phone stops it without a network or with low storage, and begins it again when it can. */
    override fun onStopped() = applicationContext.mainExecutor.execute { run?.close() }
}
