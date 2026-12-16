package sunshine.jvm.device

import android.content.Intent
import sunshine.harness.device.Device
import sunshine.harness.device.NotYet

/**
 * What the app asked the platform to open on the JVM (design D6.2): the activities that
 * Robolectric records as started (links, system settings). Package 11 writes it.
 */
class JvmOpened(private val device: JvmDevice) : Device.Opened {
    override fun all(): List<Intent> = throw NotYet("the activities that the app started", "11")

    /** The device this part belongs to. */
    val owner: JvmDevice get() = device
}
