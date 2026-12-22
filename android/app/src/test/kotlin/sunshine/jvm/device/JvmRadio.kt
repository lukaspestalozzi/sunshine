package sunshine.jvm.device

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkInfo
import android.net.NetworkRequest
import android.os.Handler
import android.os.Looper
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.shadow.api.Shadow
import org.robolectric.shadows.ShadowConnectivityManager
import org.robolectric.shadows.ShadowNetwork
import org.robolectric.shadows.ShadowNetworkCapabilities
import org.robolectric.shadows.ShadowNetworkInfo
import sunshine.app.platform.AndroidConnectivity
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.RealTasks
import sunshine.harness.app.HarnessApplication
import sunshine.harness.device.Device

/**
 * The network as the platform reports it on the JVM (design D5.2; STEPS.md steps 5 to 7): the
 * app's real `AndroidConnectivity` over Robolectric's `ConnectivityManager`, whose default network
 * this part sets through [JvmConnectivityShadow].
 *
 * One network at a time, as the platform reports it (ANDROID-3):
 *
 * - online (4.1, the default; step 5): a Wi-Fi network with validated internet access, not metered;
 * - online through mobile data (step 6): a cellular network, validated and metered;
 * - connected to a network without internet access (step 7): a Wi-Fi network without `VALIDATED`;
 * - offline (step 5): no network.
 *
 * A change between validated and not on the same Wi-Fi is a change of that network's
 * capabilities; any other change ends the network that was connected and connects a new one.
 */
class JvmRadio(private val device: JvmDevice) : Device.Radio {
    override fun online() = JvmConnectivityShadow.connect(wifi = true, validated = true)

    override fun offline() = JvmConnectivityShadow.disconnect()

    override fun noInternet() = JvmConnectivityShadow.connect(wifi = true, validated = false)

    /** On: online through mobile data (step 6); off: online through Wi-Fi again. */
    override fun metered(on: Boolean) = JvmConnectivityShadow.connect(wifi = !on, validated = true)

    /** The platform's connectivity (`LocalDevice.connectivity`). */
    fun connectivity(app: HarnessApplication, tasks: RealTasks): ConnectivitySource {
        JvmConnectivityShadow.verify(app)
        return AndroidConnectivity(app, tasks)
    }

    /** The device this part belongs to. */
    val owner: JvmDevice get() = device
}

/**
 * Robolectric's `ConnectivityManager` with the device's network of [JvmRadio] (registered in
 * `app/src/test/resources/robolectric.properties`). Robolectric's own shadow keeps a fixed set of
 * networks and calls no callback when one registers; the app's callbacks need what Android does:
 *
 * - a callback that registers while a network matches gets at once `onAvailable`,
 *   `onCapabilitiesChanged`, `onLinkPropertiesChanged` and `onBlockedStatusChanged`;
 * - the default network's callbacks get the four calls above for a new default network,
 *   `onCapabilitiesChanged` when its capabilities change, and `onLost` only when no network
 *   replaces it (as `NetworkCallback.onLost` says); a request's (`requestNetwork`) the same for the
 *   networks that satisfy it (`NetworkRequest.canBeSatisfiedBy`); a listen's
 *   (`registerNetworkCallback`) hears of each such network on its own: `onLost` when it ends or no
 *   longer satisfies, the four calls for one that does;
 * - each call is posted to the callback's handler, else to the main thread, so that the app's code
 *   runs when the harness runs the main looper, as on a device it runs on another thread.
 *
 * `getActiveNetwork`, `getNetworkCapabilities`, `getLinkProperties`, `getActiveNetworkInfo`,
 * `getNetworkInfo`, `getAllNetworks` and `isActiveNetworkMetered` answer from the same network.
 * The state is the process's, kept per test: a new application starts at the default (online).
 */
@Implements(ConnectivityManager::class)
class JvmConnectivityShadow : ShadowConnectivityManager() {
    @Implementation
    override fun registerDefaultNetworkCallback(networkCallback: ConnectivityManager.NetworkCallback) {
        registerDefaultNetworkCallback(networkCallback, null)
    }

    @Implementation
    override fun registerDefaultNetworkCallback(networkCallback: ConnectivityManager.NetworkCallback, handler: Handler?) {
        super.registerDefaultNetworkCallback(networkCallback, handler)
        register(networkCallback, null, handler)
    }

    @Implementation
    override fun registerNetworkCallback(request: NetworkRequest, networkCallback: ConnectivityManager.NetworkCallback) {
        registerNetworkCallback(request, networkCallback, null)
    }

    @Implementation
    override fun registerNetworkCallback(request: NetworkRequest, networkCallback: ConnectivityManager.NetworkCallback, handler: Handler?) {
        super.registerNetworkCallback(request, networkCallback, handler)
        register(networkCallback, request, handler, listen = true)
    }

    @Implementation
    override fun requestNetwork(request: NetworkRequest, networkCallback: ConnectivityManager.NetworkCallback) {
        requestNetwork(request, networkCallback, null)
    }

    @Implementation
    override fun requestNetwork(request: NetworkRequest, networkCallback: ConnectivityManager.NetworkCallback, handler: Handler?) {
        super.requestNetwork(request, networkCallback, handler)
        register(networkCallback, request, handler)
    }

    @Implementation
    override fun unregisterNetworkCallback(networkCallback: ConnectivityManager.NetworkCallback) {
        super.unregisterNetworkCallback(networkCallback)
        synchronized(LOCK) {
            fresh()
            registrations.remove(networkCallback)
        }
    }

    @Implementation
    override fun getActiveNetwork(): Network? = synchronized(LOCK) { fresh().current?.network }

    @Implementation
    override fun getAllNetworks(): Array<Network> = synchronized(LOCK) { listOfNotNull(fresh().current?.network).toTypedArray() }

    @Implementation
    override fun getNetworkCapabilities(network: Network?): NetworkCapabilities? = synchronized(LOCK) {
        fresh().current?.takeIf { it.network == network }?.let { NetworkCapabilities(it.caps) }
    }

    @Implementation
    override fun getLinkProperties(network: Network?): LinkProperties? = synchronized(LOCK) {
        fresh().current?.takeIf { it.network == network }?.let { LinkProperties() }
    }

    @Implementation
    override fun getActiveNetworkInfo(): NetworkInfo? = synchronized(LOCK) { fresh().current?.info() }

    @Implementation
    override fun getNetworkInfo(network: Network?): NetworkInfo? = synchronized(LOCK) {
        fresh().current?.takeIf { it.network == network }?.info()
    }

    @Implementation
    override fun getNetworkInfo(networkType: Int): NetworkInfo? = synchronized(LOCK) {
        fresh().current?.takeIf { it.type == networkType }?.info()
    }

    @Implementation
    override fun getAllNetworkInfo(): Array<NetworkInfo> = synchronized(LOCK) { listOfNotNull(fresh().current?.info()).toTypedArray() }

    @Implementation
    override fun isActiveNetworkMetered(): Boolean = synchronized(LOCK) {
        fresh().current?.let { !it.caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) } ?: true
    }

    /** One connected network. */
    class Connected(val netId: Int, val wifi: Boolean, val validated: Boolean) {
        val network: Network = ShadowNetwork.newInstance(netId)

        val caps: NetworkCapabilities = ShadowNetworkCapabilities.newInstance().also { nc ->
            val shadow = Shadows.shadowOf(nc)
            shadow.addTransportType(if (wifi) NetworkCapabilities.TRANSPORT_WIFI else NetworkCapabilities.TRANSPORT_CELLULAR)
            for (c in BASE) shadow.addCapability(c)
            if (validated) shadow.addCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            if (wifi) shadow.addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
        }

        /** The legacy network type (`ConnectivityManager.TYPE_WIFI` or `TYPE_MOBILE`). */
        @Suppress("DEPRECATION")
        val type: Int = if (wifi) ConnectivityManager.TYPE_WIFI else ConnectivityManager.TYPE_MOBILE

        @Suppress("DEPRECATION")
        fun info(): NetworkInfo = ShadowNetworkInfo.newInstance(NetworkInfo.DetailedState.CONNECTED, type, 0, true, true)

        override fun toString() = "${if (wifi) "Wi-Fi" else "mobile data"}${if (validated) "" else " without internet access"} (net $netId)"
    }

    /**
     * A registered callback: the default network's ([request] null), a request's (`requestNetwork`),
     * or a listen's ([listen], `registerNetworkCallback`, which hears of each network on its own).
     */
    private class Registration(
        val callback: ConnectivityManager.NetworkCallback,
        val request: NetworkRequest?,
        val listen: Boolean,
        val handler: Handler
    ) {
        /** The network that this callback was last told is available, until it is lost. */
        var available: Connected? = null

        fun matches(n: Connected?): Boolean = n != null && (request == null || request.canBeSatisfiedBy(n.caps))

        fun post(what: () -> Unit) {
            handler.post { what() }
        }
    }

    /** The state of the test's process. */
    private class State(val app: Application?) {
        var current: Connected? = Connected(FIRST_NET_ID, wifi = true, validated = true)
        var nextNetId = FIRST_NET_ID + 1
    }

    companion object {
        private val LOCK = Any()

        private const val FIRST_NET_ID = 100

        /** What a connected network has besides its transport, validation and meteredness, as on a device. */
        private val BASE = listOf(
            NetworkCapabilities.NET_CAPABILITY_INTERNET,
            NetworkCapabilities.NET_CAPABILITY_NOT_RESTRICTED,
            NetworkCapabilities.NET_CAPABILITY_TRUSTED,
            NetworkCapabilities.NET_CAPABILITY_NOT_VPN,
            NetworkCapabilities.NET_CAPABILITY_NOT_ROAMING,
            NetworkCapabilities.NET_CAPABILITY_NOT_CONGESTED,
            NetworkCapabilities.NET_CAPABILITY_NOT_SUSPENDED,
            NetworkCapabilities.NET_CAPABILITY_FOREGROUND,
            NOT_VCN_MANAGED
        )

        /** `NET_CAPABILITY_NOT_VCN_MANAGED` (a system API): every network that no VCN manages has it, and requests ask for it. */
        private const val NOT_VCN_MANAGED = 28

        private var state: State? = null
        private val registrations = LinkedHashMap<ConnectivityManager.NetworkCallback, Registration>()

        /** The state of this test's application: the default for a new one (Robolectric keeps statics between tests). */
        private fun fresh(): State {
            val app = RuntimeEnvironment.getApplication()
            val s = state
            if (s != null && s.app === app) return s
            registrations.clear()
            return State(app).also { state = it }
        }

        /** The network that the platform reports now, or null when the device is offline. */
        val current: Connected? get() = synchronized(LOCK) { fresh().current }

        /** The callbacks registered now. */
        val callbacks: List<ConnectivityManager.NetworkCallback> get() = synchronized(LOCK) {
            fresh()
            registrations.keys.toList()
        }

        /** Holds that Robolectric uses this shadow for [context]'s `ConnectivityManager` (robolectric.properties). */
        fun verify(context: Context) {
            val manager = context.getSystemService(ConnectivityManager::class.java)
            val shadow: Any = Shadow.extract(manager)
            check(shadow is JvmConnectivityShadow) {
                "Robolectric's ConnectivityManager is shadowed by ${shadow.javaClass.name}, not JvmConnectivityShadow: " +
                    "app/src/test/resources/robolectric.properties must name it under `shadows`"
            }
        }

        /** Connects a network: Wi-Fi or mobile data, with or without validated internet access. */
        fun connect(wifi: Boolean, validated: Boolean) = synchronized(LOCK) {
            val s = fresh()
            val old = s.current
            if (old != null && old.wifi == wifi && old.validated == validated) return@synchronized
            val next = if (old != null && old.wifi &&
                wifi
            ) {
                Connected(old.netId, wifi = true, validated = validated)
            } else {
                Connected(s.nextNetId++, wifi, validated)
            }
            change(s, next)
        }

        /** No network: the device is offline. */
        fun disconnect() = synchronized(LOCK) {
            val s = fresh()
            if (s.current != null) change(s, null)
        }

        private fun change(s: State, next: Connected?) {
            val old = s.current
            s.current = next
            val sameNetwork = old != null && next != null && old.netId == next.netId
            for (r in registrations.values) {
                val was = r.available
                val now = next?.takeIf { r.matches(it) }
                when {
                    was != null && now != null && sameNetwork -> {
                        val caps = NetworkCapabilities(now.caps)
                        r.post { r.callback.onCapabilitiesChanged(now.network, caps) }
                    }

                    // The default network's callbacks (and a request's) hear of a loss only when no network replaces it.
                    was != null && now != null && !r.listen -> available(r, now)

                    else -> {
                        if (was != null) r.post { r.callback.onLost(was.network) }
                        if (now != null) available(r, now)
                    }
                }
                r.available = now
            }
        }

        private fun register(
            callback: ConnectivityManager.NetworkCallback,
            request: NetworkRequest?,
            handler: Handler?,
            listen: Boolean = false
        ) = synchronized(LOCK) {
            val s = fresh()
            // As Android: a callback registers once until it is unregistered.
            require(callback !in registrations) { "NetworkCallback was already registered" }
            val r = Registration(callback, request, listen, handler ?: Handler(Looper.getMainLooper()))
            registrations[callback] = r
            val now = s.current?.takeIf { r.matches(it) }
            if (now != null) available(r, now)
            r.available = now
        }

        /** What a callback gets for a network that becomes available to it, in Android's order. */
        private fun available(r: Registration, n: Connected) {
            val caps = NetworkCapabilities(n.caps)
            val link = LinkProperties()
            r.post {
                r.callback.onAvailable(n.network)
                r.callback.onCapabilitiesChanged(n.network, caps)
                r.callback.onLinkPropertiesChanged(n.network, link)
                r.callback.onBlockedStatusChanged(n.network, false)
            }
        }
    }
}
