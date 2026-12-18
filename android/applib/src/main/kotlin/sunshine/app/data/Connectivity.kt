package sunshine.app.data

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform

/**
 * Online or offline as the app uses it (STATE-2, ANDROID-3), from the platform's
 * `ConnectivitySource`: online while the default network has validated internet access. Read and
 * changed on the main thread; the platform's changes arrive there.
 */
class Connectivity(private val platform: Platform) : AppService {
    private val source = platform.connectivity
    private val current = mutableStateOf(source.online())
    private val currentMetered = mutableStateOf(source.metered())
    private val listeners = LinkedHashMap<Any, () -> Unit>()
    private var closed = false
    private val subscription: Cancellable = source.listen { refresh() }

    /** Whether the device is online: its default network has validated internet access (ANDROID-3). */
    val online: State<Boolean> = current

    /** Whether the network is metered, such as mobile data (REG-5 downloads over it too). */
    val metered: State<Boolean> = currentMetered

    /** Calls [onChange] on the main thread after each change of [online]. */
    fun listen(onChange: () -> Unit): Cancellable {
        val key = Any()
        listeners[key] = onChange
        return Cancellable { listeners.remove(key) }
    }

    /** Reads the platform's state again; the listeners hear of a change of [online]. */
    private fun refresh() {
        if (closed) return
        val online = source.online()
        currentMetered.value = source.metered()
        if (online == current.value) return
        current.value = online
        for (listener in listeners.values.toList()) {
            if (closed) return
            listener()
        }
    }

    override fun close() {
        closed = true
        subscription.cancel()
        listeners.clear()
    }
}
