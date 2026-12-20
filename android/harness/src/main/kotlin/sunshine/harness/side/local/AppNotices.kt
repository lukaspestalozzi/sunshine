package sunshine.harness.side.local

import android.app.ActivityManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import sunshine.harness.device.ForegroundTypes

/**
 * What the platform shows of the app's notifications and its foreground job, read in the app's
 * process (STEPS.md 4.8: steps 30, 181, 182, 244, 245); the platform gives each caller only its
 * own, so the in-process run reads them here directly and the driver through the agent's probe.
 */
object AppNotices {
    /**
     * Among the app's notifications that the platform shows (`NotificationManager
     * .activeNotifications`), the one with a progress bar (a maximum above 0, or an indeterminate
     * one); none while the user has refused notifications or the notification's channel is
     * switched off, since the platform then shows none.
     */
    fun progress(app: Context): Notification? {
        val manager = app.getSystemService(NotificationManager::class.java)
        // A foreground job's notification can stay in the platform's list while the user has refused
        // notifications (Android 13 and newer): the platform then shows it in no shade.
        if (!manager.areNotificationsEnabled()) return null
        return manager.activeNotifications
            .map { it.notification }
            .filter { n -> n.channelId?.let { manager.getNotificationChannel(it) }?.importance != NotificationManager.IMPORTANCE_NONE }
            .firstOrNull {
                it.extras.getInt(Notification.EXTRA_PROGRESS_MAX, 0) > 0 ||
                    it.extras.getBoolean(Notification.EXTRA_PROGRESS_INDETERMINATE, false)
            }
    }

    /** The app's notification channel [id] as the platform holds it (its name, importance, sound and vibration). */
    fun channel(app: Context, id: String): NotificationChannel? =
        app.getSystemService(NotificationManager::class.java).getNotificationChannel(id)

    /**
     * The types that the manifest declares for the app's service that `ActivityManager` reports
     * running in the foreground ("none" for none), or null when none runs in the foreground.
     */
    fun declaredForegroundTypes(app: Context): String? {
        @Suppress("DEPRECATION")
        val running = app.getSystemService(ActivityManager::class.java).getRunningServices(Int.MAX_VALUE)
        val service = running.firstOrNull { it.foreground && it.service.packageName == app.packageName } ?: return null
        val info = app.packageManager.getServiceInfo(service.service, PackageManager.GET_META_DATA)
        return ForegroundTypes.names(info.foregroundServiceType) ?: "none"
    }
}
