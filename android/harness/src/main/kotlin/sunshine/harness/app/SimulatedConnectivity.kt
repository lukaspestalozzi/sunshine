package sunshine.harness.app

import sunshine.app.platform.Cancellable
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.Tasks

/**
 * The device's network as the app sees it, set by the harness (design D5.2, D9 gap 2): on the
 * emulator the radio cannot be made offline or without internet without real seconds and
 * Google's validation servers, so the emulator's `Radio` sets this source instead. The JVM run
 * uses the real `AndroidConnectivity` over Robolectric's `ConnectivityManager`. A change reaches
 * the app's listeners on the main thread, as the platform's callbacks do.
 */
class SimulatedConnectivity(private val tasks: Tasks) : ConnectivitySource {
    @Volatile private var online = true

    @Volatile private var metered = false

    private val listeners = LinkedHashSet<() -> Unit>()

    override fun online(): Boolean = online

    override fun metered(): Boolean = metered

    override fun listen(onChange: () -> Unit): Cancellable {
        synchronized(listeners) { listeners.add(onChange) }
        return Cancellable { synchronized(listeners) { listeners.remove(onChange) } }
    }

    /** Sets the network: [online] with validated internet access, [metered] for mobile data. */
    fun set(online: Boolean, metered: Boolean) {
        if (this.online == online && this.metered == metered) return
        this.online = online
        this.metered = metered
        val now = synchronized(listeners) { listeners.toList() }
        for (listener in now) tasks.post("connectivity changed") { listener() }
    }
}
