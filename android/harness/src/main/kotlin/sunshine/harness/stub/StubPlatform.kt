package sunshine.harness.stub

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.concurrent.futures.CallbackToFutureAdapter
import androidx.work.ForegroundInfo
import androidx.work.ListenableWorker
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.google.common.util.concurrent.ListenableFuture
import java.util.concurrent.ExecutionException
import java.util.concurrent.atomic.AtomicBoolean
import sunshine.app.data.SettingsFormat
import sunshine.app.platform.Busy
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.run.JsonObject

/**
 * The stub's actions on the platform's notifications, foreground jobs and stored settings (package
 * 32), for the self-test of the emulator's steps 181, 182, 213, 244, 245 and 259. They use the
 * platform as the app would; the steps read what the platform then shows. They run only on the
 * emulator (the self-test's `@emulator` scenarios):
 *
 * - `{"platform": "notify", "title": t, "text": s, "progress": n, "channel": name, "loud"?: true,
 *   "ongoing"?: false}`: shows a notification with a progress bar at n of 100 (n below 0: an
 *   indeterminate bar) in a channel of that name: of low importance without sound or vibration,
 *   or with `"loud"` of high importance with the default sound and vibration; ongoing unless
 *   `"ongoing": false`;
 * - `{"platform": "foreground", "title": t, "text": s, "progress": n, "channel": name, "into": id}`:
 *   background work that runs as a foreground job of the data-sync kind with such a notification
 *   (quiet, ongoing) until it is cancelled; appends `foreground:set` when the platform took the
 *   start, `foreground:failed` when it failed it;
 * - `{"platform": "cancel"}`: removes the notifications and cancels the foreground job;
 * - `{"platform": "settings", "into": id}`: stores a setting in the app's settings file
 *   (`SettingsFormat.PREFERENCES`); appends `stored`.
 *
 * The platform shows a notification a moment after the call: each action counts as the app's work
 * (`Busy`) until the platform shows what it asked for, or for at most [SHOW_MS] when it never does
 * (a refused foreground job), so that the next step reads the state at idle.
 */
internal object StubPlatform {
    /** The notification of `notify`; the foreground job's is [FOREGROUND_ID]. */
    private const val NOTIFY_ID = 3201
    const val FOREGROUND_ID = 3202
    private const val FOREGROUND_TAG = "stub-foreground"
    private const val QUIET = "stub-quiet"
    private const val LOUD = "stub-loud"

    /** How long an action waits at most for the platform to show its notification. */
    private const val SHOW_MS = 5_000L

    /** Runs [a] when it is one of these actions; false when it is not. */
    fun act(a: JsonObject, platform: HarnessPlatform, context: Context): Boolean {
        if (!a.has("platform")) return false
        val manager = context.getSystemService(NotificationManager::class.java)
        when (val what = a.string("platform")) {
            "notify" -> {
                val n = notification(
                    context,
                    a.string("title"),
                    a.string("text"),
                    a.long("progress").toInt(),
                    a.string("channel"),
                    loud = a.has("loud") && a.boolean("loud"),
                    ongoing = !a.has("ongoing") || a.boolean("ongoing")
                )
                manager.notify(NOTIFY_ID, n)
                awaitShown(platform.tasks.busy, "stub: the platform shows the notification") { progressShown(manager) }
            }

            "foreground" -> {
                started.set(false)
                val request =
                    OneTimeWorkRequestBuilder<StubForegroundWorker>()
                        .addTag(FOREGROUND_TAG)
                        .setInputData(
                            workDataOf(
                                "title" to a.string("title"),
                                "text" to a.string("text"),
                                "progress" to a.long("progress").toInt(),
                                "channel" to a.string("channel"),
                                "into" to a.string("into")
                            )
                        ).build()
                WorkManager.getInstance(context).enqueue(request)
                awaitShown(platform.tasks.busy, "stub: the platform starts the foreground job") {
                    started.get() && progressShown(manager)
                }
            }

            "cancel" -> {
                WorkManager.getInstance(context).cancelAllWorkByTag(FOREGROUND_TAG)
                manager.cancelAll()
                awaitShown(platform.tasks.busy, "stub: the platform removes the notifications") { !progressShown(manager) }
            }

            "settings" -> {
                context.getSharedPreferences(SettingsFormat.PREFERENCES, Context.MODE_PRIVATE).edit().putString("stub", "stored").commit()
                StubLifecycle.appendNow(a.string("into"), "stored")
            }

            else -> throw IllegalArgumentException("the stub has no platform action $what")
        }
        return true
    }

    /** Whether the platform's list holds a notification of the app with a progress bar. */
    private fun progressShown(manager: NotificationManager): Boolean = manager.activeNotifications.any {
        val e = it.notification.extras
        e.getInt(Notification.EXTRA_PROGRESS_MAX, 0) > 0 || e.getBoolean(Notification.EXTRA_PROGRESS_INDETERMINATE, false)
    }

    /** Counts as busy until [done] holds, at most [SHOW_MS] of real time. */
    private fun awaitShown(busy: Busy, label: String, done: () -> Boolean) {
        val token = busy.begin(label)
        Thread({
            try {
                val until = System.nanoTime() + SHOW_MS * 1_000_000
                while (!done() && System.nanoTime() - until < 0) Thread.sleep(POLL_MS)
            } finally {
                token.end()
            }
        }, label).apply { isDaemon = true }.start()
    }

    private const val POLL_MS = 20L

    /** Set when the foreground job's start has been answered (`foreground:set` or `foreground:failed`). */
    val started = AtomicBoolean(false)

    /**
     * A notification with a progress bar in the channel [channel] (created or renamed here). A
     * foreground job's ([foreground]) is shown at once, as the app's download notification is: the
     * platform else holds a foreground service's notification back for up to 10 s (emulator round
     * 10, step 181 of the self-test's scenario for step 245 read the list 6.6 s after the start).
     */
    fun notification(
        context: Context,
        title: String,
        text: String,
        progress: Int,
        channel: String,
        loud: Boolean,
        ongoing: Boolean,
        foreground: Boolean = false
    ): Notification {
        val manager = context.getSystemService(NotificationManager::class.java)
        val id = if (loud) LOUD else QUIET
        val ch =
            NotificationChannel(id, channel, if (loud) NotificationManager.IMPORTANCE_HIGH else NotificationManager.IMPORTANCE_LOW)
        if (loud) {
            ch.enableVibration(true)
        } else {
            ch.setSound(null, null)
            ch.enableVibration(false)
        }
        manager.createNotificationChannel(ch)
        val b = Notification.Builder(context, id)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(ongoing)
            .setOnlyAlertOnce(!loud)
        if (progress < 0) b.setProgress(0, 0, true) else b.setProgress(100, progress, false)
        if (foreground && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        }
        return b.build()
    }
}

/**
 * The stub's foreground job (`{"platform": "foreground"}`): runs as a foreground job of the
 * data-sync kind with a progress notification until it is stopped, without holding a thread.
 */
class StubForegroundWorker(context: Context, params: WorkerParameters) : ListenableWorker(context, params) {
    @Volatile private var completer: CallbackToFutureAdapter.Completer<Result>? = null

    override fun startWork(): ListenableFuture<Result> = CallbackToFutureAdapter.getFuture { c ->
        completer = c
        val into = inputData.getString("into")
        val n = StubPlatform.notification(
            applicationContext,
            inputData.getString("title") ?: "",
            inputData.getString("text") ?: "",
            inputData.getInt("progress", 0),
            inputData.getString("channel") ?: "",
            loud = false,
            ongoing = true,
            foreground = true
        )
        val answer: (String) -> Unit = { word ->
            into?.let { StubLifecycle.appendNow(it, word) }
            StubPlatform.started.set(true)
        }
        try {
            val set = setForegroundAsync(ForegroundInfo(StubPlatform.FOREGROUND_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC))
            set.addListener({
                try {
                    set.get()
                    answer("foreground:set")
                } catch (e: ExecutionException) {
                    answer("foreground:failed")
                }
            }, Runnable::run)
        } catch (e: IllegalStateException) {
            answer("foreground:failed")
        }
        "the stub's foreground job"
    }

    override fun onStopped() {
        completer?.set(Result.success())
    }
}
