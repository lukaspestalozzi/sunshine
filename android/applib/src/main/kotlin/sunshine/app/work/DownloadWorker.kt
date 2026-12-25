package sunshine.app.work

import android.app.Activity
import android.app.ActivityManager
import android.app.Application
import android.content.Context
import android.os.Bundle
import android.os.Looper
import androidx.work.ForegroundInfo
import androidx.work.ListenableWorker
import androidx.work.WorkerParameters
import com.google.common.util.concurrent.ListenableFuture
import java.util.concurrent.CancellationException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executor
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import kotlin.math.ceil
import kotlin.math.max
import sunshine.app.SunshineApplication
import sunshine.app.engine.DownloadRun
import sunshine.app.platform.Cancellable

/**
 * The background work of region downloads (ANDROID-3, REG-5, design D1): unique work with the
 * constraints "network" and "storage not low" (`platform/WorkManagerWork`), a data-sync foreground
 * job with the notification of design D8 8, going on without it where the platform refuses the job
 * or the permission. It takes the downloader from `AppGraph`, whether the app is in front or the
 * platform started the process for it: the same code downloads in both.
 *
 * - **It runs** while the downloader has a region that is not complete: [startWork] (on the main
 *   thread) hands the downloader a [DownloadRun], and the work succeeds when the downloader says
 *   that nothing is left. Its thread is not held meanwhile: the downloads run on the app's own
 *   tasks and timers.
 * - **A stop** (the network went, storage is low, the platform ended the work) ends the run; the
 *   platform starts the work again when its constraints hold, also in a new process (ANDROID-3).
 *   A work whose graph was closed (the end of the process) never says that it ended, so that the
 *   platform goes on with it.
 * - **The foreground job** starts at the first progress ([DownloadRun.show]) with the
 *   notification (`setForegroundAsync`, type `dataSync`). Where the platform refuses it (Android 12
 *   and newer for an app in the background, or the app op `START_FOREGROUND`), the download goes on
 *   as ordinary work and no notification is shown or updated: WorkManager would post an update as
 *   an ordinary notification, so an update is only given while the app's foreground job runs.
 *   A job refused inside WorkManager's service (Android 15 and newer, a data-sync job of a work that
 *   the boot started) is only logged there, and leaves such an ordinary notification at its first
 *   percentage: it is taken back at the next progress. When an activity of the app resumes, the
 *   platform no longer refuses, so the job starts then. A refusal that the update reports is final:
 *   WorkManager asks the platform once for a work, and later only posts the notification.
 * - **The permission to notify** (Android 13 and newer, D8 6) is asked by `Offline maps` at the
 *   tap on `Download visible area`; the download does not wait for the answer. A notification
 *   given while the app may not notify is not shown, so when an activity of the app resumes (the
 *   permission dialog has closed) and the app may notify now, the progress is shown again.
 * - **The rate of updates.** The platform drops an update of a notification that comes while the
 *   app's updates exceed 5 a second in real time, and what it dropped stays unseen: a burst of
 *   progress (stored tiles count without a request) left the notification at an older
 *   percentage. An update is therefore given only while [UpdateRate] allows it; a percentage held
 *   back is shown 1 s later on the app's clock, after waiting in real time for what is left of the
 *   platform's limit (`Tasks.postInRealTime`).
 */
class DownloadWorker(context: Context, parameters: WorkerParameters) : ListenableWorker(context, parameters) {
    private val result = ResultFuture()
    private val notification = DownloadNotification(context)

    @Volatile private var subscription: Cancellable? = null

    /** The foreground job was refused (or failed): nothing more is shown. */
    @Volatile private var refused = false
    private var started = false

    /** Whether the app's foreground job runs now; tests replace it. */
    internal var foregroundRuns: () -> Boolean = { appForegroundServiceRuns(applicationContext) }

    /** Starts the foreground job or updates its notification (WorkManager's); tests replace it. */
    internal var foreground: (ForegroundInfo) -> ListenableFuture<Void> = { setForegroundAsync(it) }

    /** Real time in ms, for the platform's limit of updates; tests replace it. */
    internal var realMs: () -> Double = run {
        val stopwatch = (context.applicationContext as SunshineApplication).platform.clock.stopwatch()
        return@run { stopwatch.elapsedMs() }
    }

    /** The percentage given last, and whether the app could notify then. */
    private var lastPercent = -1
    private var shownAllowed = true

    /** The percentage of the last update given to the platform; the rate of those updates; the update held back, if any. */
    private var postedPercent = -1
    private val rate = UpdateRate()
    private var held: Cancellable? = null

    /**
     * An activity of the app resumes: the foreground job starts where it does not run and was not [refused], and
     * where the app may notify now and could not before, the progress is shown again.
     */
    private val resumed = object : Application.ActivityLifecycleCallbacks {
        override fun onActivityResumed(activity: Activity) {
            if (lastPercent < 0) return
            if (!foregroundRuns()) {
                started = false
                showProgress(lastPercent)
            } else if (!shownAllowed && mayNotify()) {
                showProgress(lastPercent)
            }
        }

        override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}

        override fun onActivityStarted(activity: Activity) {}

        override fun onActivityPaused(activity: Activity) {}

        override fun onActivityStopped(activity: Activity) {}

        override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}

        override fun onActivityDestroyed(activity: Activity) {}
    }

    override fun startWork(): ListenableFuture<Result> {
        val app = applicationContext as SunshineApplication
        app.registerActivityLifecycleCallbacks(resumed)
        subscription = app.graph.downloader.workStarted(
            object : DownloadRun {
                override fun show(percent: Int) = showProgress(percent)

                override fun finished() {
                    app.unregisterActivityLifecycleCallbacks(resumed)
                    dropHeld()
                    result.set(Result.success())
                }
            }
        )
        return result
    }

    override fun onStopped() {
        val app = applicationContext as SunshineApplication
        val ending = subscription ?: return
        subscription = null
        val end = {
            app.unregisterActivityLifecycleCallbacks(resumed)
            dropHeld()
            ending.cancel()
        }
        if (Looper.myLooper() == Looper.getMainLooper()) end() else app.platform.tasks.post("the download work stopped") { end() }
    }

    private fun mayNotify(): Boolean = (applicationContext as SunshineApplication).platform.device.notificationsAllowed()

    /**
     * Starts the foreground job at the first progress, then updates its notification while it runs,
     * as often as the platform takes updates ([UpdateRate]); a percentage held back is shown later.
     */
    internal fun showProgress(percent: Int) {
        if (refused || isStopped || result.isDone) return
        lastPercent = percent
        if (started && !foregroundRuns()) {
            // Without effect on the notification of a foreground job that is only starting.
            notification.takeBack()
            return
        }
        if (started && !rate.allows(realMs())) {
            holdBack()
            return
        }
        give(percent)
    }

    /** Shows the percentage held back: 1 s later on the app's clock, then once the platform's limit allows in real time. */
    private fun holdBack() {
        if (held != null) return
        val platform = (applicationContext as SunshineApplication).platform
        held =
            platform.clock.schedule(HOLD_MS, "the download's notification") {
                held =
                    platform.tasks.postInRealTime(rate.waitMs(realMs()), "the download's notification within the platform's rate") {
                        held = null
                        if (refused || isStopped || result.isDone || lastPercent == postedPercent) return@postInRealTime
                        if (foregroundRuns()) give(lastPercent)
                    }
            }
    }

    private fun dropHeld() {
        held?.cancel()
        held = null
    }

    /** Gives the platform the notification at [percent]: the foreground job's start, or an update of it. */
    private fun give(percent: Int) {
        dropHeld()
        started = true
        shownAllowed = mayNotify()
        postedPercent = percent
        rate.posted(realMs())
        val update = try {
            foreground(notification.foregroundInfo(percent))
        } catch (_: IllegalStateException) {
            refused = true
            return
        }
        update.addListener({
            try {
                update.get()
            } catch (_: ExecutionException) {
                refused = true
            } catch (_: CancellationException) {
                refused = true
            } catch (_: InterruptedException) {
                refused = true
            }
        }, DIRECT)
    }

    /** The future of the work's result: set once, when the downloader says that nothing is left. */
    internal class ResultFuture : ListenableFuture<Result> {
        private val lock = Any()
        private val ended = CountDownLatch(1)
        private var value: Result? = null
        private var cancelled = false
        private val listeners = ArrayList<Pair<Runnable, Executor>>()

        fun set(result: Result): Boolean = finish { value = result }

        override fun cancel(mayInterruptIfRunning: Boolean): Boolean = finish { cancelled = true }

        override fun isCancelled(): Boolean = synchronized(lock) { cancelled }

        override fun isDone(): Boolean = synchronized(lock) { cancelled || value != null }

        override fun get(): Result {
            ended.await()
            return outcome()
        }

        override fun get(timeout: Long, unit: TimeUnit): Result {
            if (!ended.await(timeout, unit)) throw TimeoutException("the download work has not ended")
            return outcome()
        }

        override fun addListener(listener: Runnable, executor: Executor) {
            val now = synchronized(lock) {
                if (cancelled || value != null) {
                    true
                } else {
                    listeners.add(listener to executor)
                    false
                }
            }
            if (now) executor.execute(listener)
        }

        private fun outcome(): Result = synchronized(lock) {
            if (cancelled) throw CancellationException("the download work was stopped")
            value!!
        }

        private fun finish(change: () -> Unit): Boolean {
            val waiting = synchronized(lock) {
                if (cancelled || value != null) return false
                change()
                listeners.toList().also { listeners.clear() }
            }
            ended.countDown()
            for ((listener, executor) in waiting) executor.execute(listener)
            return true
        }
    }

    private companion object {
        val DIRECT = Executor { it.run() }

        /** How long on the app's clock a held-back percentage waits before it is shown. */
        const val HOLD_MS = 1_000L

        /** Whether one of the app's services runs in the foreground now (the platform lists an app's own services). */
        fun appForegroundServiceRuns(context: Context): Boolean {
            val manager = context.getSystemService(ActivityManager::class.java) ?: return false

            @Suppress("DEPRECATION")
            val services = try {
                manager.getRunningServices(Int.MAX_VALUE)
            } catch (_: SecurityException) {
                return false
            }
            return services.orEmpty().any { it.foreground && it.service.packageName == context.packageName }
        }
    }
}

/**
 * The rate of a notification's updates as the platform estimates it (Android's `RateEstimator`: the
 * mean time between updates, weighted 0.7 to the newest, from a generous 1000 s), so that the app
 * gives an update only while that rate stays at most [limit] a second, below the platform's 5, at
 * which it drops updates. Times are real ms.
 */
internal class UpdateRate(private val limit: Double = 4.0) {
    private var lastMs: Double? = null
    private var meanS = 1000.0

    /** The mean time between updates, in s, with one more at [nowMs]. */
    private fun meanWith(last: Double, nowMs: Double): Double = ALPHA * max(MIN_DT_S, (nowMs - last) / 1000.0) + (1 - ALPHA) * meanS

    /** Whether an update at [nowMs] keeps the rate at most [limit]. */
    fun allows(nowMs: Double): Boolean {
        val last = lastMs ?: return true
        return meanWith(last, nowMs) * limit >= 1.0 - EPS
    }

    /** An update was given at [nowMs]. */
    fun posted(nowMs: Double) {
        lastMs?.let { meanS = meanWith(it, nowMs) }
        lastMs = nowMs
    }

    /** The real ms from [nowMs] until [allows] holds. */
    fun waitMs(nowMs: Double): Long {
        val last = lastMs ?: return 0
        val dtS = (1.0 / limit - (1 - ALPHA) * meanS) / ALPHA
        return ceil(last + dtS * 1000.0 - nowMs).toLong().coerceAtLeast(0)
    }

    private companion object {
        const val ALPHA = 0.7
        const val MIN_DT_S = 0.0005
        const val EPS = 1e-9
    }
}
