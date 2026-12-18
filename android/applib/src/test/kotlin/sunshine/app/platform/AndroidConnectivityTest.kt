package sunshine.app.platform

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowNetworkCapabilities
import sunshine.core.Cancel

/**
 * The platform's connectivity over Robolectric's shadow of `ConnectivityManager` (ANDROID-3,
 * STATE-2): online only with validated internet access, metered unless marked not metered,
 * changes posted to the main thread and only when something changed.
 */
@RunWith(RobolectricTestRunner::class)
class AndroidConnectivityTest {
    /** Tasks whose posts wait for [runAll], the test's main thread. */
    private class MainQueue : Tasks {
        val queue = ArrayDeque<() -> Unit>()
        override val busy: Busy = Busy()

        override fun <T> compute(label: String, work: (Cancel) -> T, done: (Result<T>) -> Unit): Cancellable = error("not used")

        override fun <T> io(label: String, work: () -> T, done: (Result<T>) -> Unit): Cancellable = error("not used")

        override fun <T> waiting(label: String, block: () -> T): T = block()

        override fun post(label: String, action: () -> Unit) {
            queue.addLast(action)
        }

        fun runAll() {
            while (queue.isNotEmpty()) queue.removeFirst()()
        }
    }

    private val context: Context = ApplicationProvider.getApplicationContext()
    private val manager = context.getSystemService(ConnectivityManager::class.java)
    private val shadow = shadowOf(manager)
    private val tasks = MainQueue()
    private val connectivity = AndroidConnectivity(context, tasks)

    private fun capabilities(vararg capabilities: Int): NetworkCapabilities =
        ShadowNetworkCapabilities.newInstance().also { nc -> capabilities.forEach { shadowOf(nc).addCapability(it) } }

    private fun network(vararg capabilities: Int) {
        shadow.setNetworkCapabilities(manager.activeNetwork, capabilities(*capabilities))
    }

    @Test
    fun aValidatedNetworkWithInternetIsOnline() {
        network(
            NetworkCapabilities.NET_CAPABILITY_INTERNET,
            NetworkCapabilities.NET_CAPABILITY_VALIDATED,
            NetworkCapabilities.NET_CAPABILITY_NOT_METERED
        )
        assertTrue(connectivity.online())
        assertFalse(connectivity.metered())
    }

    @Test
    fun aNetworkThatIsNotValidatedIsOffline() {
        network(NetworkCapabilities.NET_CAPABILITY_INTERNET, NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
        assertFalse(connectivity.online())
        network(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        assertFalse(connectivity.online())
    }

    @Test
    fun aNetworkNotMarkedNotMeteredIsMetered() {
        network(NetworkCapabilities.NET_CAPABILITY_INTERNET, NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        assertTrue(connectivity.online())
        assertTrue(connectivity.metered())
    }

    @Test
    fun withoutANetworkTheDeviceIsOffline() {
        shadow.setActiveNetworkInfo(null)
        assertFalse(connectivity.online())
        assertFalse(connectivity.metered())
    }

    @Test
    fun changesReachTheListenersOnTheMainThreadOnlyWhenSomethingChanged() {
        network(
            NetworkCapabilities.NET_CAPABILITY_INTERNET,
            NetworkCapabilities.NET_CAPABILITY_VALIDATED,
            NetworkCapabilities.NET_CAPABILITY_NOT_METERED
        )
        var heard = 0
        val subscription = connectivity.listen { heard++ }
        val callback = shadow.networkCallbacks.single()
        val network = manager.activeNetwork!!

        // The same state again: nothing to tell.
        callback.onCapabilitiesChanged(
            network,
            capabilities(
                NetworkCapabilities.NET_CAPABILITY_INTERNET,
                NetworkCapabilities.NET_CAPABILITY_VALIDATED,
                NetworkCapabilities.NET_CAPABILITY_NOT_METERED
            )
        )
        tasks.runAll()
        assertEquals(0, heard)

        // Metered now: told on the main thread, not on the callback's.
        callback.onCapabilitiesChanged(
            network,
            capabilities(NetworkCapabilities.NET_CAPABILITY_INTERNET, NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        )
        assertEquals(0, heard)
        tasks.runAll()
        assertEquals(1, heard)

        callback.onLost(network)
        tasks.runAll()
        assertEquals(2, heard)
        callback.onLost(network)
        tasks.runAll()
        assertEquals(2, heard)

        subscription.cancel()
        assertTrue(shadow.networkCallbacks.isEmpty())
        subscription.cancel()
    }

    @Test
    fun oneCallbackServesEveryListenerAndGoesWithTheLast() {
        val first = connectivity.listen {}
        val second = connectivity.listen {}
        assertEquals(1, shadow.networkCallbacks.size)
        first.cancel()
        assertEquals(1, shadow.networkCallbacks.size)
        second.cancel()
        assertTrue(shadow.networkCallbacks.isEmpty())
        connectivity.listen {}
        assertEquals(1, shadow.networkCallbacks.size)
    }

    @Test
    fun aListenerCancelledBeforeTheMainThreadRunsHearsNothing() {
        network(NetworkCapabilities.NET_CAPABILITY_INTERNET, NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        var heard = 0
        val subscription = connectivity.listen { heard++ }
        shadow.networkCallbacks.single().onLost(manager.activeNetwork!!)
        subscription.cancel()
        tasks.runAll()
        assertEquals(0, heard)
    }
}
