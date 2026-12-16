package sunshine.emulator.device

import android.app.Notification
import android.app.NotificationChannel
import sunshine.harness.device.Device
import sunshine.harness.device.NotYet

/**
 * What the platform shows of the app's notifications and foreground job (design D6.2; STEPS.md
 * 4.8: steps 30, 181, 182, 244, 245): `NotificationManager.activeNotifications`, `dumpsys activity
 * services`, the notification permission's dialog by UI Automator. Package 32 writes it.
 */
class EmuNotices(private val device: EmuDevice) : Device.Notices {
    override fun progress(): Notification? = throw NotYet("the download's notification", "32")

    override fun channel(id: String): NotificationChannel? = throw NotYet("the notification channel $id", "32")

    override fun foregroundJob(): String? = throw NotYet("the foreground job", "32")

    override val notifyDialog: Device.PermissionDialog = EmuPositions.Pending("the dialog that asks to allow notifications")

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device
}
