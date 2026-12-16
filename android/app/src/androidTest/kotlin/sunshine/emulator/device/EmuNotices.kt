package sunshine.emulator.device

import android.app.ActivityManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import sunshine.harness.device.Device

/**
 * What the platform shows of the app's notifications and foreground job on the emulator (design
 * D6.2; STEPS.md 4.8: steps 30, 181, 182, 244, 245), read in the app's process:
 *
 * - **The progress notification**: among the app's notifications that the platform shows
 *   (`NotificationManager.activeNotifications`), the one with a progress bar (a maximum above 0,
 *   or an indeterminate one); none while the user has refused notifications or the notification's
 *   channel is switched off, since the platform then shows none.
 * - **The channel**: `NotificationManager.getNotificationChannel`, as the platform holds it (its
 *   name, importance, sound and vibration).
 * - **The foreground job**: the platform's record of the app's services (`dumpsys activity
 *   services <package>`): a service that runs in the foreground, with the types that the platform
 *   gave it (`types=0x…`, `foregroundServiceType=0x…`); where the record names none, the types that
 *   the manifest declares for the foreground service that `ActivityManager` reports.
 * - **The notification dialog** (Android 13 and newer, step 30): [EmuDialog].
 */
class EmuNotices(private val device: EmuDevice) : Device.Notices {
    private val app: Context get() = device.process.app

    override fun progress(): Notification? {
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

    override fun channel(id: String): NotificationChannel? =
        app.getSystemService(NotificationManager::class.java).getNotificationChannel(id)

    override fun foregroundJob(): String? {
        val dump = device.shell.run("dumpsys", "activity", "services", app.packageName).out
        foregroundTypes(dump)?.let { return it }
        return fromManifest()
    }

    override val notifyDialog: Device.PermissionDialog get() = device.positions.notificationDialog

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device

    /** The types of the app's service that runs in the foreground by the manifest's declaration, or null. */
    private fun fromManifest(): String? {
        @Suppress("DEPRECATION")
        val running = app.getSystemService(ActivityManager::class.java).getRunningServices(Int.MAX_VALUE)
        val service = running.firstOrNull { it.foreground && it.service.packageName == app.packageName } ?: return null
        val info = app.packageManager.getServiceInfo(service.service, PackageManager.GET_META_DATA)
        return typeNames(info.foregroundServiceType) ?: "none"
    }

    companion object {
        /** `ServiceInfo.FOREGROUND_SERVICE_TYPE_…`: the platform's names of the types, by their bit. */
        private val TYPES = linkedMapOf(
            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC to "dataSync",
            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK to "mediaPlayback",
            ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL to "phoneCall",
            ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION to "location",
            ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE to "connectedDevice",
            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION to "mediaProjection",
            64 to "camera",
            128 to "microphone",
            256 to "health",
            512 to "remoteMessaging",
            1024 to "systemExempted",
            2048 to "shortService",
            4096 to "fileManagement",
            8192 to "mediaProcessing",
            1 shl 30 to "specialUse"
        )

        /** The names of the types of [mask], joined by `|`, or null for none. */
        fun typeNames(mask: Int): String? = TYPES.filterKeys { mask and it != 0 }.values.joinToString("|").ifEmpty { null }

        /**
         * The types of the first service in the platform's record that runs in the foreground
         * (`isForeground=true`), or null when none does or the record names no types.
         */
        fun foregroundTypes(dump: String): String? {
            val blocks = dump.split(Regex("(?m)^\\s*\\* ServiceRecord\\{")).drop(1)
            for (block in blocks) {
                if (!block.contains("isForeground=true")) continue
                val mask =
                    Regex("(?:foregroundServiceType|types)=0x([0-9a-fA-F]+)").find(block)?.groupValues?.get(1)?.toLong(16)?.toInt()
                        ?: return null
                return typeNames(mask) ?: "none"
            }
            return null
        }
    }
}
