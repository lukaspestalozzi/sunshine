package sunshine.emulator.device

import android.content.Intent
import sunshine.harness.device.Device
import sunshine.harness.device.NotYet

/**
 * What the app asked the platform to open on the emulator (design D6.2): an `ActivityMonitor` that
 * catches and blocks the start of an activity outside the app (links, system settings). Package 32
 * writes it.
 */
class EmuOpened(private val device: EmuDevice) : Device.Opened {
    override fun all(): List<Intent> = throw NotYet("the activities that the app started, on the emulator", "32")

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device
}
