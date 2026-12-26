package com.sunshine.app

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import java.util.concurrent.CopyOnWriteArraySet

/** Whether the phone's own choice of a network has working internet (ANDROID-3). */
class Internet(context: Context) : ConnectivityManager.NetworkCallback() {
    @Volatile
    var isThere: Boolean
        private set

    /** Called at every change, on a thread of the system. */
    val listeners = CopyOnWriteArraySet<() -> Unit>()

    init {
        val networks = context.getSystemService(ConnectivityManager::class.java)
        isThere = works(networks.getNetworkCapabilities(networks.activeNetwork))
        networks.registerDefaultNetworkCallback(this)
    }

    override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) = set(works(capabilities))

    override fun onLost(network: Network) = set(false)

    private fun set(now: Boolean) {
        if (now == isThere) return
        isThere = now
        listeners.forEach { it() }
    }

    private fun works(capabilities: NetworkCapabilities?) =
        capabilities?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
}
