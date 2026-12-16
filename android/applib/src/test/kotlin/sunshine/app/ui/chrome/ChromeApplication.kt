package sunshine.app.ui.chrome

import sunshine.app.SunshineApplication
import sunshine.app.platform.Cancellable
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.Platform
import sunshine.app.platform.RealPlatform
import sunshine.app.ui.WithoutNetwork

/**
 * The app's application for the map screen's tests: the device's own platform without a network
 * ([WithoutNetwork], QA-6), and with a [network] state that the test sets (STATE-2).
 */
class ChromeApplication : SunshineApplication() {
    val network = TestNetwork()

    override fun createPlatform(): Platform = Wired(WithoutNetwork(RealPlatform(this)), network)

    private class Wired(real: Platform, override val connectivity: ConnectivitySource) : Platform by real
}

/** Online or offline as a test sets it; its listeners hear each change at once, on the test's (main) thread. */
class TestNetwork : ConnectivitySource {
    private var online = true
    private val listeners = LinkedHashMap<Any, () -> Unit>()

    fun set(online: Boolean) {
        if (online == this.online) return
        this.online = online
        for (l in listeners.values.toList()) l()
    }

    override fun online(): Boolean = online

    override fun metered(): Boolean = false

    override fun listen(onChange: () -> Unit): Cancellable {
        val key = Any()
        listeners[key] = onChange
        return Cancellable { listeners.remove(key) }
    }
}
