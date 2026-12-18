package sunshine.jvm.device

import android.app.Application
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

/**
 * The device's network on the JVM (steps 5 to 7; [JvmRadio], [JvmConnectivityShadow]): what the
 * platform's `ConnectivityManager` answers and which callbacks the app gets, as on a device.
 * Every test starts from the default network 100 (Wi-Fi, validated): a state left by another
 * test would fail them (Robolectric keeps statics; the shadow starts again for each application).
 */
@RunWith(RobolectricTestRunner::class)
class JvmRadioTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val manager = app.getSystemService(ConnectivityManager::class.java)
    private val radio = JvmRadio(JvmDevice())

    /** Records a callback's calls as words, the network by its id. */
    private class Recorder : ConnectivityManager.NetworkCallback() {
        val events = ArrayList<String>()

        /** The threads that the calls came on. */
        val threads = HashSet<Thread>()

        override fun onAvailable(network: Network) {
            threads += Thread.currentThread()
            events += "available $network"
        }

        override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
            val validated = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            val metered = !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
            events += "caps $network${if (validated) " validated" else ""}${if (metered) " metered" else ""}"
        }

        override fun onLinkPropertiesChanged(network: Network, linkProperties: LinkProperties) {
            events += "link $network"
        }

        override fun onBlockedStatusChanged(network: Network, blocked: Boolean) {
            events += "blocked $network $blocked"
        }

        override fun onLost(network: Network) {
            events += "lost $network"
        }

        fun take(): List<String> = events.toList().also { events.clear() }
    }

    private fun idle() = shadowOf(Looper.getMainLooper()).idle()

    private fun available(n: String, caps: String) = listOf("available $n", "caps $n $caps", "link $n", "blocked $n false")

    private fun caps() = manager.getNetworkCapabilities(manager.activeNetwork)

    @Test
    fun theDeviceStartsOnlineThroughWiFiWithValidatedInternetAccess() {
        JvmConnectivityShadow.verify(app)
        val network = manager.activeNetwork
        assertNotNull(network)
        val caps = caps()!!
        assertTrue(caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI))
        assertTrue(caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET))
        assertTrue(caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED))
        assertTrue(caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED))
        assertFalse(manager.isActiveNetworkMetered)
        @Suppress("DEPRECATION")
        assertTrue(manager.activeNetworkInfo!!.isConnected)
        assertEquals(listOf(network), manager.allNetworks.toList())
        assertNotNull(manager.getLinkProperties(network))
    }

    @Test
    fun aCallbackThatRegistersGetsTheNetworkAtOnceOnTheMainThread() {
        val r = Recorder()
        manager.registerDefaultNetworkCallback(r)
        assertEquals(emptyList<String>(), r.events)
        idle()
        assertEquals(available("100", "validated"), r.take())
        assertTrue(r in JvmConnectivityShadow.callbacks)
    }

    @Test
    fun offlineLosesTheNetworkAndOnlineConnectsANewOne() {
        val r = Recorder()
        manager.registerDefaultNetworkCallback(r)
        idle()
        r.take()
        radio.offline()
        idle()
        assertEquals(listOf("lost 100"), r.take())
        assertNull(manager.activeNetwork)
        assertTrue(manager.isActiveNetworkMetered)
        @Suppress("DEPRECATION")
        assertNull(manager.activeNetworkInfo)
        radio.offline()
        idle()
        assertEquals(emptyList<String>(), r.take())
        radio.online()
        idle()
        assertEquals(available("101", "validated"), r.take())
        assertNotEquals("100", manager.activeNetwork.toString())
    }

    @Test
    fun noInternetChangesTheWiFisCapabilitiesAndOnlineChangesThemBack() {
        val r = Recorder()
        manager.registerDefaultNetworkCallback(r)
        idle()
        r.take()
        radio.noInternet()
        idle()
        assertEquals(listOf("caps 100"), r.take())
        assertFalse(caps()!!.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED))
        assertTrue(caps()!!.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET))
        radio.online()
        idle()
        assertEquals(listOf("caps 100 validated"), r.take())
    }

    @Test
    fun mobileDataIsANewMeteredNetworkThatTheDefaultCallbackGetsWithoutALoss() {
        val r = Recorder()
        manager.registerDefaultNetworkCallback(r)
        idle()
        r.take()
        radio.metered(true)
        idle()
        assertEquals(available("101", "validated metered"), r.take())
        assertTrue(caps()!!.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR))
        assertTrue(manager.isActiveNetworkMetered)
        radio.metered(true)
        idle()
        assertEquals(emptyList<String>(), r.take())
        radio.online()
        idle()
        assertEquals(available("102", "validated"), r.take())
        assertFalse(manager.isActiveNetworkMetered)
    }

    @Test
    fun aListenHearsOfEachNetworkThatSatisfiesItsRequestOnItsOwn() {
        val request = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .addCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            .build()
        val r = Recorder()
        manager.registerNetworkCallback(request, r)
        idle()
        assertEquals(available("100", "validated"), r.take())
        radio.noInternet()
        idle()
        assertEquals(listOf("lost 100"), r.take())
        radio.online()
        idle()
        assertEquals(available("100", "validated"), r.take())
        radio.metered(true)
        idle()
        assertEquals(listOf("lost 100") + available("101", "validated metered"), r.take())
        val wifiOnly = NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build()
        val w = Recorder()
        manager.registerNetworkCallback(wifiOnly, w)
        idle()
        assertEquals(emptyList<String>(), w.take())
    }

    @Test
    fun anUnregisteredCallbackHearsNothingMoreAndAHandlersCallbackRunsOnIt() {
        val r = Recorder()
        manager.registerDefaultNetworkCallback(r)
        idle()
        r.take()
        manager.unregisterNetworkCallback(r)
        radio.offline()
        idle()
        assertEquals(emptyList<String>(), r.take())
        assertFalse(r in JvmConnectivityShadow.callbacks)
        val thread = HandlerThread("radio-test").apply { start() }
        try {
            val h = Recorder()
            manager.registerDefaultNetworkCallback(h, Handler(thread.looper))
            radio.online()
            shadowOf(thread.looper).idle()
            synchronized(h) {
                assertEquals(available("101", "validated"), h.events)
                assertEquals(setOf(thread), h.threads)
            }
        } finally {
            thread.quit()
        }
    }
}
