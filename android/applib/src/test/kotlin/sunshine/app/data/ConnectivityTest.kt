package sunshine.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.app.platform.Cancellable
import sunshine.app.platform.ConnectivitySource

/** Online or offline as the app uses it (STATE-2, ANDROID-3), from the platform's source. */
class ConnectivityTest {
    private class Source(var online: Boolean, var metered: Boolean) : ConnectivitySource {
        val listeners = ArrayList<() -> Unit>()

        override fun online(): Boolean = online

        override fun metered(): Boolean = metered

        override fun listen(onChange: () -> Unit): Cancellable {
            listeners.add(onChange)
            return Cancellable { listeners.remove(onChange) }
        }

        fun change(online: Boolean = this.online, metered: Boolean = this.metered) {
            this.online = online
            this.metered = metered
            listeners.toList().forEach { it() }
        }
    }

    @Test
    fun itStartsWithThePlatformsStateAndFollowsItsChanges() {
        val source = Source(online = false, metered = true)
        val connectivity = Connectivity(NetPlatform(connectivity = source))
        assertFalse(connectivity.online.value)
        assertTrue(connectivity.metered.value)
        source.change(online = true)
        assertTrue(connectivity.online.value)
        source.change(metered = false)
        assertFalse(connectivity.metered.value)
        source.change(online = false)
        assertFalse(connectivity.online.value)
    }

    @Test
    fun theListenersHearOfEachChangeOfOnlineOnly() {
        val source = Source(online = true, metered = false)
        val connectivity = Connectivity(NetPlatform(connectivity = source))
        val heard = ArrayList<Boolean>()
        val subscription = connectivity.listen { heard.add(connectivity.online.value) }
        source.change(metered = true)
        source.change(online = true)
        source.change(online = false)
        source.change(online = false)
        source.change(online = true)
        assertEquals(listOf(false, true), heard)
        subscription.cancel()
        source.change(online = false)
        assertEquals(listOf(false, true), heard)
    }

    @Test
    fun afterCloseNothingIsHeardAndThePlatformIsLeft() {
        val source = Source(online = true, metered = false)
        val connectivity = Connectivity(NetPlatform(connectivity = source))
        val heard = ArrayList<Boolean>()
        connectivity.listen { heard.add(connectivity.online.value) }
        assertEquals(1, source.listeners.size)
        connectivity.close()
        assertEquals(0, source.listeners.size)
        source.change(online = false)
        assertEquals(emptyList<Boolean>(), heard)
        assertTrue(connectivity.online.value)
    }

    @Test
    fun aListenerThatClosesTheServiceStopsTheOthers() {
        val source = Source(online = true, metered = false)
        val connectivity = Connectivity(NetPlatform(connectivity = source))
        val heard = ArrayList<String>()
        connectivity.listen {
            heard.add("first")
            connectivity.close()
        }
        connectivity.listen { heard.add("second") }
        source.change(online = false)
        assertEquals(listOf("first"), heard)
    }
}
