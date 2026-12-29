package com.sunshine.app

import android.app.job.JobParameters
import android.app.job.JobService
import android.os.Build
import androidx.annotation.RequiresApi

/** The job of a download from Android 14 on: one that the user has started, which gets as much time as it needs (ANDROID-3). */
@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
class DownloadJob : JobService() {
    private var run: Background.Run? = null

    override fun onStartJob(job: JobParameters): Boolean {
        val sunshine = Sunshine.of(this)
        if (!sunshine.regions.isUnfinished) return false
        run =
            sunshine.background.Run(
                begin = { run, notification ->
                    if (job.isUserInitiatedJob) {
                        setNotification(job, DownloadNotice.ID, notification, JOB_END_NOTIFICATION_POLICY_REMOVE)
                        run.isShown = true
                    }
                },
                end = { isAgain -> jobFinished(job, isAgain) },
            )
        return true
    }

    /** The phone stops it without a network or with low storage, and begins it again when it can. */
    override fun onStopJob(job: JobParameters): Boolean {
        run?.close()
        return true
    }
}
