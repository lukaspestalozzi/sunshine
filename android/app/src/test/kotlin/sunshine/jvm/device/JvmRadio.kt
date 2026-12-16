package sunshine.jvm.device

import sunshine.app.platform.AndroidConnectivity
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.RealTasks
import sunshine.harness.app.HarnessApplication
import sunshine.harness.device.Device
import sunshine.harness.device.NotYet

/**
 * The network as the platform reports it on the JVM (design D5.2): the app's real
 * `AndroidConnectivity` over Robolectric's `ConnectivityManager`. Package 05 writes the model of
 * the default network's capabilities (validated, metered, none) and its callbacks; until then the
 * device is online through Wi-Fi as Robolectric starts it (STEPS.md 4.1).
 */
class JvmRadio(private val device: JvmDevice) : Device.Radio {
    override fun online(): Unit = throw NotYet("the device going online", "05")

    override fun offline(): Unit = throw NotYet("the device going offline", "05")

    override fun noInternet(): Unit = throw NotYet("a network without internet access", "05")

    override fun metered(on: Boolean): Unit = throw NotYet("mobile data", "05")

    override fun connectivity(app: HarnessApplication, tasks: RealTasks): ConnectivitySource = AndroidConnectivity(app, tasks)

    /** The device this part belongs to. */
    val owner: JvmDevice get() = device
}
