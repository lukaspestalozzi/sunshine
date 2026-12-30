package com.sunshine.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build

/** The notification of a download (REG-5, ANDROID-3). The user can see it, but doesn't hear it. */
class DownloadNotice(private val context: Context) {
    private val manager = context.getSystemService(NotificationManager::class.java)

    fun of(percent: Int): Notification {
        val channel = NotificationChannel(CHANNEL, context.getString(R.string.downloads), NotificationManager.IMPORTANCE_LOW)
        manager.createNotificationChannel(channel.apply { setShowBadge(false) })
        // As the launcher does it: the app comes back as it is.
        val open = Intent(context, MainActivity::class.java).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        return Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(context.getColor(R.color.ink))
            .setContentTitle(context.getString(R.string.downloading))
            .setContentText(context.getString(R.string.percent, percent))
            .setProgress(100, percent, false)
            .setCategory(Notification.CATEGORY_PROGRESS)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setContentIntent(PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE))
            // Without it, Android 12 and 13 show it only after 10 s.
            .apply { if (Build.VERSION.SDK_INT >= 31) setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE) }
            .build()
    }

    /** Shows how far the download is in the notification that is there. */
    fun show(percent: Int) = manager.notify(ID, of(percent))

    fun remove() = manager.cancel(ID)

    companion object {
        const val ID = 1
        private const val CHANNEL = "downloads"
    }
}
