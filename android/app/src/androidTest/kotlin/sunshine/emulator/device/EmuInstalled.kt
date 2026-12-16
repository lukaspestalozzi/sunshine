package sunshine.emulator.device

import sunshine.harness.device.Device
import sunshine.harness.device.NotYet
import sunshine.harness.run.Kept

/**
 * The installed app as the platform holds it (design D6.2; STEPS.md 4.8: steps 183, 184, 263,
 * 259): `PackageManager`'s package information and the backup rules as the platform parsed them.
 * Package 32 writes it.
 */
class EmuInstalled(private val device: EmuDevice) : Device.Installed {
    override fun identity(): Map<String, String> = throw NotYet("the installed app's identity", "32")

    override fun permissions(): List<String> = throw NotYet("the installed app's permissions", "32")

    override fun minSdk(): Int = throw NotYet("the installed app's minSdkVersion", "32")

    override fun backup(kept: Kept): Boolean = throw NotYet("the device's backup", "32")

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device
}
