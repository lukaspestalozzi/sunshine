package sunshine.emulator.device

import java.io.File
import sunshine.harness.device.Device
import sunshine.harness.device.NotYet

/**
 * The app's files and the storage's conditions on the emulator (design D5.2, D6.2): the same calls
 * as on the JVM, in the app's process, on the device's real files. Package 32 writes it.
 */
class EmuFiles(private val device: EmuDevice) : Device.Files {
    override fun appFiles(): List<File> = throw NotYet("the app's files on the emulator", "32")

    override fun clearCache(): Unit = throw NotYet("clearing the app's cache on the emulator", "32")

    override fun fill(): Unit = throw NotYet("a full storage on the emulator", "32")

    override fun low(on: Boolean): Unit = throw NotYet("a low storage on the emulator", "32")

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device
}
