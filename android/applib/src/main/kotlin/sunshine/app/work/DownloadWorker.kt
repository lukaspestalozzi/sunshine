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
 * - **The permission to notify** (Android 13 and newer, D8 6) is asked by `Offline maps` at the
 *   tap on `Download visible area`; the download does not wait for the answer. A notification
 *   given while the app may not notify is not shown, so when an activity of the app resumes (the
 *   permission dialog has closed) and the app may notify now, the progress is shown again.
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

    /** The percentage shown last, and whether the app could notify then. */
    private var lastPercent = -1
    private var shownAllowed = true

    /** An activity of the app resumes: where the app may notify now and could not before, the progress is shown again. */
    private val resumed = object : Application.ActivityLifecycleCallbacks {
        override fun onActivityResumed(activity: Activity) {
            if (lastPercent >= 0 && !shownAllowed && mayNotify()) showProgress(lastPercent)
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
            ending.cancel()
        }
        if (Looper.myLooper() == Looper.getMainLooper()) end() else app.platform.tasks.post("the download work stopped") { end() }
    }

    private fun mayNotify(): Boolean = (applicationContext as SunshineApplication).platform.device.notificationsAllowed()

    /** Starts the foreground job at the first progress, then updates its notification while it runs. */
    internal fun showProgress(percent: Int) {
        if (refused || isStopped || result.isDone) return
        lastPercent = percent
        if (started && !foregroundRuns()) return
        started = true
        shownAllowed = mayNotify()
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
