package sunshine.jvm.device

import android.content.Intent
import org.robolectric.Shadows.shadowOf
import sunshine.harness.device.Device

/**
 * What the app asked the platform to open outside it, on the JVM (design D6.2; STEPS.md 4.8,
 * steps 111 to 113): a model of the platform's starting of another app's screen. Robolectric
 * starts no other activity; it records each intent that the app's code passed to
 * `startActivity` (through the application or the activity, as the app's `AndroidDeviceState`
 * does for a link, the app's page of the system settings and the location settings), in order.
 * Nothing is really opened, so the app's own activity stays in front, as it does on the emulator,
 * where an `ActivityMonitor` blocks the start.
 *
 * The record is taken from Robolectric as it grows and kept for the whole scenario. Activities of
 * the app itself (an intent whose component or package is the app's) are no "outside".
 */
class JvmOpened(private val device: JvmDevice) : Device.Opened {
    private val started = ArrayList<Intent>()

    override fun all(): List<Intent> {
        val app = device.process.app
        val record = shadowOf(app)
        // Robolectric hands out the newest intent first; the record keeps the order of the starts.
        val newest = ArrayList<Intent>()
        while (true) newest += record.nextStartedActivity ?: break
        started += newest.asReversed()
        return started.filter { it.component?.packageName != app.packageName && it.`package` != app.packageName }
    }

    /** The device this part belongs to. */
    val owner: JvmDevice get() = device
}
