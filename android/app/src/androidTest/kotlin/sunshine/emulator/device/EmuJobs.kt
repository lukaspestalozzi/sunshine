package sunshine.emulator.device

import sunshine.harness.device.Device
import sunshine.harness.device.NotYet

/**
 * The job scheduler on the emulator (design D5.2, D6.2): WorkManager's `TestDriver` for the
 * constraints, as on the JVM, and `appops set … START_FOREGROUND ignore` for a refused foreground
 * job (risk R6). Package 32 writes it.
 */
class EmuJobs(private val device: EmuDevice) : Device.Jobs {
    override fun constraints(network: Boolean, storageNotLow: Boolean): Unit =
        throw NotYet("the background work's constraints on the emulator", "32")

    override fun refuseForeground(): Unit = throw NotYet("refusing the app's foreground jobs", "32")

    override fun running(): List<String> = throw NotYet("the running background work on the emulator", "32")

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device
}
