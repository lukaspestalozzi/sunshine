package sunshine.app.platform

import android.Manifest
import android.app.Activity
import android.app.NotificationManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.WindowManager
import android.view.accessibility.AccessibilityManager
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.net.toUri

/** The device's settings that the app follows, and what it asks the platform to show. */
interface DeviceState {
    /** The platform's "remove animations" (LOOK-4). */
    fun reducedMotion(): Boolean

    /** A screen reader that explores by touch is on (LOOK-5). */
    fun screenReaderOn(): Boolean

    /** Keeps the screen on while [on] and the activity is in front (CFG-2). */
    fun keepScreenOn(activity: Activity, on: Boolean)

    /** Opens a link in the device's browser (the app makes no request for it). */
    fun open(address: String)

    /** Opens the app's page in the system settings (POS-3). */
    fun openAppSettings()

    /** Opens the system's location settings (POS-3). */
    fun openLocationSettings()

    /** Whether the app may show notifications (REG-5). */
    fun notificationsAllowed(): Boolean

    /** Asks for the permission to notify on Android 13 and newer (D8 6); does nothing before. */
    fun askNotifications(activity: ComponentActivity)
}

/** The device's own settings and system screens. */
class AndroidDeviceState(private val context: Context) : DeviceState {
    override fun reducedMotion(): Boolean =
        Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f

    override fun screenReaderOn(): Boolean {
        val manager = context.getSystemService(AccessibilityManager::class.java) ?: return false
        return manager.isEnabled && manager.isTouchExplorationEnabled
    }

    override fun keepScreenOn(activity: Activity, on: Boolean) {
        if (on) {
            activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    override fun open(address: String) = start(Intent(Intent.ACTION_VIEW, address.toUri()))

    override fun openAppSettings() =
        start(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)))

    override fun openLocationSettings() = start(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))

    override fun notificationsAllowed(): Boolean {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return false
        if (!manager.areNotificationsEnabled()) return false
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    }

    override fun askNotifications(activity: ComponentActivity) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        if (activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
        var launcher: androidx.activity.result.ActivityResultLauncher<String>? = null
        launcher =
            activity.activityResultRegistry.register(NOTIFICATIONS_KEY, ActivityResultContracts.RequestPermission()) {
                // The download does not wait for the answer (REG-5, D8 6).
                launcher?.unregister()
            }
        launcher.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    /** Starts another app's screen. A device without one (no browser) shows nothing. */
    private fun start(intent: Intent) {
        try {
            context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: ActivityNotFoundException) {
            // Nothing on the device can show it.
        }
    }

    private companion object {
        const val NOTIFICATIONS_KEY = "sunshine.notifications"
    }
}
