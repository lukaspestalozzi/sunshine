package sunshine.jvm.device

import java.io.File
import sunshine.harness.device.Device
import sunshine.harness.device.NotYet

/**
 * The app's files and the storage's conditions on the JVM (design D5.2): the files of
 * Robolectric's environment. Package 07 writes it.
 */
class JvmFiles(private val device: JvmDevice) : Device.Files {
    override fun appFiles(): List<File> = throw NotYet("the app's files", "07")

    override fun clearCache(): Unit = throw NotYet("clearing the app's cache", "07")

    override fun fill(): Unit = throw NotYet("a full storage", "07")

    override fun low(on: Boolean): Unit = throw NotYet("a low storage", "07")

    /** The device this part belongs to. */
    val owner: JvmDevice get() = device
}
