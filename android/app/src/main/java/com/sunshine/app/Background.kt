package com.sunshine.app

import android.app.Notification
import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.annotation.RequiresApi
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

/**
 * Keeps the app alive while a region isn't complete (REG-5, ANDROID-3). For that, the phone gives it a job, and begins the
 * job anew after the network was gone, the storage was low, the app's process has ended or the phone was restarted. The job
 * only shows the progress: the download is always the one of [Regions].
 *
 * Only for the main thread.
 */
class Background(private val context: Context, private val regions: Regions) {
    private val main = Handler(Looper.getMainLooper())
    private val notice = DownloadNotice(context)
    private var hasAsked = false
    private var running: Run? = null

    /**
     * The app has come to the front. Only now may it ask for a job with a notification. Of an earlier job it doesn't know
     * what has become of it: the user can stop one with a button of the phone.
     */
    fun comeToFront() {
        hasAsked = running?.isShown == true
        look()
    }

    /** The regions have changed while the app is in front. */
    fun look() {
        val isAskedAgain = regions.isUnfinished && !hasAsked
        hasAsked = regions.isUnfinished
        if (isAskedAgain) ask()
    }

    private fun ask() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            context.getSystemService(JobScheduler::class.java).schedule(job())
        } else {
            val whileFree = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).setRequiresStorageNotLow(true).build()
            val work =
                OneTimeWorkRequestBuilder<DownloadWork>()
                    .setConstraints(whileFree)
                    .setBackoffCriteria(BackoffPolicy.LINEAR, AGAIN_MS, TimeUnit.MILLISECONDS)
                    .build()
            WorkManager.getInstance(context).enqueueUniqueWork("download", ExistingWorkPolicy.REPLACE, work)
        }
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun job() =
        JobInfo.Builder(JOB, ComponentName(context, DownloadJob::class.java))
            .setUserInitiated(true)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setRequiresStorageNotLow(true)
            .setPersisted(true)
            .setBackoffCriteria(AGAIN_MS, JobInfo.BACKOFF_POLICY_LINEAR)
            .build()

    /**
     * From the begin of a job to its end.
     *
     * @param begin called once with the first notification. Whoever has it accepted by the phone sets [isShown].
     * @param end called when there is nothing to do any more, or nothing for now. Then the phone is to begin the job again later.
     */
    inner class Run(private val begin: (Run, Notification) -> Unit, private val end: (isAgain: Boolean) -> Unit) {
        /** Whether the phone shows the notification for the job. */
        var isShown = false

        private var percent: Int? = null
        private val look: () -> Unit = { main.post(::lookAgain) }
        private var isWaiting = false
        /** While the job runs, the phone doesn't sleep. For a server that fails for long, that would be a waste. */
        private val giveUp = Runnable { finish(isAgain = true) }

        init {
            running?.close()
            running = this
            regions.listeners += look
            // The phone waits for the notification only for some seconds.
            main.postDelayed({ if (percent == null) show(0) }, KNOWN_AFTER_MS)
            regions.wake()
            lookAgain()
        }

        private fun lookAgain() {
            if (running !== this) return
            if (!regions.isUnfinished) return finish(isAgain = false)
            regions.percent?.let(::show)
            if (regions.waitsForServer == isWaiting) return
            isWaiting = regions.waitsForServer
            if (isWaiting) main.postDelayed(giveUp, SERVER_FAILS_MS) else main.removeCallbacks(giveUp)
        }

        private fun finish(isAgain: Boolean) {
            close()
            end(isAgain)
        }

        private fun show(now: Int) {
            if (running !== this || now == percent) return
            if (percent == null) begin(this, notice.of(now)) else if (isShown) notice.show(now)
            percent = now
        }

        /** The phone has stopped the job, or it has ended. */
        fun close() {
            main.removeCallbacks(giveUp)
            regions.listeners -= look
            if (running === this) running = null
            // Up to Android 13 the phone takes its notification away before it says so here. A step of the download in
            // between has shown it again, as one that the phone leaves alone. While the job runs, the phone refuses this.
            if (isShown) notice.remove()
        }
    }

    private companion object {
        const val JOB = 1

        /** The phone waits so much longer each time it had to begin the job again. It allows no shorter time. */
        const val AGAIN_MS = 10_000L
        const val KNOWN_AFTER_MS = 2_000L
        const val SERVER_FAILS_MS = 30_000L
    }
}
