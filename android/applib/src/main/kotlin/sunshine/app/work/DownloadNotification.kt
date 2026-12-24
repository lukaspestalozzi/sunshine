package sunshine.app.work

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.work.ForegroundInfo
import sunshine.app.ui.MainActivity

/**
 * The download's notification (REG-5, design D8 8): title `Downloading offline map`, the percentage
 * and a progress bar, in the channel `Offline downloads` of low importance without sound, ongoing; a
 * tap opens `Offline maps`. One notification for all regions in work, showing the region in work.
 *
 * It is the notification of the data-sync foreground job (ANDROID-2, ANDROID-3): [foregroundInfo]
 * gives it to WorkManager with the type `dataSync`. On Android 12 and newer it shows at once (no
 * deferral of the foreground job's notification).
 */
class DownloadNotification(private val context: Context) {
    /** Creates the channel `Offline downloads` (again: the platform keeps the user's own changes). */
    fun channel() {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(CHANNEL_ID, CHANNEL_NAME, NotificationManager.IMPORTANCE_LOW).apply {
            setSound(null, null)
            enableVibration(false)
            enableLights(false)
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
    }

    /** The notification at [percent] (0 to 100). */
    fun notification(percent: Int): Notification {
        channel()
        val p = percent.coerceIn(0, 100)
        val builder = Notification.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(TITLE)
            .setContentText(text(p))
            .setProgress(MAX, p, false)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setCategory(Notification.CATEGORY_PROGRESS)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(openOfflineMaps())
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        }
        return builder.build()
    }

    /** The foreground job's information at [percent]: this notification, of the type `dataSync` (ANDROID-2). */
    fun foregroundInfo(percent: Int): ForegroundInfo =
        ForegroundInfo(ID, notification(percent), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)

    /** Removes the notification where no foreground job holds it: the platform keeps a running job's. */
    fun takeBack() {
        context.getSystemService(NotificationManager::class.java)?.cancel(ID)
    }

    /** A tap opens `Offline maps` in the app's task (D8 8). */
    private fun openOfflineMaps(): PendingIntent {
        val intent = Intent(context, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_PAGE, MainActivity.PAGE_OFFLINE_MAPS)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        return PendingIntent.getActivity(context, ID, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    companion object {
        /** The notification's id (the foreground job's). */
        const val ID = 3001
        const val CHANNEL_ID = "offline-downloads"
        const val CHANNEL_NAME = "Offline downloads"
        const val TITLE = "Downloading offline map"
        const val MAX = 100

        /** The notification's text at [percent]: `42 %` (the progress of REG-5, with its space). */
        fun text(percent: Int): String = "$percent %"
    }
}
