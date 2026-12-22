package sunshine.emulator.device

import android.app.Notification
import android.app.NotificationChannel
import sunshine.harness.device.Device
import sunshine.harness.device.ForegroundTypes

/**
 * The app's process as [EmuNotices] reads it (change emulator-driver, step 3b): the platform
 * gives each caller only its own notifications and channels, so the in-process run reads them in
 * its own process (`EmuNoticesApp`) and the driver through the agent's probe (`DriverNoticesApp`);
 * both read them with `AppNotices`.
 */
interface NoticesApp {
    /** The app's package. */
    val packageName: String

    /** The app's shown notification with a progress bar, or null. */
    fun progress(): Notification?

    /** The app's notification channel [id] as the platform holds it, or null. */
    fun channel(id: String): NotificationChannel?

    /** The types that the manifest declares for the app's service running in the foreground, "none", or null when none runs. */
    fun declaredForegroundTypes(): String?
}

/**
 * What the platform shows of the app's notifications and foreground job on the emulator (design
 * D6.2; STEPS.md 4.8: steps 30, 181, 182, 244, 245), in both runners:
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
class EmuNotices(private val app: NoticesApp, private val shell: EmuShell, private val dialog: () -> Device.PermissionDialog) :
    Device.Notices {
    override fun progress(): Notification? = app.progress()

    override fun channel(id: String): NotificationChannel? = app.channel(id)

    override fun foregroundJob(): String? {
        val dump = shell.run("dumpsys", "activity", "services", app.packageName).out
        ForegroundTypes.inRecord(dump)?.let { return it }
        return app.declaredForegroundTypes()
    }

    override val notifyDialog: Device.PermissionDialog get() = dialog()
}
