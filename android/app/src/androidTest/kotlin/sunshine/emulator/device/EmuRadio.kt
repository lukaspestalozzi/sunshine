package sunshine.emulator.device

import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.RealTasks
import sunshine.harness.app.HarnessApplication
import sunshine.harness.app.SimulatedConnectivity
import sunshine.harness.device.Device
import sunshine.harness.device.NotYet

/**
 * The network as the app sees it on the emulator (design D5.2, D9 gap 2): the harness's
 * [SimulatedConnectivity], because the emulator's radio cannot be made offline or "connected
 * without internet" within simulated time and without Google's validation servers. Package 33
 * gives the launch its source (online through Wi-Fi, STEPS.md 4.1); package 32 writes the steps'
 * changes of it.
 */
class EmuRadio(private val device: EmuDevice) : Device.Radio {
    /** The source that the app's platform reads, once a launch has built it. */
    var source: SimulatedConnectivity? = null
        private set

    override fun online(): Unit = throw NotYet("the device going online on the emulator", "32")

    override fun offline(): Unit = throw NotYet("the device going offline on the emulator", "32")

    override fun noInternet(): Unit = throw NotYet("a network without internet access on the emulator", "32")

    override fun metered(on: Boolean): Unit = throw NotYet("mobile data on the emulator", "32")

    override fun connectivity(app: HarnessApplication, tasks: RealTasks): ConnectivitySource = SimulatedConnectivity(tasks).also {
        source =
            it
    }

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device
}
