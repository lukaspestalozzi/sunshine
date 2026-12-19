package sunshine.emulator.device

import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.RealTasks
import sunshine.harness.app.HarnessApplication
import sunshine.harness.app.SimulatedConnectivity
import sunshine.harness.device.Device

/**
 * The network as the app sees it on the emulator (design D5.2, D9 gap 2): the harness's
 * [SimulatedConnectivity], because the emulator's radio cannot be made offline or "connected
 * without internet" within simulated time and without Google's validation servers. The state is
 * kept here, so that a change before the launch reaches the source that the launch builds:
 *
 * - online (STEPS.md 4.1, the default; step 5): online, not metered;
 * - online through mobile data (step 6): online and metered;
 * - connected to a network without internet access (step 7) and offline (step 5): not online,
 *   since the app reads only whether the default network has validated internet access and
 *   whether it is metered; what differs between them for a request (it fails at once) is the
 *   world's (`World.network`), which the harness's servers read.
 *
 * Each change reaches the app's listeners on the main thread (`SimulatedConnectivity.set`) and the
 * job scheduler's constraints ([EmuJobs.sync]).
 */
class EmuRadio(private val device: EmuDevice) : Device.Radio {
    /** The source that the app's platform reads, once a launch has built it. */
    var source: SimulatedConnectivity? = null
        private set

    @Volatile private var online = true

    @Volatile private var metered = false

    override fun online() = set(online = true, metered = false)

    override fun offline() = set(online = false, metered = false)

    override fun noInternet() = set(online = false, metered = false)

    /** On: online through mobile data (step 6); off: online through Wi-Fi again. */
    override fun metered(on: Boolean) = set(online = true, metered = on)

    override fun connectivity(app: HarnessApplication, tasks: RealTasks): ConnectivitySource = SimulatedConnectivity(tasks).also {
        it.set(online, metered)
        source = it
    }

    private fun set(online: Boolean, metered: Boolean) {
        this.online = online
        this.metered = metered
        source?.set(online, metered)
        device.jobs.sync()
    }

    /** Why a real end cannot carry the network (change `emulator-real-ends`), or null. */
    fun carryProblem(): String? = if (!online || metered) "a network that is not online without a metered connection" else null

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device
}
