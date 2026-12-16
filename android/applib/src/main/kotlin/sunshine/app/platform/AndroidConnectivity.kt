package sunshine.app.platform

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities

/**
 * The platform's connectivity: the default network's validated capability and its meteredness,
 * changes posted to the main thread through [tasks] (design D5.2, D9 gap 2).
 *
 * - **Online** (ANDROID-3, STATE-2): the default network has internet access that the system has
 *   validated; a network behind a captive portal, or none, is offline.
 * - **Metered**: the default network is not marked as not metered (mobile data, a hotspot).
 * - **Changes**: a default-network callback, registered while someone listens; it posts to the
 *   main thread only when online or metered changed.
 *
 * Read on the main thread.
 */
class AndroidConnectivity(private val context: Context, private val tasks: Tasks) : ConnectivitySource {
    private val manager: ConnectivityManager? get() = context.getSystemService(ConnectivityManager::class.java)
    private val listeners = LinkedHashMap<Any, () -> Unit>()
    private var callback: ConnectivityManager.NetworkCallback? = null

    /** The state last told to the listeners, as the callback's thread saw it. */
    @Volatile private var told: State? = null

    private data class State(val online: Boolean, val metered: Boolean)

    override fun online(): Boolean = now().online

    override fun metered(): Boolean = now().metered

    override fun listen(onChange: () -> Unit): Cancellable {
        val key = Any()
        listeners[key] = onChange
        if (callback == null) register()
        return Cancellable {
            if (listeners.remove(key) != null && listeners.isEmpty()) unregister()
        }
    }

    private fun now(): State {
        val manager = manager ?: return OFFLINE
        val network = manager.activeNetwork ?: return OFFLINE
        return stateOf(manager.getNetworkCapabilities(network))
    }

    private fun register() {
        val manager = manager ?: return
        told = now()
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) = changed(stateOf(capabilities))

            override fun onLost(network: Network) = changed(OFFLINE)

            override fun onUnavailable() = changed(OFFLINE)
        }
        try {
            manager.registerDefaultNetworkCallback(cb)
            callback = cb
        } catch (_: RuntimeException) {
            // Too many callbacks of the app, or no permission: the state is still read on demand.
        }
    }

    private fun unregister() {
        val cb = callback ?: return
        callback = null
        try {
            manager?.unregisterNetworkCallback(cb)
        } catch (_: IllegalArgumentException) {
            // Not registered any more.
        }
    }

    /** On the system's callback thread: tells the listeners on the main thread when the state changed. */
    private fun changed(state: State) {
        if (state == told) return
        told = state
        tasks.post("connectivity changed") {
            for (listener in listeners.values.toList()) listener()
        }
    }

    private companion object {
        val OFFLINE = State(online = false, metered = false)

        fun stateOf(capabilities: NetworkCapabilities?): State {
            if (capabilities == null) return OFFLINE
            val online = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            val metered = !capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
            return State(online, metered)
        }
    }
}
