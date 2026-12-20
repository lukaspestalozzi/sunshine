package sunshine.emulator.device

import android.app.Notification
import android.app.NotificationChannel
import sunshine.harness.side.local.AppNotices

/** The app's notifications as the in-process run reads them: in its own process, which is the app's. */
class EmuNoticesApp(private val device: EmuDevice) : NoticesApp {
    override val packageName: String get() = device.process.app.packageName

    override fun progress(): Notification? = AppNotices.progress(device.process.app)

    override fun channel(id: String): NotificationChannel? = AppNotices.channel(device.process.app, id)

    override fun declaredForegroundTypes(): String? = AppNotices.declaredForegroundTypes(device.process.app)
}
