package sunshine.jvm.device

import sunshine.harness.device.Device
import sunshine.harness.device.EmulatorOnly
import sunshine.harness.device.NotYet

/**
 * The job scheduler on the JVM (design D5.2): WorkManager's `TestDriver` for the constraints and
 * the model of step 38. Package 08 writes it.
 */
class JvmJobs(private val device: JvmDevice) : Device.Jobs {
    override fun constraints(network: Boolean, storageNotLow: Boolean): Unit = throw NotYet("the background work's constraints", "08")

    override fun refuseForeground(): Unit = throw EmulatorOnly("refusing the app's foreground jobs")

    override fun running(): List<String> = throw NotYet("the running background work", "08")

    /** The device this part belongs to. */
    val owner: JvmDevice get() = device
}
